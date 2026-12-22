# api: live backend for the RAG Chat demo

A Hono app served as one Supabase Edge Function (`ask`). It answers questions about the fictional FX-8
manuals in [`corpus/fx8`](../../corpus/fx8) in the streaming contract of the design spec (section 7), at zero
running cost: Supabase free tier, the built-in `gte-small` embedding model, and the Gemini free tier.

```
question → gte-small embedding → pgvector top 5 → cutoff (MIN_SCORE) ─ low → sources + no_answer
                                                        └ ok → Gemini → citation stream → tokens → highlighted sources → done
```

- `src/app.ts`: the `/ask` route (validation, answer cache, quotas, SSE, abort, CORS).
- `src/retrieve.ts`: retrieval and `MIN_SCORE`, calibrated with `pnpm calibrate` (see `test/fixtures/scores.json`).
- `src/llm/`: the provider-neutral `Llm` interface; `gemini.ts` is the only file that knows Gemini.
- `src/answer/`: prompt, `NO_ANSWER` handling and citation clean-up, highlights from cited sentences.
- `src/edge.ts`: the Deno entry; everything else is plain TypeScript tested on Node.

Limits: 10 live answers per visitor per hour, 200 per day in total. First questions that finish are cached and
replayed, so the suggested questions cost nothing after the first ask.

## Environment

Copy `.env.example` to `.env` (git-ignored). The Edge Function gets `SUPABASE_URL` and
`SUPABASE_SERVICE_ROLE_KEY` from Supabase itself; set the rest as secrets:

| Name | Meaning |
| --- | --- |
| `GEMINI_API_KEY` | Google AI Studio key (free tier) |
| `LLM_MODEL` | Gemini model id, e.g. `gemini-3.5-flash-lite` |
| `IP_SALT` | random string; visitor IPs are only stored as salted SHA-256 hashes |
| `ALLOWED_ORIGINS` | comma-separated origins allowed by CORS (`http://localhost:*` is always allowed) |

## Run locally

```bash
supabase start                                   # ports 5562x, see supabase/config.toml
pnpm --filter @stefanromeis/rag-chat build       # the function imports the package's built core
pnpm --filter api ingest                         # chunk, embed and load corpus/fx8
supabase functions serve --env-file apps/api/.env
curl -N -X POST http://127.0.0.1:55621/functions/v1/ask -H 'content-type: application/json' \
  -d '{"question":"How do I clean the anilox roller?","history":[]}'
```

## Deploy

```bash
supabase link --project-ref <ref>
supabase db push
supabase secrets set --env-file <file with the secrets above>
pnpm --filter @stefanromeis/rag-chat build && supabase functions deploy ask
```

Re-ingest after editing the corpus: run `pnpm --filter api ingest` with the live URL and service role key. It
replaces all passages and clears the answer cache.
