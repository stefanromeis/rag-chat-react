# RAG Chat UI — Design

Date: 2026-12-21 · Owner: Stefan Romeis · Linear: ONE-80 (RAG-Projekte fürs Portfolio bauen)
Status: approved 2026-12-21 (approach A confirmed). Calls marked **(Claude's call)** are proposals Stefan has not explicitly confirmed; they stand unless changed.

## 1. Why

In about 100 job applications, Stefan has often been stopped at the point of showing practical AI work. This project is portfolio proof that a senior frontend developer / frontend architect can build a production-quality AI product interface, not just call an API.

It is the first of three RAG portfolio projects. The other two (a flexo machine manual assistant and a job ad matcher) will use this component as their front end.

Deadline: a usable, published version before 17.01.2027 (Turing College starts 18.01.2027).

## 2. What it is

A reusable React chat component for RAG apps ("ask questions about your documents"):

- Answers stream in word by word.
- Answers carry inline citations like [1] [2].
- Clicking a citation opens a side panel showing the source passage, with the cited part highlighted.
- When the documents don't contain the answer, the UI shows a clear "not found in your documents" state instead of a made-up answer.

## 3. Goals

1. Published to npm as one package with two layers:
   - **Headless hooks** (`useRagChat`) for people who want their own UI.
   - **Ready-made components** (`<RagChat />`, plus the parts it's built from) that look good with no setup.
2. Works with any backend that speaks a small, documented streaming contract (section 7).
3. Strong basics: stop, retry, copy answer, keyboard support, screen-reader support, light and dark themes.
4. A demo site with:
   - a playground (a mocked backend, every state reachable on purpose: streaming, citations, no answer, error, slow network);
   - one live example on a small public document set (Supabase pgvector + Hono).
5. A README a hiring manager can follow in 2 minutes: GIF, live link, install snippet, architecture diagram, design decisions.

## 4. Non-goals (version 1)

- Uploading documents or ingestion from the UI
- Logins, users, saved chat history, multiple conversations
- Multi-modal input (images, voice)
- Framework adapters other than React

## 5. Anti-goals (would make this a failure even if it works)

- Looks like yet another "chat with a PDF" tutorial: generic UI, no citations, no answer-quality story.
- Tied to one LLM vendor or one backend.
- Ships heavy dependencies that the user's app must adopt (e.g. forcing Tailwind or a UI kit).
- Not finished: a half-built library with no live demo is worth less in an application than a small finished one.

## 6. Approaches considered

| Approach | Trade-offs |
|---|---|
| **A. npm package + demo monorepo** (chosen by Stefan, 2026-12-21) | Most impressive for a frontend architect role: shows API design, packaging, versioning and docs. More work on build setup and docs. |
| B. Copy-in component registry (shadcn style: users copy the source into their project) | Trendy, easy to customize, no versioning burden. Shows less of the "library design" skill, and it's harder to point at as one product. |
| C. Shared folder inside Stefan's own projects only | Fastest. But it's not really "reusable" and is weak as a standalone portfolio item. |

Chosen: **A**. B can be added later as an extra distribution channel if wanted.

## 7. Backend contract

The component talks to one endpoint over HTTP POST and reads a streamed response.

Request (JSON):
```json
{ "question": "string", "history": [{ "role": "user|assistant", "content": "string" }] }
```

Response: Server-Sent Events, one JSON object per event. **(Claude's call: SSE because it works in every browser and through most proxies; NDJSON would also work.)**

| Event | Payload | Meaning |
|---|---|---|
| `sources` | `[{ id, documentId?, title, page?, url?, passage, highlights?: [[start, end], …], score? }]` | The passages retrieved for this answer. Sent first. Also sent before `no_answer`, so the UI can show what was checked. |
| `token` | `{ text }` | The next piece of the answer. Citations appear in the text as `[1]` (or `[1, 3]`), pointing to `sources` by position. |
| `no_answer` | `{ reason? }` | The documents don't answer the question. |
| `done` | `{ usage? }` | The answer is finished. |
| `error` | `{ message, retryable, code? }` | Something failed. `message` is shown to end users, so write it for them. |

Field rules (added 2026-12-21 after the visual design, see `2026-12-21-chat-ui-visual-notes.md`):
- `id` identifies the passage (chunk); `documentId` groups passages from the same document.
- `highlights` offsets are UTF-16 code-unit offsets (JavaScript string indices) into `passage`, end exclusive. Python backends must convert from code points. A single `highlight: [start, end]` is still accepted.
- `score` is 0–1, higher is a closer match. The no-answer state labels low scores as "low match".
- Which range a given citation refers to is not part of v1; all ranges of an opened source are highlighted.
- `sources` may be sent once more before `done`, with the same passages in the same order and `highlights` filled in; clients replace the earlier list. (Added 2026-12-22 for the live backend, which knows the cited sentences only after the answer.)

The hook also accepts a custom `transport` function, so a backend with a different format can be adapted without forking.

## 8. Package API (sketch)

```tsx
// Ready-made
<RagChat
  endpoint="/api/ask"
  placeholder="Ask about the manuals…"
  emptyState={<Suggestions items={[...]} />}
  theme="system" // "light" | "dark" | "system"
/>

// Headless
const { messages, ask, stop, retry, editLast, status, activeSource, openSource, closeSource } =
  useRagChat({ endpoint: "/api/ask" });
```

Exported parts: `RagChat`, `MessageList`, `Message`, `Citation`, `SourcePanel`, `Composer`, `NoAnswer`, `useRagChat`, helpers (`parseCitations`, `excerpt`, `formatForCopy`), types.

Visual direction: "Glass over halftone" (chosen 2026-12-21), tokens and per-state decisions in `2026-12-21-chat-ui-visual-notes.md`.

## 9. Technical choices (Claude's calls unless noted)

- TypeScript, React 18 and 19 as peer dependencies.
- Styling: plain CSS with CSS custom properties for theming; no Tailwind or UI kit required by users.
- Build: Vite library mode (ESM + type declarations).
- Repo: pnpm workspace with `packages/rag-chat`, `apps/demo` (Remix, i.e. React Router v7 framework mode), `apps/api` (Hono). Backend: Supabase with pgvector (Stefan's existing stack).
- Tests: Vitest + Testing Library for hook and components (test-first for the stream parser and hook state); Playwright smoke test against the demo playground.
- Accessibility: the message list is a log region; screen readers get the finished answer announced once, not every token; citations are buttons; the source panel traps focus and closes with Esc.
- CI: GitHub Actions for lint, test and build; publish with changesets.

## 10. Rough schedule

| Week | Outcome |
|---|---|
| 1 (22.–28.12.) | Repo setup, stream parser + `useRagChat` with tests, mocked playground |
| 2 (29.12.–04.01.) | Components: messages, citations, source panel, no-answer, error, theming, accessibility |
| 3 (05.–11.01.) | Hono + Supabase live example on a public document set, deploy demo |
| 4 (12.–17.01.) | npm publish 0.1.0, README with GIF and diagram, CV/LinkedIn entry |

## 11. Open for Stefan

1. ~~npm package vs shared-only?~~ Decided: npm package (approach A).
2. Package name, e.g. `@stefanromeis/rag-chat` — needs a free npm scope (Stefan logs in to npm and checks; used as placeholder until then). Needed by week 4.
3. Which public document set for the live demo (e.g. public flexo manuals, to lead into project 1). Needed by week 3.

## 12. Left to the builder

Exact file layout, component internals, CSS token names, how history is trimmed before sending, and markdown rendering inside answers (pick a small, safe renderer).
