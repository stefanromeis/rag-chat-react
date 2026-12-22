# Architecture

`@stefanromeis/rag-chat` is a React chat UI for retrieval-augmented generation (RAG) apps. It streams an
answer, shows inline citations `[n]`, opens the cited passage with its highlights, and says plainly when the
documents don't cover a question. This document explains how the code is built and why: the layers, the
data flow, the state model, the rendering and accessibility decisions, and how it is tested.

The product-level design (goals, wire contract, visual direction) lives in
[`docs/superpowers/specs/2026-12-21-rag-chat-ui-design.md`](superpowers/specs/2026-12-21-rag-chat-ui-design.md);
the design tokens in [`…/2026-12-21-chat-ui-visual-notes.md`](superpowers/specs/2026-12-21-chat-ui-visual-notes.md).

## Contents

1. [Repository layout](#1-repository-layout)
2. [Layers](#2-layers)
3. [Package entry points](#3-package-entry-points)
4. [The wire contract](#4-the-wire-contract)
5. [Data flow of one question](#5-data-flow-of-one-question)
6. [State model](#6-state-model)
7. [The `useRagChat` hook](#7-the-useragchat-hook)
8. [Text pipeline](#8-text-pipeline)
9. [Components](#9-components)
10. [Accessibility architecture](#10-accessibility-architecture)
11. [Styling](#11-styling)
12. [Server rendering and React versions](#12-server-rendering-and-react-versions)
13. [Errors](#13-errors)
14. [Testing strategy](#14-testing-strategy)
15. [The demo app](#15-the-demo-app)
16. [Known limits](#16-known-limits)
17. [Live backend](#17-live-backend)

---

## 1. Repository layout

A pnpm workspace with one published package and one private demo app.

```
packages/rag-chat/            the npm package @stefanromeis/rag-chat
  src/
    types.ts                  every shared type: Source, RagEvent, ChatMessage, ChatAction …
    stream/                   bytes → frames → typed events
      parseSse.ts               Server-Sent Events parser (WHATWG rules)
      decodeEvent.ts            frame → RagEvent, validation, ProtocolError
      normalizeHighlights.ts    validate, sort and merge highlight ranges
    transport/
      fetchTransport.ts         the default Transport: POST JSON, read SSE
    chat/                     state
      chatReducer.ts            pure state transitions + buildHistory
      selectors.ts              getPhase (searching / writing / …)
      createId.ts               counter-based ids (stable across SSR + hydration)
      useRagChat.ts             the hook: reducer + transport + lifecycle
    text/                     pure text helpers, no React
      parseMarkdown.ts          safe markdown subset → AST, with citations
      parseCitations.ts         [n] / [n, m] markers → parts
      plainText.ts              what a screen reader hears
      formatForCopy.ts          answer + "Sources:" list for the clipboard
      excerpt.ts                preview text from a range
      sourceGroups.ts           cited chips, passage/document counts, LOW_MATCH
      errorText.ts              plain-language copy per error kind
      safeHref.ts               http(s)/relative URLs only
    components/               the React UI (one file per part)
    styles/rag-chat.css       all styles, driven by --rc-* custom properties
    mock/                     createMockFetch + scenarios (demo and tests)
    core.ts                   entry "./core"  — logic only
    index.ts                  entry "."       — logic + hook + components
  test/                       Vitest unit/component tests (jsdom; some in node)
  scripts/check-dist.mjs      post-build guard on the published output

apps/demo/                    React Router 8 SPA, private
  app/routes/playground.tsx     <RagChat> over the mock backend
  app/routes/headless.tsx       the bare hook, no components (the "build your own UI" example)
  app/routes/live.tsx           <RagChat> on the live backend (section 17)
  e2e/                          Playwright specs, axe checks, screenshot spec

apps/api/                     the live backend, private (section 17)
  src/                          plain TypeScript, runs on Node (tests) and Deno (Edge Function)
  scripts/                      ingest.ts (load corpus/fx8), calibrate.ts (pick the score cutoff)
supabase/                     migrations (pgvector, cache, quota), pgTAP test, function config
corpus/fx8/                   the fictional FX-8 manuals the live demo answers from
```

## 2. Layers

Each layer only depends on the ones below it. Everything under the hook is plain TypeScript with no React,
which is what makes the `./core` entry possible (section 3).

```mermaid
flowchart TB
  subgraph UI["React UI  (src/components, styles)"]
    RagChat --> Provider["RagChatProvider / context"]
    Provider --> Parts["MessageList · Composer · Citation · SourcePanel · EmptyState …"]
  end
  subgraph Hook["Hook  (src/chat/useRagChat.ts)"]
    useRagChat
  end
  subgraph Core["Core — no React  (./core entry)"]
    Reducer["chatReducer · buildHistory · getPhase"]
    Text["text/*  parseMarkdown · parseCitations · plainText · …"]
    Transport["createFetchTransport"]
    Stream["parseSse → decodeEvent → normalizeHighlights"]
  end
  Backend[("RAG backend<br/>POST → text/event-stream")]

  Parts --> useRagChat
  Parts --> Text
  useRagChat --> Reducer
  useRagChat --> Transport
  Transport --> Stream
  Transport -- fetch --> Backend
```

The seams are deliberate:

| Seam | Type | Why it is a seam |
| --- | --- | --- |
| Backend ↔ client | `Transport = (request, signal) => AsyncIterable<RagEvent>` | Swap SSE-over-fetch for anything (WebSocket, a server action, a test double) without touching state or UI. |
| Events ↔ state | `chatReducer(state, action)` | Every state transition is a pure function, unit-tested without React or timers. |
| State ↔ UI | `UseRagChatResult` | Teams with their own design system use only the hook; the components are optional. |
| Logic ↔ components | `RagChatProvider` context | Parts can be rearranged in a custom layout and still share one chat. |

There are three ways to use the package, from most to least control:

1. **Hook only:** `useRagChat()` plus your own markup (see `apps/demo/app/routes/headless.tsx`).
2. **Parts:** `RagChatProvider` with `MessageList`, `Composer`, `SourcePanel`, `Suggestions`, … in your own layout.
3. **Ready-made:** `<RagChat endpoint="/api/ask" />` plus `import "@stefanromeis/rag-chat/styles.css"`.

## 3. Package entry points

| Import | File | Contents | `"use client"` |
| --- | --- | --- | --- |
| `@stefanromeis/rag-chat` | `dist/index.js` | everything: core + hook + components | yes |
| `@stefanromeis/rag-chat/core` | `dist/core.js` | types, stream, transport, reducer, text helpers | **no** |
| `@stefanromeis/rag-chat/mock` | `dist/mock.js` | `createMockFetch`, scenarios, fixtures | no |
| `@stefanromeis/rag-chat/styles.css` | `dist/rag-chat.css` | the stylesheet | — |

- **Why two code entries.** In the Next.js App Router, a module marked `"use client"` can't be called from a
  server component. The main entry must carry the directive (it has hooks and components), so the pure helpers
  (`formatForCopy`, `parseMarkdown`, `plainText`, `decodeEvent`, …) are also published from `./core`, which a
  server component or a Node backend can import.
- **How the directive is added.** Vite's library build adds a banner to the `index` chunk only
  (`vite.config.ts`). Shared code lands in a hashed `core-*.js` chunk that both entries import.
- **CSS ships as a file**, not injected from JS: hosts decide when to load it, and `sideEffects: ["**/*.css"]`
  keeps tree-shaking safe.
- **Guards.** `scripts/check-dist.mjs` fails the build if `index.js` loses the directive, if `core.js` or
  `mock.js` gain it or import React, if the stylesheet is missing, or if an export lacks a `default` condition.
  `attw --profile esm-only` then checks that the type declarations resolve under `node16` and `bundler`.
  Relative imports carry `.js` extensions so the `.d.ts` files resolve under `nodenext`.
- **ESM only.** No CommonJS build; `require()` users need a dynamic `import()`.

## 4. The wire contract

The client sends `POST { question, history }` and reads a `text/event-stream` response. The full contract is
section 7 of the design spec; in short:

| Event | Data | Effect |
| --- | --- | --- |
| `sources` | `Source[]` | the retrieved passages, before any text |
| `token` | `{ text }` | appended to the answer |
| `no_answer` | `{ reason? }` | terminal: "Not found in your documents" |
| `done` | `{ usage? }` | terminal: answer complete |
| `error` | `{ message, retryable, code? }` | terminal: backend error, `message` is shown to the user |

- **Citations** are plain text markers in the tokens: `[1]` refers to `sources[0]`.
- **A second `sources`.** `sources` may be sent once more before `done`, with the same passages in the same order and `highlights` filled in; clients replace the earlier list. The reducer already treats every `sources` event as a replacement, so this needs no client change; the live backend uses it to add highlights once it knows which sentences the answer cited.
- **Highlights** are `[start, end)` ranges in **UTF-16 code units** into `passage` (what `String.prototype.slice`
  uses), so emoji and accents need no conversion. `decodeEvent` validates, sorts and merges them; invalid ranges
  are dropped, not fatal. A legacy single `highlight` is accepted.
- **Forward compatibility.** Unknown event names are ignored (`decodeEvent` returns `null`), so a newer backend
  can add events without breaking older clients. A malformed *known* event is a `ProtocolError`.
- **History** (`buildHistory`) contains only finished question/answer pairs (`done` or `stopped`, non-empty), so
  user and assistant turns always alternate; it is capped at `maxHistory` items (default 10).

## 5. Data flow of one question

```mermaid
sequenceDiagram
  participant U as User
  participant C as Composer
  participant H as useRagChat
  participant R as chatReducer
  participant T as fetchTransport
  participant B as Backend

  U->>C: types, presses Enter
  C->>H: ask(question)
  H->>R: {type: "ask"} → user msg + assistant msg (streaming)
  H->>T: transport({question, history}, signal)
  T->>B: POST /api/ask
  B-->>T: event: sources
  T-->>H: {type: "sources"}
  H->>R: {type: "event"} → message.sources
  loop every token
    B-->>T: event: token
    T-->>H: {type: "token"}
    H->>R: content += text
  end
  B-->>T: event: done
  T-->>H: {type: "done"}
  H->>R: status → done (chat idle again)
  Note over H: flight released before the stream finishes closing
```

The transport is an async generator: the hook pulls events with `for await`, so back-pressure and cancellation
come for free. `stop()` aborts the `AbortController`; `parseSse` cancels the body reader on abort, which closes
the connection.

## 6. State model

`ChatState = { messages, status }`. `status` is `"streaming"` while one answer is in flight, otherwise `"idle"`.
Only one question can be in flight at a time.

Each assistant message has its own lifecycle:

```mermaid
stateDiagram-v2
  [*] --> streaming: ask
  streaming --> done: done
  streaming --> no_answer: no_answer
  streaming --> error: error event
  streaming --> error: stream ended early (end → cut_off)
  streaming --> stopped: stop()
  done --> [*]
  no_answer --> [*]
  error --> [*]
  stopped --> [*]
```

- **Phases for the status line.** `getPhase` splits `streaming` into `searching` (nothing yet) and `writing`
  (sources or text arrived). The UI shows "Searching your documents…" and "Writing from 3 passages in 2 documents".
- **Events only touch a streaming message.** `updateStreaming` ignores events for a message that already ended,
  so a late token after Stop can't change it.
- **`retry`** removes the last question/answer pair (only when idle); the hook then asks the same question again.
  `editLast` removes the pair and hands the question back to refill the input.
- **Cut off.** If the stream ends while the message is still streaming, the reducer turns it into a retryable
  `cut_off` error rather than a silently truncated answer.

## 7. The `useRagChat` hook

The hook (`src/chat/useRagChat.ts`) wires the reducer to a transport. A few details matter for correctness:

- **`stateRef` mirrors the reducer synchronously.** Every action goes through `send()`, which applies
  `chatReducer` to a ref *and* dispatches to React. Callbacks fired in the same tick (`stop()` then `retry()`,
  or a terminal event followed by `ask()`) see each other's changes instead of a stale render.
- **`flightRef` = the request in flight** (`AbortController` + assistant id). It is the single source of truth
  for "can I ask now". It is released as soon as a terminal event arrives, before the stream finishes closing,
  so the next question isn't blocked by a slow connection teardown.
- **Effect cleanup sends `stop`.** The cleanup runs on unmount and also when React 19 hides the tree with
  `<Activity>` or Fast Refresh re-runs effects. In those cases state survives, so the answer must end as
  `stopped` instead of staying "streaming" with nothing feeding it.
- **Options live in a ref.** Changing `endpoint`, `headers`, `fetch` or `transport` between renders takes effect
  on the next question without restarting anything.
- **`activeSource` is derived, not stored.** The hook stores only `{ messageId, index, occurrence }` and looks
  the source up on every render; when the message disappears (retry, edit) `activeSource` becomes `null` and the
  panel closes by itself. Because the derived object is new on every streamed token, consumers key effects on
  its identity string, not the object (see `SourcePanel`).
- **Ids are counter-based** (`rc-u-1`, `rc-a-2`), not random, so server and client render the same markup.

## 8. Text pipeline

Answer text from a language model is untrusted input. The package never uses `dangerouslySetInnerHTML`; text is
parsed into a small AST and rendered as React elements.

```mermaid
flowchart LR
  content["message.content"] --> parse["parseMarkdown(content, sourceCount, {streaming})"]
  parse --> ast["Block[]: paragraph · list · heading<br/>Inline: text · strong · em · code · cite"]
  ast --> AnswerContent --> dom["React elements + Citation buttons"]
  ast --> plainText --> announcer["screen-reader announcement"]
```

- **The subset:** paragraphs, ordered/unordered lists (loose lists across blank lines, a `start` number),
  `#`–`###` headings, `**strong**`, `*em*`/`_em_`, `` `code` ``. Anything else stays literal text.
- **Order of parsing:** code spans first (citation markers inside `` `[1]` `` stay literal), then emphasis, then
  citations, so citations still work inside bold text and list items.
- **Citations are numbered by occurrence** across the whole answer (`[1]` twice → occurrences 0 and 1). The
  occurrence travels with `openSource`, so the clicked tag, and only that one, shows as pressed.
- **Streaming:** while streaming, an unfinished trailing `[1` is hidden instead of flashing as text, and an
  unclosed `**` renders literally until it closes.
- **Markers outside the sources** (`[7]` with 3 sources) stay plain text.
- **URLs** from source metadata go through `safeHref`: only `http:`, `https:` and relative URLs become links.

## 9. Components

```mermaid
flowchart TB
  RagChat["RagChat<br/>useRagChat + measured panel room"] --> Provider[RagChatProvider]
  Provider --> Sheet[".rc-sheet (glass)"]
  Provider --> SourcePanel["SourcePanel<br/>native dialog"]
  Sheet --> EmptyState --> Suggestions
  Sheet --> MessageList["MessageList<br/>role=log, aria-live=off"]
  Sheet --> Composer
  MessageList --> Announcer["Announcer<br/>role=status (polite)"]
  MessageList --> Message
  Message --> StatusLine["status line<br/>searching / writing"]
  Message --> AnswerContent --> Citation["Citation<br/>+ preview popover"]
  Message --> NoAnswer --> SourceButton
  Message --> AnswerFooter --> SourceButton
  Message --> ErrorNotice
```

- **Context.** `RagChatProvider` takes a `UseRagChatResult` and adds UI-only state: the composer `draft`,
  `inputRef` (where focus goes back to) and `returnFocusRef` (the element that opened the source panel).
  `useRagChatContext()` throws a clear error outside a provider.
- **`SourceButton`** is shared by cited-source chips and "passages checked": it records itself in
  `returnFocusRef`, opens the source and reflects `aria-pressed`. `Citation` does the same for inline tags.
- **Only the last answer has actions** (Copy, Ask again, Try again, Edit question), because retry and edit
  always act on the last pair.
- **`strings.ts`** holds every user-facing English string, so translation can come later without touching
  components.
- **`RagChat`** is the provider plus the default layout. While the side panel is open on a wide screen it
  measures how much the panel would cover the chat and pads its right edge by that amount, but only if at least
  480px of chat stays readable. A chat in a drawer or a left column is left alone.

## 10. Accessibility architecture

Accessibility is structural here, not decoration. The main decisions:

| Concern | Decision |
| --- | --- |
| Streaming and screen readers | The conversation is `role="log"` with `aria-live="off"`, so tokens are never read word by word. A separate polite `role="status"` region (`Announcer`) announces each answer **once**, when it stops streaming, as plain text (`plainText`: no `**`, no `[1]`). Not found and stopped are announced the same way; errors use `role="alert"`. Restored history is never announced, because the announcer only speaks on a transition it saw from `streaming`. |
| Source panel | A native `<dialog>` opened with `showModal()`: the browser supplies the focus trap, the inert page behind and Esc. Every close path (Esc via `cancel`, Close, backdrop, swipe on the handle, the message disappearing) ends in `closeSource()`; the `close` event returns focus to the element that opened the panel, or to the question input if that element is gone. The heading is focused on open and labels the dialog. |
| Citation tags | Real `<button>`s named "Source n", `aria-pressed` when their passage is open, `aria-describedby` pointing at the preview. |
| Citation preview | `role="tooltip"`, shown after 150 ms hover or immediately on **keyboard** focus (not on click focus). It lives in the top layer (`popover="manual"`), placed and clamped inside the viewport, so no scroll box clips it. It stays while the pointer moves onto it and Escape dismisses it (WCAG 1.4.13). |
| Focus after actions | Buttons that remove themselves (Ask again, Try again, a suggestion, Edit question) move focus to the question input. |
| Hit targets | `--rc-hit` is 32px, 44px on small screens; citation tags get an invisible larger hit area. |
| Contrast | Measured from the real tokens by `test/contrast.test.ts` (see section 14), because axe can't see through glass. |

## 11. Styling

- **One stylesheet, all custom properties.** Every colour, the blur and the fonts are `--rc-*` properties
  declared on `:where(.rc-root)`, which has zero specificity, so a host can override any of them with a plain
  `.rc-root { --rc-accent: … }`. All component classes are prefixed `rc-`; nothing global is styled.
- **Theme.** `data-theme="light" | "dark" | "system"` on `.rc-root`. Dark overrides the tokens; `system` uses
  `prefers-color-scheme`. A forced theme always wins over `system`.
- **Glass.** Surfaces use `backdrop-filter: blur() saturate()` over a translucent background, with three
  fallbacks to a solid `--rc-surface-solid`: `data-transparency="reduce"` (the `transparency` prop),
  `prefers-reduced-transparency: reduce`, and browsers without `backdrop-filter`.
- **One panel, two layouts.** The same `<dialog>` is a 440px side panel at ≥ 900px (transparent backdrop) and a
  bottom sheet below that (75dvh, scrim, drag handle). The switch is CSS only.
- **Top layer.** The dialog and the citation preview render in the browser's top layer, which escapes every
  `overflow` and stacking context in the host page. They still inherit the `--rc-*` tokens from `.rc-root`
  because inheritance follows the DOM, not the layer.
- **Motion.** The progress bar and caret stop under `prefers-reduced-motion`.
- **Fonts.** The package uses system fonts by default; the demo sets `--rc-font-sans` / `--rc-font-serif` to
  Geist and Source Serif 4.

## 12. Server rendering and React versions

- **SSR-safe.** Nothing touches `window` or `document` during render; ids are counter-based; the dialog and
  popover are only driven from effects. `test/useRagChat.ssr.test.tsx` and `test/RagChat.ssr.test.tsx` render to
  a string in a Node environment with no DOM.
- **Frameworks.** In the Next.js App Router, import the components from a client component (the entry is already
  marked `"use client"`) and the helpers from `./core` anywhere. In React Router / Remix it works in framework
  or SPA mode.
- **React 18 and 19.** Peer range `^18.2.0 || ^19.0.0`. CI runs the unit tests a second time on React 18; the
  `<Activity>` test is skipped there because React 18 has no `Activity`.

## 13. Errors

Every failure becomes an `error` event with a `kind`, so the UI can explain it in plain words (`errorText`) and
decide whether "Try again" makes sense.

| Kind | Produced by | Retryable | Shown as |
| --- | --- | --- | --- |
| `network` | `fetch` rejects, the stream breaks, or an unexpected exception in the hook | yes | "Couldn't reach the server" |
| `http` | non-2xx response (body is cancelled at once) | 5xx and 429 | "The server had a problem", with the status code |
| `protocol` | 200 without `text/event-stream`, or a malformed known event | no | "Unexpected response" |
| `server` | the backend's own `error` event | as sent | "Something went wrong" + the backend's message |
| `cut_off` | the stream ended while the answer was still streaming | yes | "The answer was cut off" |

Retryable errors dim the partial text and offer **Try again**; the others offer **Edit question**. Aborts
(Stop, unmount) are never errors.

## 14. Testing strategy

| Layer | Tool | What it proves |
| --- | --- | --- |
| Stream, transport, reducer, text helpers | Vitest | Pure functions against the contract: CRLF split across chunks, invalid ranges, history rules, citation numbering, markdown edge cases, URL safety. |
| Hook | Vitest + Testing Library, `controlledTransport` | Exact event sequences pushed by the test: ordering, stop/retry races, `<Activity>` cleanup, a slow-closing stream. |
| Components | Vitest + Testing Library + user-event (jsdom) | Behaviour through roles and names: announcements, focus return, dialog close paths, previews, empty state. `test/setup.ts` shims only what jsdom lacks (`<dialog>` modal methods, `matchMedia`). |
| SSR | Vitest, node environment | The hook and `<RagChat>` render to a string without a DOM. |
| Contrast | Vitest, node environment | Reads the real tokens from `rag-chat.css`, composites glass over the page colour, and checks 42 text/surface pairs against WCAG in both themes and in solid mode. |
| End to end | Playwright (Chromium) + `@axe-core/playwright` | The real package in the demo: streaming, panel, swipe at 375px, no horizontal scroll, preview never clipped, axe (roles, names, ARIA) in both themes across states. |
| Published output | `check-dist.mjs`, `attw` | Entry points, directives, export conditions and type resolution. |

The mock backend is not a stub of the hook: `createMockFetch` returns a `fetch` that streams real SSE **bytes**,
so the real parser, decoder, transport and hook run end to end in the demo and in tests. Its scenarios
(`answer`, `no_answer`, `error_retryable`, `error_fatal`, `http_500`, `cut_off`, `slow`) reach every state on
purpose.

CI (`.github/workflows/ci.yml`) runs lint, typecheck, unit tests, build (with the dist checks) and e2e, plus a
second job with the unit tests on React 18.

## 15. The demo app

`apps/demo` is a React Router 8 app in SPA mode (`ssr: false`).

- **`/playground`** renders `<RagChat>` over the mock backend on a CMYK halftone backdrop, with a scenario picker,
  a theme switch and `?transparency=reduce` (browsers can't be told to reduce transparency from a test, which is
  why the prop exists).
- **`/live`** renders the same `<RagChat>` against the real backend of section 17, with the FX-8 manuals as
  documents and a notice that questions go to Gemini's free tier.
- **`/headless`** is the bare-hook example: plain markup over `useRagChat`, no components or package CSS.
- **Development** aliases the package to its `src`, so edits hot-reload; the production build uses the built
  `dist` through the exports map, exactly as a consumer would.
- **Screenshots** in `docs/screenshots/` come from an opt-in spec:
  `SCREENSHOTS=1 pnpm --filter demo e2e screenshots`.

## 16. Known limits

Deliberate, for v1:

- No page thumbnail or per-citation highlight ranges: the contract has no position-on-page data, and all
  highlighted ranges of a source look the same.
- No markdown links, tables or images in answers.
- English only (all strings are in `strings.ts` for later translation).
- The e2e suite runs in Chromium only; Safari and Firefox `<dialog>`, popover and `field-sizing` behaviour is
  not covered by tests yet.

Known small issues, deferred from the week-2 review:

- Citation markers inside inline code still count in the cited-source chips, the copied text and "cited twice"
  (the rendered tags are correct).
- `**bold `code` more**` shows the asterisks.
- Selecting passage text and releasing the mouse over the backdrop closes the panel.
- After closing the panel with the mouse, the citation's preview appears until focus moves.
- Dimmed partial text above a retryable error is about 3.8:1.
- A forced light theme doesn't set `color-scheme: light`, so a dark host page can give it dark scrollbars.
- React 18 logs a `useLayoutEffect` warning during server rendering.
- Long unbroken document titles overflow the empty-state chips.
- `check-dist` doesn't scan the shared `core-*.js` chunk for React imports.
- Citations rendered outside a provider are focusable buttons that do nothing.

## 17. Live backend

The package stays vendor-free; the live demo needs a server that speaks the wire contract of section 4. It runs at
zero cost: a Supabase Edge Function, Supabase's built-in embedding model, pgvector, and the Gemini free tier.

```mermaid
flowchart LR
  B[Browser /live] -- POST question + history --> F[Edge Function ask<br/>Hono]
  F -- first question? --> C[(answer_cache)]
  C -- hit: replay --> B
  F -- take 10/h per visitor, 200/day --> Q[(quota)]
  F -- gte-small embedding --> V[(passages<br/>pgvector)]
  V -- top 5 --> G{best score ≥ MIN_SCORE?}
  G -- no --> N[sources + no_answer]
  G -- yes --> L[Llm: Gemini] --> S[citation stream] --> B
```

- **Code.** `apps/api` is plain TypeScript with web-standard APIs only, so the same files run under Vitest on
  Node and in the Deno Edge Function. `src/edge.ts` is the only Deno-specific file; it reads the environment and
  wires the real dependencies into `createApp(deps)`. Every dependency (embedder, store, model, cache, quota) is
  an interface, so `test/app.test.ts` drives the real route with fakes and reads the stream back through the
  package's own `createFetchTransport`.
- **Ingestion.** `pnpm --filter api ingest` chunks `corpus/fx8/*.md` by page and heading (at most 1 200
  characters), embeds each chunk with the same `gte-small` model (`@huggingface/transformers` on Node), and
  replaces all rows of `passages`. It also empties the answer cache, since old answers may cite old passages.
- **Cutoff.** A question whose best passage scores below `MIN_SCORE` (0.86) gets `sources` and `no_answer`
  without a model call. `pnpm --filter api calibrate` measures the demo questions of `corpus/fx8/README.md`; the
  answerable and off-topic scores overlap (a near miss like "calibrate the register sensor" scores 0.91), so the
  cutoff sits just under the lowest answerable question and the model decides the rest.
- **Model seam.** `Llm.stream(request, signal)` yields text. `src/llm/gemini.ts` is the only file that knows
  Gemini; the model id comes from `LLM_MODEL`. 429 and lasting 503 become `LlmBusyError` ("busy", retryable); one
  503 before any text is retried quietly. Swapping providers means one new adapter file.
- **Grounding.** The prompt numbers the passages and asks for `[n]` citations, or exactly `NO_ANSWER` when the
  passages don't contain the answer. `citationStream` turns the token stream into safe text: it holds back output
  while it could still be the sentinel or an unfinished `[2,`, and drops numbers with no passage.
- **Highlights.** After the answer, each cited sentence is compared with the sentences of its passages (word
  overlap); matches become highlight ranges, and `sources` is sent once more before `done`.
- **Cost guards.** First questions that finish are cached by their normalised text and replayed with a short delay
  per token, using no quota; follow-ups (with history) are never served from the cache. Visitors are counted by a
  salted SHA-256 of their IP. Over a limit the visitor sees a friendly, non-retryable `rate_limited` error rather
  than invented answers.
- **Security.** Tables have row-level security with no policies: only the function's service role reads them.
  The function needs no JWT (it is public) but allows browser calls only from `ALLOWED_ORIGINS` and localhost.
  Secrets live in Supabase secrets and a git-ignored `apps/api/.env`.
- **Hosting.** The demo SPA is static on Vercel (`vercel.json`); `VITE_API_URL` points `/live` at the function.
  Setup and deploy commands are in `apps/api/README.md`.
