# Week 4: Release 0.1.0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `@stefanromeis/rag-chat@0.1.0` is on npm, installable and documented, with a README a hiring manager can follow in two minutes, and the live demo is the first thing a visitor sees.

**Architecture:** No new runtime code in the package. The work is release engineering around it: a tarball check and a consumer smoke test that install the packed package the way users will, one README (repo root) that is copied into the package at pack time, two assets (an animated GIF and an SVG diagram) committed under `docs/`, Changesets for version and changelog, and a GitHub Actions release workflow. Two small answer-text fixes in `apps/api` and one landing-page change in `apps/demo` go out with it.

**Tech Stack:** pnpm 11, npm CLI (`npm pack`, `npm publish`), `@changesets/cli` + `changesets/action`, GitHub Actions with npm trusted publishing (OIDC, provenance), Playwright (GIF frames), `gifenc` + `pngjs` (GIF encoding, demo dev-dependencies only), React 18 and 19 for the consumer smoke test.

**Spec:** `docs/superpowers/specs/2026-12-21-rag-chat-ui-design.md` (sections 3, 5, 8, 9, 10, 11). Architecture reference: `docs/ARCHITECTURE.md`.

## Decisions taken while planning (2026-12-27, Claude's calls; Stefan reviews them with this plan)

- **One README.** `README.md` at the repo root is the source. `packages/rag-chat/README.md` is a copy made by a `prepack` script and is git-ignored, so GitHub and npm always show the same text. Every link and image in it is an absolute URL, because npm does not resolve repo-relative paths.
- **Diagram as SVG, not Mermaid.** npm doesn't render Mermaid. A hand-written `docs/diagram.svg` works on both sites. `docs/ARCHITECTURE.md` keeps its Mermaid diagrams.
- **GIF without ffmpeg.** This machine has no ffmpeg, so an opt-in Playwright spec takes PNG frames of `/live` (answering from the recorded fixture, so it's deterministic and calls no model) and encodes them with `gifenc`. No system tools are installed.
- **Releases through Changesets.** This follows spec section 9 ("publish with changesets"). This task bumps 0.0.0 to 0.1.0 locally and writes `CHANGELOG.md`. Later releases go through the "Version Packages" pull request that `changesets/action` opens.
- **The first publish is Stefan's, from his machine.** npm trusted publishing (OIDC from GitHub Actions, with provenance) is set up on the package page, which may require the package to exist first. If npm allows setting up a trusted publisher before the first publish, 0.1.0 goes out from CI instead. Either way, the workflow publishes 0.1.1 and later.
- **`/` lands on `/live`.** The live demo is the stronger first impression. The playground stays one click away.

## Global Constraints

- Package name `@stefanromeis/rag-chat`, first published version `0.1.0`, license MIT, published public.
- Deadline: a usable, published version before 17.01.2027 (spec section 1).
- No new runtime dependencies. Peer dependencies stay `react` / `react-dom` `^18.2.0 || ^19.0.0` (spec sections 5 and 9).
- README (spec goal 5): "a hiring manager can follow in 2 minutes: GIF, live link, install snippet, architecture diagram, design decisions".
- Every link and image in the README is an absolute `https://` URL (it is read on npm too).
- Stefan logs in to npm and runs or explicitly approves every `npm publish`, `git push`, git tag and GitHub release. No npm token goes through chat or into a file in the repo.
- Live demo: `https://rag-chat-react.vercel.app` (`/live`, `/playground`, `/headless`). Repo: `https://github.com/stefanromeis/rag-chat-react`.
- All existing checks stay green: `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm e2e`.

## Review Focus

1. A README image or link that works on GitHub but breaks on npm (a relative path). The README in the tarball has only absolute URLs. Test in Task 2.
2. A tarball that ships `src/`, tests, a `.env` or a source map of the test setup, or that lacks `README.md`, `LICENSE` or one of the four entries. The file list is pinned. Test in Task 2.
3. A React 18 user installs the tarball: the four entry points import in plain Node ESM, and `renderToString(<RagChat endpoint="/x" />)` doesn't throw. Test in Task 3 (React 18 and 19).
4. A model answer that ends mid-citation (`… gloves [1, 2`) or that wraps the sentinel (`**NO_ANSWER**`, `` `NO_ANSWER` ``) reaches the visitor as raw text. It must become clean text or the no-answer state. Tests in Task 1.
5. A visitor opens `https://rag-chat-react.vercel.app/` or reloads a deep link like `/playground`: `/` lands on `/live`, and a reload shows the page, not a 404. Test in Task 5 (e2e for `/`; deep-link reload checked on the deployed site in Task 6).

---

### Task 1: Answer-text fixes before release

The two deferred review findings that a visitor of the live demo can actually see.

**Files:**
- Modify: `apps/api/src/answer/citationStream.ts`
- Test: `apps/api/test/citationStream.test.ts`

**Interfaces:**
- Consumes: `citationStream(source: AsyncIterable<string>, sourceCount: number)` as it is (yields `{type:"text", text}` or `{type:"no_answer"}`).
- Produces: same signature, stricter output.

- [ ] **Step 1: Write the failing tests** in `citationStream.test.ts`:
  - `drops an unclosed citation at the end of the stream`: chunks `["Wear gloves [1, 2"]`, 5 sources → joined text `"Wear gloves"`.
  - `treats a sentinel wrapped in markdown as no answer`: each of `["**NO_ANSWER**"]`, `` ["`NO_ANSWER`"] ``, `["NO_ANSWER."]`, `[" NO_ANSWER\n"]` → exactly `[{type:"no_answer"}]`.
  - `keeps a real answer that mentions the sentinel's words later`: `["Use a brass brush [1]. NO_ANSWER is not a word here."]` → text output (no `no_answer` item).
- [ ] **Step 2: Run them.** Run: `pnpm --filter api test citationStream`. Expected: the three new tests FAIL.
- [ ] **Step 3: Implement.** At final flush, drop a trailing unclosed `[digits(, digits)*` run and trailing whitespace. Sentinel check: before deciding, strip leading whitespace and the wrappers `**`, `__`, `` ` ``, `*`, `_`, then match `NO_ANSWER` followed only by optional wrappers, `.`, and whitespace up to the end of the reply. Keep holding output while the text could still become that shape.
- [ ] **Step 4: Run.** Run: `pnpm --filter api test`. Expected: all pass.
- [ ] **Step 5: Commit.** `git commit -m "fix(api): no dangling citation or wrapped sentinel in answers"` (add files first). The function is redeployed in Task 6.

### Task 2: Package files, README copy and the tarball check

**Files:**
- Create: `LICENSE` (MIT, "Copyright (c) 2026 Stefan Romeis"), `packages/rag-chat/scripts/check-pack.mjs`
- Modify: `packages/rag-chat/package.json`, `.gitignore` (add `packages/rag-chat/README.md`, `packages/rag-chat/LICENSE`), `.github/workflows/ci.yml` (run `pnpm --filter @stefanromeis/rag-chat check-pack` after `pnpm build`)

**Interfaces:**
- Produces: script `check-pack` in the package (`node scripts/check-pack.mjs`), used by CI and by Task 6. `prepack` copies `../../README.md` and `../../LICENSE` into the package folder.

- [ ] **Step 1: Write the failing check** `scripts/check-pack.mjs`. It runs `npm pack --dry-run --json` in the package folder, then fails, listing every problem, unless all of the following hold:
  - The tarball contains `package.json`, `README.md`, `LICENSE`, `dist/index.js`, `dist/core.js`, `dist/mock.js`, `dist/rag-chat.css`, `dist/index.d.ts`, `dist/core.d.ts`, `dist/mock/index.d.ts`.
  - No path starts with `src/`, `test/` or `scripts/`, and no path contains `.env`.
  - The packed size (the `size` field) is below 120 000 bytes (today: about 63 000).
  - The packed `README.md` contains `npm install @stefanromeis/rag-chat` and `https://rag-chat-react.vercel.app`.
  - The packed `README.md` has no Markdown link or image whose target doesn't start with `https://` or `#`.

  The README content is read from the package folder after `prepack` has run. If `npm pack --dry-run` turns out not to run `prepack`, the check runs the same copy itself before packing.
- [ ] **Step 2: Run it.** Run: `pnpm --filter @stefanromeis/rag-chat build && node packages/rag-chat/scripts/check-pack.mjs`. Expected: FAIL (README and LICENSE are missing).
- [ ] **Step 3: Fill in `package.json`:**
  - `"scripts"`: `"prepack": "node -e \"for (const f of ['README.md','LICENSE']) require('fs').copyFileSync('../../'+f, f)\""` and `"check-pack": "node scripts/check-pack.mjs"`. `check-pack` calls `npm pack --dry-run`, which runs `prepack`.
  - `"repository": {"type": "git", "url": "git+https://github.com/stefanromeis/rag-chat-react.git", "directory": "packages/rag-chat"}`
  - `"homepage": "https://rag-chat-react.vercel.app"`
  - `"bugs": "https://github.com/stefanromeis/rag-chat-react/issues"`
  - `"author": "Stefan Romeis"`
  - `"keywords": ["react", "rag", "chat", "citations", "streaming", "sse", "llm", "ai", "headless"]`
  - `"publishConfig": {"access": "public"}`

  Add the `LICENSE` file. Write a placeholder root `README.md`: a title, the install line, the live link and one sentence. Task 4 replaces it.
- [ ] **Step 4: Run it.** Run the Step 2 command. Expected: `check-pack OK`.
- [ ] **Step 5: Commit.** `git commit -m "chore(package): metadata, license, README copy, tarball check"`.

### Task 3: Consumer smoke test from the tarball

**Files:**
- Create: `packages/rag-chat/scripts/smoke-consumer.mjs`
- Modify: `packages/rag-chat/package.json` (script `smoke`), `.github/workflows/ci.yml` (run `pnpm --filter @stefanromeis/rag-chat smoke` after `check-pack`)

**Interfaces:**
- Consumes: the built package, and `npm pack` (Task 2's `prepack`).
- Produces: script `smoke`, used by CI and Task 6.

- [ ] **Step 1: Write the smoke script.** It runs `npm pack --pack-destination <tmp>`. Then, for each of `react@18 react-dom@18` and `react@19 react-dom@19`, it creates a fresh temp folder with `{"type":"module"}`, runs `npm install <tarball> <react> <react-dom> --no-audit --no-fund`, and runs a Node file there that:
  - imports `@stefanromeis/rag-chat/core` and checks that `parseSse`, `decodeEvent` and `createFetchTransport` are functions;
  - imports `@stefanromeis/rag-chat/mock` and checks that `createMockFetch` is a function;
  - imports `@stefanromeis/rag-chat` and `react-dom/server`, and checks that `renderToString(createElement(RagChat, { endpoint: "/x" }))` returns a string containing `rc-root`;
  - resolves `@stefanromeis/rag-chat/styles.css` with `import.meta.resolve`, and checks that the file exists and contains `--rc-glass-bg`.

  It exits non-zero and prints which React version failed. Temp folders go under `os.tmpdir()` and are removed at the end.
- [ ] **Step 2: Watch it fail once on purpose.** Temporarily rename `exports["./mock"]` in `package.json` to `"./mocks"` and rebuild. Run: `pnpm --filter @stefanromeis/rag-chat smoke`. Expected: FAIL naming `@stefanromeis/rag-chat/mock`. Revert the rename.
- [ ] **Step 3: Run it.** Run: `pnpm --filter @stefanromeis/rag-chat build && pnpm --filter @stefanromeis/rag-chat smoke`. Expected: `smoke OK (react 18, react 19)`. If React 18's server render logs the known `useLayoutEffect` warning, that's fine; an exception isn't.
- [ ] **Step 4: Commit.** `git commit -m "test(package): install the tarball in React 18 and 19 consumers"`.

### Task 4: README, diagram and GIF

**Files:**
- Create: `docs/diagram.svg`, `docs/demo.gif`, `apps/demo/e2e/demo-gif.spec.ts`, `apps/demo/scripts/encode-gif.mjs`
- Modify: `README.md` (full text), `apps/demo/package.json` (devDependencies `gifenc`, `pngjs`)

**Interfaces:**
- Consumes: `apps/demo/e2e/fixtures/live-answer.sse` and the `serve()` pattern from `apps/demo/e2e/live.spec.ts`.
- Produces: `docs/demo.gif` (at most 2.5 MB, 1000 px wide or less) and `docs/diagram.svg`, both referenced by `https://raw.githubusercontent.com/stefanromeis/rag-chat-react/main/docs/<file>`.

- [ ] **Step 1: The GIF spec.** It is opt-in like `screenshots.spec.ts`: it is skipped unless `DEMO_GIF=1`.
  - Viewport 1000×640, light theme, `/live` with the API answered from the fixture.
  - It clicks the suggestion "How do I clean the anilox roller?" and takes a PNG every 120 ms while the answer streams, until `data-status="done"`.
  - It holds 1 s, opens citation 1, holds 2.5 s on the highlighted passage, and closes.
  - Frames go to `apps/demo/test-results/gif-frames/NNN.png`.

  `encode-gif.mjs` decodes the PNGs with `pngjs`, scales them to 800 px wide, quantizes each frame with `gifenc` (256 colours), and writes `docs/demo.gif` with each frame's delay. Run: `DEMO_GIF=1 pnpm --filter demo e2e demo-gif && node apps/demo/scripts/encode-gif.mjs`. Expected: `docs/demo.gif` exists, is under 2.5 MB, and plays the sequence when opened in the browser pane.
- [ ] **Step 2: The diagram.** `docs/diagram.svg`, about 800×300, on a white background with a 1px border so it reads in dark mode. Three boxes left to right:
  1. "Your React app": `<RagChat>` or `useRagChat()`.
  2. "@stefanromeis/rag-chat": transport → SSE parser → reducer → components.
  3. "Any backend": "POST {question, history} → SSE: sources, token, no_answer, done, error".

  A second row under box 3, in grey: "Live demo: Hono on Supabase Edge · pgvector · Gemini". Text is in system-ui; there are no external fonts or images. Check: it opens in the browser pane and reads clearly at 100% zoom.
- [ ] **Step 3: Write `README.md`.** Sections in this order, with absolute URLs throughout:
  1. Title and one line, from the `description` in `package.json`.
  2. Badges: npm version (`https://img.shields.io/npm/v/@stefanromeis/rag-chat`), CI, MIT license.
  3. The GIF, linked to the live demo.
  4. "Try it": live demo, playground, headless example.
  5. "Install": `npm install @stefanromeis/rag-chat`, plus a 10-line `<RagChat endpoint="/api/ask" />` example with the CSS import.
  6. "Headless": the `useRagChat` sketch from spec section 8, using the real names from `src/index.ts`.
  7. "Backend contract": the five events table from spec section 7, the second `sources` note, and a link to `apps/api` as a working example.
  8. The diagram.
  9. "Design decisions": 5 to 7 bullets, each one line, taken from `docs/ARCHITECTURE.md`:
     - vendor-free wire contract;
     - honest no-answer state;
     - screen readers hear the finished answer once;
     - plain CSS custom properties, no UI kit;
     - one `<dialog>` for side panel and bottom sheet;
     - zero-cost live backend.
  10. "Docs": a link to `docs/ARCHITECTURE.md` on GitHub.
  11. "License".

  Keep it under 200 lines.
- [ ] **Step 4: Run the checks.** Run: `pnpm lint && pnpm --filter @stefanromeis/rag-chat build && pnpm --filter @stefanromeis/rag-chat check-pack`. Expected: pass. Also check that every URL in the README returns 200 except the npm badge, which shows "not found" until Task 6: `grep -o 'https://[^) "]*' README.md | sort -u | xargs -n1 curl -s -o /dev/null -w "%{http_code} %{url}\n"`. Expected: 200 for each, or 404 only for not-yet-existing raw asset URLs on `main` until this branch is merged.
- [ ] **Step 5: Commit.** `git commit -m "docs: README with demo GIF, diagram and design decisions"`.

### Task 5: Landing on `/live`, Changesets, release workflow

**Files:**
- Modify: `apps/demo/app/routes/home.tsx` (`<Navigate to="/live" replace />`), `apps/demo/e2e/live.spec.ts`, root `package.json` (devDependency `@changesets/cli`; scripts `changeset`, `version-packages`: `changeset version`, `release`: `pnpm build && pnpm --filter @stefanromeis/rag-chat check-pack && changeset publish`)
- Create: `.changeset/config.json`, `.changeset/first-release.md`, `.github/workflows/release.yml`; generated: `packages/rag-chat/CHANGELOG.md`

**Interfaces:**
- Consumes: Task 2 and 3 scripts.
- Produces: package version `0.1.0` and its `CHANGELOG.md`; a workflow that publishes later versions.

- [ ] **Step 1: Write the failing e2e test** `root lands on the live demo` in `live.spec.ts`: `page.goto("/")` → `expect(page).toHaveURL(/\/live$/)` and the data notice is visible. Run: `pnpm --filter demo e2e live -g "root lands"`. Expected: FAIL (it lands on `/playground`).
- [ ] **Step 2: Change `home.tsx`.** Run the same command. Expected: PASS. In the README, the live link stays the bare domain.
- [ ] **Step 3: Set up Changesets.**
  - `.changeset/config.json`: `"baseBranch": "main"`, `"access": "public"`, `"ignore": ["demo", "api"]`, `"changelog": "@changesets/cli/changelog"`.
  - `.changeset/first-release.md`: `"@stefanromeis/rag-chat": minor`, with a 4-line summary of what 0.1.0 contains.
  - Run: `pnpm changeset version`. Expected: `packages/rag-chat/package.json` is at `"version": "0.1.0"`, `CHANGELOG.md` exists with the summary, and `.changeset/first-release.md` is consumed.
- [ ] **Step 4: Write `.github/workflows/release.yml`.**
  - Trigger on push to `main`; `concurrency: release`.
  - Permissions: `contents: write`, `pull-requests: write`, `id-token: write`.
  - Steps: checkout, pnpm, Node 22 with `registry-url: https://registry.npmjs.org`, `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, then `changesets/action@v1` with `publish: pnpm release` and `version: pnpm version-packages`.
  - Env: `NPM_CONFIG_PROVENANCE: true` and `GITHUB_TOKEN`. No `NPM_TOKEN`: npm trusted publishing provides the credentials.
  - Add a comment at the top: "Publishing needs the npm trusted publisher for stefanromeis/rag-chat-react, workflow release.yml (set up on npmjs.com after the first publish)."

  Run: `pnpm lint`, and check the workflow file is valid YAML with `node -e "require('yaml')"` if `yaml` is available, otherwise by eye. Expected: pass.
- [ ] **Step 5: Run all checks.** Run: `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm e2e && pnpm --filter @stefanromeis/rag-chat check-pack && pnpm --filter @stefanromeis/rag-chat smoke`. Expected: all pass.
- [ ] **Step 6: Commit.** `git commit -m "chore: release 0.1.0 with changesets; / lands on the live demo"`.

### Task 6: Publish and verify (Stefan's account steps)

This task runs after the final review, the merge into main, and Stefan's OK for each outward step.

- [ ] **Step 1: Ship the backend and site.**
  - Run `supabase functions deploy ask` (Task 1's fix). Then run `vercel deploy --prod` (Task 5's landing change), but only with Stefan's OK.
  - Expected: `https://rag-chat-react.vercel.app/` shows `/live`, and reloading `https://rag-chat-react.vercel.app/playground` shows the playground.
  - The answer cache retires itself: `cacheVersion` covers the prompt, not `citationStream`. So clear the cached answers with `delete from public.answer_cache;` and re-warm the four suggestions.
- [ ] **Step 2: Stefan logs in to npm.** In his own terminal he runs `npm login`, checks `npm whoami`, and confirms that the `@stefanromeis` scope is his (`npm org ls stefanromeis` or the npm profile page). Two-factor authentication should be on.
- [ ] **Step 3: Last dry run.** Run: `pnpm --filter @stefanromeis/rag-chat build && pnpm --filter @stefanromeis/rag-chat check-pack && pnpm --filter @stefanromeis/rag-chat smoke`. Expected: all OK, version 0.1.0.
- [ ] **Step 4: Publish 0.1.0.** This happens after the merge into local `main` and before `main` is pushed: `pnpm publish` refuses to run off `main` or with a dirty tree. Stefan rebuilds (`pnpm --filter @stefanromeis/rag-chat build`), then runs `cd packages/rag-chat && pnpm publish --access public` himself, entering his 2FA code. If npm lets Stefan set up a trusted publisher before the package exists, he does that instead, and the next push to `main` lets `release.yml` publish 0.1.0 with provenance.
  - Expected: `npm view @stefanromeis/rag-chat version` prints `0.1.0`.
- [ ] **Step 5: Verify from the registry.** Run Task 3's smoke script against the registry instead of the tarball: `SMOKE_FROM=registry pnpm --filter @stefanromeis/rag-chat smoke`. Add that switch in this step: with `SMOKE_FROM=registry`, it installs `@stefanromeis/rag-chat@0.1.0` instead of the tarball.
  - Expected: `smoke OK`.
  - Also check the npm page by eye in the browser pane: the README shows, the GIF plays, the diagram shows, and the links work.
- [ ] **Step 6: Tag and release.** No manual tag. Changesets tags a workspace package as `@stefanromeis/rag-chat@0.1.0`, not `v0.1.0`. When `main` is pushed after Step 4, `release.yml` sees 0.1.0 already on npm, creates and pushes that tag, and `changesets/action` creates the GitHub release. Check: `git ls-remote --tags origin` lists `@stefanromeis/rag-chat@0.1.0`, and the release page shows it. If the action made no release, Stefan approves `gh release create '@stefanromeis/rag-chat@0.1.0' --notes-file <the 0.1.0 section of CHANGELOG.md>`.
- [ ] **Step 7: Trusted publishing.** Stefan adds the trusted publisher on npmjs.com: package settings → Trusted publisher → GitHub Actions, `stefanromeis/rag-chat-react`, workflow `release.yml`. Later releases then go through the Changesets PR.
- [ ] **Step 8: Gemini limit.** Stefan reads the free requests-per-day limit for `LLM_MODEL` in AI Studio. If it's 200 or less, lower `GLOBAL_LIMIT.limit` in `apps/api/src/app.ts` to 80% of it, with a test in `app.test.ts` that pins the new value, and redeploy the function.

### Task 7: CV and LinkedIn text (draft for Stefan, not committed)

- [ ] **Step 1: Draft three texts.** Deliver them in chat or a private doc, not in the repo:
  - **A CV line**, at most 2 lines: the project, role and stack, with the npm and live links.
  - **A CV project entry:** 4 bullets on what it shows (library API design with headless and ready-made layers, a streaming protocol, accessibility, a zero-cost live RAG backend), each one line.
  - **A LinkedIn post**, at most 150 words: the problem, what it is, the GIF, and three links (live demo, npm, GitHub).

  Write them in English, with German versions if Stefan wants them. Stefan edits and posts them himself.

## Verification at the end

Run: `pnpm install --frozen-lockfile && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm e2e && pnpm --filter @stefanromeis/rag-chat check-pack && pnpm --filter @stefanromeis/rag-chat smoke && supabase test db`. Expected: exit 0 everywhere.
Then, after Task 6: `npm view @stefanromeis/rag-chat version` prints `0.1.0`, and `https://www.npmjs.com/package/@stefanromeis/rag-chat` shows the README with the GIF.
