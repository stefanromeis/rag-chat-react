# Week 1: Core Streaming Hook and Mocked Playground — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A pnpm monorepo with the `@stefanromeis/rag-chat` package (SSE stream parser, fetch transport, `useRagChat` hook, mock backend) and a demo playground where every stream state can be triggered on purpose.

**Architecture:** Bytes → `parseSse` (SSE frames) → `decodeEvent` (typed `RagEvent`) → `Transport` (async iterable of events) → `chatReducer` (pure state) ← driven by `useRagChat`. The mock backend is a fake `fetch` that streams real SSE bytes, so the playground exercises the same pipeline a real backend does. Week 1 has no styled components: the playground renders hook state with bare markup.

**Tech Stack:** TypeScript 5, React 19 (dev) with peer `^18.2.0 || ^19.0.0`, Vite library mode + `vite-plugin-dts`, Vitest + Testing Library (jsdom), ESLint (flat config, typescript-eslint, eslint-plugin-react-hooks), React Router v7 framework mode in SPA mode (`ssr: false`) for the demo, Playwright, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-21-rag-chat-ui-design.md`, plus `docs/superpowers/specs/2026-12-21-chat-ui-visual-notes.md` (section 2 lists what the chosen visual design needs from the hook and contract; this plan covers the [contract], [hook], [util] and [mock] items, and leaves [component] items to week 2).

## Global Constraints

- Node 22, pnpm 11 (`"packageManager": "pnpm@11.25.0"` in root `package.json`).
- Package name `@stefanromeis/rag-chat` (placeholder until the npm scope is confirmed), `"private": false`, version `0.0.0`.
- React and react-dom are **peer** dependencies only: `"react": "^18.2.0 || ^19.0.0"`. The package has **zero runtime dependencies** in week 1 (anti-goal: no heavy deps).
- No Tailwind, no UI kit, in the package or the demo.
- Request body is exactly `{ "question": string, "history": [{ "role": "user"|"assistant", "content": string }] }`, POST, `Content-Type: application/json`, `Accept: text/event-stream`.
- SSE event names are exactly `sources`, `token`, `no_answer`, `done`, `error`. `data:` is JSON. `sources` data is an array; the others are objects as in spec section 7.
- Citations stay in the answer text as `[n]` (1-based, pointing to `sources` by position). `parseCitations` (Task 5) turns them into parts; the week-1 playground uses it only to show which sources were cited.
- Highlight offsets are **UTF-16 code-unit offsets** (JavaScript string indices) into `passage`, `[start, end)`. Sources carry `highlights?: Array<[number, number]>`; the legacy single `highlight` is still accepted and normalised to `highlights`.
- Per-citation ranges (which range a given `[n]` refers to) are **not** in v1: all ranges of an opened source are highlighted, the opened occurrence is known only by its index in the text.
- ESM only. Output in `packages/rag-chat/dist`.
- Must work in Next.js App Router and React Router v7 / Remix: `dist/index.js` starts with `"use client";` (the mock entry does not need it), and nothing touches `window`/`document` during render.
- No `crypto.randomUUID()` (missing on plain-`http` non-localhost origins): ids come from a module counter.

## Review Focus

1. **Chunks split mid-line or mid-UTF-8 character** (German umlauts, "ü" split across two network chunks): the text arrives intact. Test in Task 1.
2. **Stream ends without `done`, `no_answer` or `error`** (connection dropped, proxy timeout): the partial answer is kept and the message becomes an error "The answer was cut off." with `retryable: true`. Tests in Tasks 3 and 4.
3. **Non-SSE error response** (an HTML 502 page from a proxy, or a JSON 400): there's no JSON parse crash. The result is one `error` event that is retryable for 5xx/429 and not retryable otherwise. Test in Task 2.
4. **Double submit / asking while an answer streams**: only one request is in flight, and the second `ask` is ignored. Test in Task 4.
5. **Stop or unmount mid-stream**: the fetch is aborted. After a stop, the message is `stopped` (not an error) with its partial text. After unmount there are no state updates and no console errors. Test in Task 4.

---

## File Structure

```
package.json                      root scripts: build, test, lint, typecheck, e2e
pnpm-workspace.yaml               packages/*, apps/*
tsconfig.base.json                strict, ES2022, moduleResolution "bundler", jsx react-jsx
eslint.config.js                  flat config for the whole repo
.github/workflows/ci.yml          install, lint, typecheck, test, build, e2e
packages/rag-chat/
  package.json                    exports ".", "./mock"; peerDeps; scripts
  vite.config.ts                  lib mode, entries src/index.ts + src/mock/index.ts, dts plugin, "use client" banner, vitest config (jsdom)
  scripts/check-dist.mjs          postbuild check of the built entries
  src/chat/createId.ts            counter-based ids
  tsconfig.json
  src/types.ts                    Source, RagEvent, HistoryItem, AskRequest, Transport, message + state types
  src/stream/parseSse.ts          bytes → SSE frames
  src/stream/decodeEvent.ts       SSE frame → RagEvent | null
  src/transport/fetchTransport.ts createFetchTransport
  src/chat/chatReducer.ts         pure state machine + buildHistory
  src/chat/useRagChat.ts          the hook
  src/chat/selectors.ts           getPhase
  src/text/parseCitations.ts      [n] markers → parts, cited-source counts
  src/text/excerpt.ts             preview text for a source
  src/text/formatForCopy.ts       copy text with or without markers
  src/stream/normalizeHighlights.ts  validate/sort/merge highlight ranges
  src/mock/scenarios.ts           fixture sources/answers per scenario
  src/mock/createMockFetch.ts     fake fetch streaming SSE
  src/mock/index.ts               mock entry
  src/index.ts                    public entry
  test/*.test.ts(x)               one test file per src module
apps/demo/
  package.json, vite.config.ts, react-router.config.ts (ssr: false), tsconfig.json
  app/root.tsx, app/routes.ts
  app/routes/playground.tsx       scenario picker + bare hook UI
  e2e/playground.spec.ts          Playwright smoke
  playwright.config.ts
```

---

### Task 1: Workspace scaffold and SSE parser

**Files:**
- Create: all root files above, `packages/rag-chat/{package.json,vite.config.ts,tsconfig.json,scripts/check-dist.mjs}`, `src/types.ts`, `src/stream/parseSse.ts`, `src/index.ts`
- Test: `packages/rag-chat/test/parseSse.test.ts`

**Interfaces:**
- Produces:
  - `type SseFrame = { event: string; data: string }` (event defaults to `"message"`; multi-line `data:` joined with `\n`)
  - `parseSse(stream: ReadableStream<Uint8Array>, signal?: AbortSignal): AsyncGenerator<SseFrame>`
  - `src/types.ts` (used by all later tasks):
    ```ts
    export type Range = [start: number, end: number]; // UTF-16 offsets into passage, end exclusive
    export type Source = {
      id: string;            // passage/chunk id
      documentId?: string;   // groups passages from the same document; UI falls back to title
      title: string; page?: number; url?: string; passage: string;
      highlights?: Range[];  // validated, sorted, non-overlapping after decoding
      score?: number;        // 0–1, higher = closer match
    };
    export type ErrorKind = "network" | "http" | "server" | "cut_off" | "protocol";
    export type RagEvent =
      | { type: "sources"; sources: Source[] }
      | { type: "token"; text: string }
      | { type: "no_answer"; reason?: string }
      | { type: "done"; usage?: Record<string, number> }
      | { type: "error"; kind: ErrorKind; message: string; retryable: boolean; code?: string };
    export type HistoryItem = { role: "user" | "assistant"; content: string };
    export type AskRequest = { question: string; history: HistoryItem[] };
    export type Transport = (request: AskRequest, signal: AbortSignal) => AsyncIterable<RagEvent>;
    ```

- [ ] **Step 1: Scaffold the workspace.** Root `package.json` scripts: `"build": "pnpm -r build"`, `"test": "pnpm -r test"`, `"lint": "eslint ."`, `"typecheck": "pnpm -r typecheck"`, `"e2e": "pnpm --filter demo e2e"`. Package scripts: `build` = `vite build`, `test` = `vitest run`, `typecheck` = `tsc --noEmit`. Package `exports`: `"."` → `./dist/index.js` + `./dist/index.d.ts`, `"./mock"` → `./dist/mock.js` + `./dist/mock/index.d.ts` (adjust the d.ts paths to what the dts plugin emits). Vite `build.lib.entry = { index: "src/index.ts", mock: "src/mock/index.ts" }`, `formats: ["es"]`, `rollupOptions.external: ["react", "react-dom", "react/jsx-runtime"]`. Vitest `environment: "jsdom"`. Add `.github/workflows/ci.yml` running `pnpm install --frozen-lockfile`, `lint`, `typecheck`, `test`, `build` on push and PR (e2e is added in Task 7). `src/mock/index.ts` starts as `export {}` so the build entry exists.

- [ ] **Step 2: Write the failing tests** in `test/parseSse.test.ts`. Helper: `streamOf(...chunks: (string | Uint8Array)[])` builds a `ReadableStream<Uint8Array>`.

```ts
it("parses event and JSON data", async () => {
  expect(await collect(parseSse(streamOf('event: token\ndata: {"text":"Hi"}\n\n'))))
    .toEqual([{ event: "token", data: '{"text":"Hi"}' }]);
});
it("handles a frame split across chunks mid-line", async () => {
  expect(await collect(parseSse(streamOf("event: tok", 'en\ndata: {"te', 'xt":"a"}\n', "\n"))))
    .toEqual([{ event: "token", data: '{"text":"a"}' }]);
});
it("keeps a multi-byte character split across chunks intact", async () => {
  const bytes = new TextEncoder().encode('event: token\ndata: {"text":"Grüße"}\n\n');
  const cut = bytes.indexOf(0xc3) + 1; // inside "ü"
  const [frame] = await collect(parseSse(streamOf(bytes.slice(0, cut), bytes.slice(cut))));
  expect(JSON.parse(frame.data).text).toBe("Grüße");
});
it("accepts CRLF line endings", ...);              // "event: done\r\ndata: {}\r\n\r\n" → [{event:"done",data:"{}"}]
it("joins multi-line data with \\n", ...);         // "data: a\ndata: b\n\n" → [{event:"message",data:"a\nb"}]
it("ignores comment lines and blank keep-alives", ...); // ": ping\n\n" + a token frame → only the token frame
it("strips exactly one space after the colon", ...);    // "data:  x\n\n" → data " x"
it("drops an unterminated final frame", ...);           // 'event: done\ndata: {}' (no blank line) → []
it("stops reading when the signal aborts", ...);        // abort after first frame → generator ends, reader cancelled
```

- [ ] **Step 3: Run tests to verify they fail.** Run: `pnpm --filter @stefanromeis/rag-chat test`. Expected: FAIL, `parseSse` not found.

- [ ] **Step 4: Implement `parseSse`** using `stream.getReader()` and one `TextDecoder` with `{ stream: true }`. Keep a string buffer, split on `\r\n|\r|\n`, and keep the last partial line. A blank line dispatches the frame if it has data. Always `reader.releaseLock()`/`cancel()` in `finally`.

- [ ] **Step 5: Keep `"use client"` in the build.** Vite/Rollup strips module directives, so add it back to the `index` chunk only: `rollupOptions.output.banner: (chunk) => chunk.name === "index" ? '"use client";' : ""`. Add `packages/rag-chat/scripts/check-dist.mjs` (run as `"postbuild"`) that fails unless `dist/index.js` starts with `"use client";` and `dist/mock.js` does not contain `"use client"` or `from "react"`.

- [ ] **Step 6: Run tests and the build.** Run: `pnpm test && pnpm lint && pnpm typecheck && pnpm build`. Expected: all pass, `packages/rag-chat/dist/index.js` and `dist/index.d.ts` exist, and `check-dist` reports OK.

- [ ] **Step 7: Commit.** `git add -A && git commit -m "chore: scaffold workspace; feat: SSE parser"`

---

### Task 2: Event decoding and fetch transport

**Files:**
- Create: `src/stream/decodeEvent.ts`, `src/stream/normalizeHighlights.ts`, `src/transport/fetchTransport.ts`
- Modify: `src/index.ts` (export `createFetchTransport`, `normalizeHighlights`, all types)
- Test: `test/decodeEvent.test.ts`, `test/normalizeHighlights.test.ts`, `test/fetchTransport.test.ts`

**Interfaces:**
- Consumes: `parseSse`, `SseFrame`, types from Task 1.
- Produces:
  - `normalizeHighlights(passage: string, ranges: unknown): Range[]` drops anything that isn't a `[int, int]` pair with `0 <= start < end <= passage.length`, sorts by start, merges overlapping/touching ranges.
  - `decodeEvent(frame: SseFrame): RagEvent | null` returns `null` for unknown event names (forward compatible) and throws `ProtocolError` (exported class, `extends Error`) for invalid JSON or a payload of the wrong shape. For `sources` it merges `highlight` and `highlights` through `normalizeHighlights` (omitting the key when empty), keeps `documentId`/`score` only when they have the right type, and clamps `score` to 0–1. A backend `error` event gets `kind: "server"`; its `message` is documented as user-facing text.
  - `type FetchTransportOptions = { endpoint: string; headers?: Record<string, string>; fetch?: typeof fetch }`
  - `createFetchTransport(options: FetchTransportOptions): Transport`

- [ ] **Step 1: Write the failing tests.**

```ts
// decodeEvent
expect(decodeEvent({ event: "token", data: '{"text":"Hi [1]"}' })).toEqual({ type: "token", text: "Hi [1]" });
expect(decodeEvent({ event: "sources", data: '[{"id":"a","title":"T","passage":"Pass","highlight":[0,1]}]' }))
  .toEqual({ type: "sources", sources: [{ id: "a", title: "T", passage: "Pass", highlights: [[0, 1]] }] });
expect(decodeEvent({ event: "sources", data: '[{"id":"a","documentId":"d1","score":1.4,"title":"T","passage":"Pass","highlights":[[2,4],[0,1]]}]' }))
  .toEqual({ type: "sources", sources: [{ id: "a", documentId: "d1", score: 1, title: "T", passage: "Pass", highlights: [[0, 1], [2, 4]] }] });
expect(decodeEvent({ event: "no_answer", data: "{}" })).toEqual({ type: "no_answer" });
expect(decodeEvent({ event: "error", data: '{"message":"x","retryable":true,"code":"timeout"}' }))
  .toEqual({ type: "error", kind: "server", message: "x", retryable: true, code: "timeout" });

// normalizeHighlights
expect(normalizeHighlights("abcdef", [[4, 6], [0, 2], [1, 3]])).toEqual([[0, 3], [4, 6]]);
expect(normalizeHighlights("abc", [[2, 9], [-1, 1], [2, 2], "x", [1.5, 2]])).toEqual([]);
it("uses UTF-16 offsets", ...); // passage "Stop 🛑 then wipe": range for "wipe" computed with indexOf → kept; slice equals "wipe"
expect(decodeEvent({ event: "ping", data: "{}" })).toBeNull();
expect(() => decodeEvent({ event: "token", data: "{oops" })).toThrow(ProtocolError);
expect(() => decodeEvent({ event: "token", data: '{"text":5}' })).toThrow(ProtocolError);

// fetchTransport (inject a fake fetch returning new Response(sseString, { headers: { "Content-Type": "text/event-stream" } }))
it("POSTs the request as JSON with SSE accept header", ...); // assert url, method "POST", body JSON equals {question, history}, headers merged with options.headers
it("yields decoded events in order", ...);                   // sources, token, done
it("turns a 502 HTML page into one retryable error event", ...); // new Response("<html>Bad gateway</html>", {status: 502}) → [{type:"error", kind:"http", message:"Request failed (502)", retryable:true, code:"502"}]
it("turns a 400 into a non-retryable error event", ...);     // kind "http", retryable:false; 429 → retryable:true
it("turns a network failure into a retryable error event", ...); // fetch rejects TypeError → [{type:"error", kind:"network", message:"Network error", retryable:true}]
it("turns a malformed frame into a non-retryable error event and stops", ...); // {type:"error", kind:"protocol", message:"Invalid response from server", retryable:false}
it("rethrows AbortError when the signal aborts", ...);       // the consumer handles abort, not the transport
```

- [ ] **Step 2: Run to verify they fail.** `pnpm --filter @stefanromeis/rag-chat test`. Expected: FAIL, modules missing.

- [ ] **Step 3: Implement `decodeEvent` and `createFetchTransport`.** Validate shapes by hand (no schema library: zero runtime deps). The transport is an `async function*`. It calls `(options.fetch ?? globalThis.fetch)` with `signal`. If `!res.ok || !res.body`, it yields one error event and returns. Otherwise it decodes each frame from `parseSse(res.body, signal)`, skips `null`s, and maps `ProtocolError` to the error event above.

- [ ] **Step 4: Run tests.** `pnpm test`. Expected: PASS.

- [ ] **Step 5: Commit.** `git commit -m "feat: event decoding and fetch transport"`

---

### Task 3: Chat state reducer

**Files:**
- Create: `src/chat/chatReducer.ts`
- Modify: `src/types.ts` (message and state types)
- Test: `test/chatReducer.test.ts`

**Interfaces:**
- Consumes: `RagEvent`, `Source`, `HistoryItem`.
- Produces (in `types.ts`):
  ```ts
  export type UserMessage = { id: string; role: "user"; content: string };
  export type AssistantStatus = "streaming" | "done" | "no_answer" | "error" | "stopped";
  export type AssistantMessage = {
    id: string; role: "assistant"; content: string; sources: Source[]; status: AssistantStatus;
    noAnswerReason?: string;
    error?: { kind: ErrorKind; message: string; retryable: boolean; code?: string };
  };
  export type ChatMessage = UserMessage | AssistantMessage;
  export type ChatStatus = "idle" | "streaming";
  export type ChatState = { messages: ChatMessage[]; status: ChatStatus };
  export type ChatAction =
    | { type: "ask"; userId: string; assistantId: string; question: string }
    | { type: "event"; assistantId: string; event: RagEvent }
    | { type: "stop"; assistantId: string }
    | { type: "end"; assistantId: string }   // stream finished; cut-off check happens here
    | { type: "retry" };                     // removes the last user+assistant pair (used by retry and editLast)
  ```
  - `chatReducer(state: ChatState, action: ChatAction): ChatState`, `initialChatState: ChatState`
  - In `src/chat/selectors.ts`: `type Phase = "searching" | "writing" | AssistantStatus` minus `"streaming"`; `getPhase(message: AssistantMessage): Phase` returns `"searching"` while streaming with no sources and no content, `"writing"` while streaming otherwise, else the status.
  - `buildHistory(messages: ChatMessage[], max: number): HistoryItem[]` includes user messages and assistant messages with status `done` or `stopped` and non-empty content, keeps the last `max` items, and drops a leading assistant item so the history starts with a user turn **(builder's call on history trimming; default max 10)**.

- [ ] **Step 1: Write the failing tests.**

```ts
const asked = chatReducer(initialChatState, { type: "ask", userId: "u1", assistantId: "a1", question: "Q?" });
expect(asked.status).toBe("streaming");
expect(asked.messages).toEqual([
  { id: "u1", role: "user", content: "Q?" },
  { id: "a1", role: "assistant", content: "", sources: [], status: "streaming" },
]);
it("stores sources and appends tokens", ...);  // sources then tokens "Hel","lo [1]" → content "Hello [1]", sources set
it("done → status done, chat idle", ...);
it("no_answer → status no_answer with reason, keeps the checked sources, chat idle", ...);
it("error → status error with kind/message/retryable/code, keeps partial content", ...);
it("stop → status stopped, keeps partial content, chat idle", ...);
it("end without a terminal event → error { kind: 'cut_off', message: 'The answer was cut off.', retryable: true }", ...);
it("getPhase: searching → writing → done", ...); // streaming+empty → "searching"; after sources → "writing"; after done → "done"
it("end after a terminal event changes nothing", ...);
it("ignores events for an assistant message that is no longer streaming", ...); // token after done/stop is dropped
it("retry removes the last user+assistant pair", ...);
it("buildHistory keeps done/stopped answers, drops errors and no_answers, caps at max, starts with user", ...);
```

- [ ] **Step 2: Run to verify they fail.** Expected: FAIL, module missing.

- [ ] **Step 3: Implement `chatReducer`, `buildHistory` and `getPhase`** as pure functions with no React imports.

- [ ] **Step 4: Run tests.** Expected: PASS.

- [ ] **Step 5: Commit.** `git commit -m "feat: chat state reducer"`

---

### Task 4: `useRagChat` hook

**Files:**
- Create: `src/chat/useRagChat.ts`, `src/chat/createId.ts`
- Modify: `src/index.ts` (export `useRagChat`, `UseRagChatOptions`, `UseRagChatResult`)
- Test: `test/useRagChat.test.tsx`, `test/useRagChat.ssr.test.tsx`

**Interfaces:**
- Consumes: `chatReducer`, `buildHistory`, `createFetchTransport`, `Transport`.
- Produces:
  ```ts
  export type UseRagChatOptions = {
    endpoint?: string; headers?: Record<string, string>; fetch?: typeof fetch;
    transport?: Transport;          // wins over endpoint/headers/fetch
    maxHistory?: number;            // default 10
  };  // exactly one of endpoint or transport is required; throw a clear Error at first ask otherwise
  export type ActiveSource = {
    messageId: string; index: number; source: Source;
    occurrence?: number;            // which [n] occurrence (0-based, per source) was clicked; drives "cited twice" + strong highlight
  };
  export type UseRagChatResult = {
    messages: ChatMessage[]; status: ChatStatus;
    ask(question: string): void;    // ignored if streaming or question.trim() === ""
    stop(): void; retry(): void;    // retry: only when idle and the last message is an assistant message; re-asks its question
    editLast(): string | null;      // only when idle: removes the last user+assistant pair and returns the question (to refill the composer); else null
    activeSource: ActiveSource | null; // derived each render: null as soon as its message is gone (retry, editLast, removal)
    openSource(messageId: string, index: number, occurrence?: number): void; // index is 0-based into that message's sources; no-op if out of range
    closeSource(): void;
  };
  export function useRagChat(options: UseRagChatOptions): UseRagChatResult;
  ```

- [ ] **Step 1: Write the failing tests** with `renderHook` and a fake `transport` built from a controllable async generator (a helper `controlledTransport()` that returns `{ transport, push(event), end(), calls }`).

```ts
it("streams an answer into messages", ...);       // ask("Q?"); push sources, tokens, done → last message content/sources/status "done"; status back to "idle"
it("sends trimmed history with the question", ...); // after one done answer, second ask → calls[1].request.history equals [{role:"user",content:"Q1"},{role:"assistant",content:"A1"}]
it("ignores ask while streaming", ...);           // ask twice before end → calls.length === 1
it("ignores empty questions", ...);
it("stop aborts the signal and marks the message stopped", ...); // calls[0].signal.aborted === true; status "stopped"; no error
it("stream end without done becomes a cut-off error", ...);
it("transport throwing a non-abort error becomes a retryable error", ...);
it("retry re-asks the last question without duplicating it", ...); // after error: retry() → messages has one user "Q?" and a new streaming assistant
it("aborts on unmount without state-update warnings", ...);       // spy console.error, unmount mid-stream, push a token → no calls, signal aborted
it("openSource / closeSource", ...);              // openSource(a1, 1, 1) → activeSource equals { messageId: a1, index: 1, occurrence: 1, source: sources[1] }; out of range → stays null
it("editLast returns the question and removes the pair", ...); // after no_answer: editLast() === "Q?"; messages === []; while streaming → null, nothing removed
it("activeSource closes when its message goes away", ...);     // open a source on the last answer, then retry() → activeSource === null; same for editLast()
it("uses fetch transport when given an endpoint", ...); // pass options.fetch fake → fetch called with endpoint
it("gives every message a unique id", ...);       // two asks → four distinct ids

// test/useRagChat.ssr.test.tsx — first line: // @vitest-environment node
it("renders on the server without touching browser globals", ...); // renderToString(<Probe />) where Probe calls useRagChat({ endpoint: "/x" }) → no throw, fetch never called
```

- [ ] **Step 2: Run to verify they fail.** Expected: FAIL, `useRagChat` missing.

- [ ] **Step 3: Implement `useRagChat`.** Use `useReducer(chatReducer)`, keep one `AbortController` in a ref, read the latest options through a ref so callers can pass inline objects, use `createId(prefix: "u" | "a"): string` from `src/chat/createId.ts` for ids (module counter, e.g. `"rc-a-7"`; ids only need to be unique within the page, and `crypto.randomUUID()` is unavailable on plain-`http` non-localhost origins), abort in the effect cleanup on unmount, and dispatch nothing after the controller is aborted. Catch errors whose `name === "AbortError"` silently. Other errors dispatch `{ type: "event", event: { type: "error", kind: "network", message: "Something went wrong", retryable: true } }`. Keep the opened source as `{ messageId, index, occurrence }` in state and derive `activeSource` from `messages` on render, so a removed message closes it without an effect.

- [ ] **Step 4: Run tests.** Expected: PASS. Also `pnpm lint` passes (react-hooks rules).

- [ ] **Step 5: Commit.** `git commit -m "feat: useRagChat hook"`

---

### Task 5: Citation and text helpers

**Files:**
- Create: `src/text/parseCitations.ts`, `src/text/excerpt.ts`, `src/text/formatForCopy.ts`
- Modify: `src/index.ts` (export all three and their types)
- Test: `test/parseCitations.test.ts`, `test/excerpt.test.ts`, `test/formatForCopy.test.ts`

**Interfaces:**
- Consumes: `Source`, `Range`, `AssistantMessage`.
- Produces:
  ```ts
  export type CitationPart =
    | { type: "text"; text: string }
    | { type: "cite"; n: number; sourceIndex: number; occurrence: number }; // sourceIndex = n - 1; occurrence 0-based per source
  export function parseCitations(content: string, sourceCount: number, options?: { streaming?: boolean }): CitationPart[];
  export function citedSources(parts: CitationPart[]): Array<{ sourceIndex: number; count: number }>; // in first-cited order
  export function excerpt(source: Source, range?: Range, maxChars?: number): string;          // default 160
  export function formatForCopy(message: AssistantMessage, options?: { citations?: "markers" | "strip" }): string; // default "markers"
  ```
- Rules (decided here): `[n]` and comma lists `[n, m]` / `[n,m]` are citations; each number becomes its own `cite` part in order. Adjacent markers `[1][3]` are two parts. A marker with any number outside `1..sourceCount` stays plain text as written. With `streaming: true`, a trailing unfinished marker (`[`, `[1`, `[1,`, `[1, 2`) at the very end is dropped from the output until it closes. Adjacent text parts are merged.

- [ ] **Step 1: Write the failing tests.**

```ts
expect(parseCitations("Wipe it [1].", 3)).toEqual([
  { type: "text", text: "Wipe it " }, { type: "cite", n: 1, sourceIndex: 0, occurrence: 0 }, { type: "text", text: "." }]);
expect(parseCitations("A [1][3] B [1]", 3).filter(p => p.type === "cite"))
  .toEqual([{ type: "cite", n: 1, sourceIndex: 0, occurrence: 0 }, { type: "cite", n: 3, sourceIndex: 2, occurrence: 0 },
            { type: "cite", n: 1, sourceIndex: 0, occurrence: 1 }]);
expect(parseCitations("A [1, 3]", 3).filter(p => p.type === "cite").map(p => p.n)).toEqual([1, 3]);
expect(parseCitations("see [7] and [a]", 3)).toEqual([{ type: "text", text: "see [7] and [a]" }]);
expect(parseCitations("Wipe it [1", 3, { streaming: true })).toEqual([{ type: "text", text: "Wipe it " }]);
expect(parseCitations("Wipe it [1", 3)).toEqual([{ type: "text", text: "Wipe it [1" }]); // not streaming: shown as is
expect(citedSources(parseCitations("[2] x [1] y [2]", 3))).toEqual([{ sourceIndex: 1, count: 2 }, { sourceIndex: 0, count: 1 }]);

expect(excerpt({ id: "a", title: "T", passage: "Turn off the press. Then wipe the roller." }, [20, 41])).toBe("Then wipe the roller.");
it("excerpt without a range uses the passage start, cut at a word boundary with …", ...); // 200-char passage, maxChars 40 → length ≤ 41, ends with "…"

const msg = { id: "a1", role: "assistant", status: "done", content: "Use a soft brush [1]. Never steel [1][2].",
  sources: [{ id: "s1", title: "Maintenance Guide FX-8", page: 41, passage: "…" },
            { id: "s2", title: "Safety Manual", url: "https://example.com/s", passage: "…" },
            { id: "s3", title: "Unused", passage: "…" }] } as AssistantMessage;
expect(formatForCopy(msg)).toBe(
  "Use a soft brush [1]. Never steel [1][2].\n\nSources:\n[1] Maintenance Guide FX-8, p. 41\n[2] Safety Manual, https://example.com/s");
expect(formatForCopy(msg, { citations: "strip" })).toBe("Use a soft brush. Never steel.");
```

- [ ] **Step 2: Run to verify they fail.** Expected: FAIL, modules missing.

- [ ] **Step 3: Implement the three helpers** as pure functions (one regex scan for markers; `formatForCopy` lists only cited sources, numbered by their original `n`, and in "strip" mode removes markers together with the whitespace before them).

- [ ] **Step 4: Run tests.** Expected: PASS.

- [ ] **Step 5: Commit.** `git commit -m "feat: citation parser, excerpt and copy helpers"`

---

### Task 6: Mock backend (`@stefanromeis/rag-chat/mock`)

**Files:**
- Create: `src/mock/scenarios.ts`, `src/mock/createMockFetch.ts`
- Modify: `src/mock/index.ts`
- Test: `test/createMockFetch.test.ts`

**Interfaces:**
- Consumes: `Source`, `RagEvent`, `createFetchTransport` and `parseCitations`/`citedSources` (in tests only).
- Produces:
  ```ts
  export type ScenarioName = "answer" | "no_answer" | "error_retryable" | "error_fatal" | "http_500" | "cut_off" | "slow";
  export const scenarioNames: readonly ScenarioName[];
  export type MockFetchOptions = {
    scenario: ScenarioName | ((question: string) => ScenarioName);
    tokenDelayMs?: number;     // default 30; "slow" uses 2000 ms before the first byte and 150 ms per token
  };
  export function createMockFetch(options: MockFetchOptions): typeof fetch;
  ```
  - Fixtures follow the mockups (fictional FX-8 flexo press manuals, e.g. anilox roller cleaning, Maintenance Guide p. 41). Every source has `documentId` and `score`.
  - `"answer"`: 3 sources from 2 documents, then a 2–3 sentence answer split into word tokens citing `[1]` **twice** and `[3]` once, then `done`. Source 1 has **two** `highlights` ranges; its passage contains a non-BMP character (e.g. "🛑") **before** a highlighted range, so UTF-16 offsets are exercised.
  - `"no_answer"`: 3 sources with low scores (≤ 0.35), then `no_answer` with reason `"None of the retrieved passages mention this."`
  - `"error_retryable"`: sources, a few tokens, then `error` with `{ message: "The model timed out.", retryable: true, code: "timeout" }`.
  - `"error_fatal"`: `error` with user-facing text `{ message: "This question is outside what these manuals cover. Try asking about a specific part or procedure.", retryable: false }`.
  - `"http_500"`: `Response` with status 500 and a plain-text body.
  - `"cut_off"`: sources, some tokens, then the stream closes with no terminal event.
- The `Response` body is a `ReadableStream` that enqueues encoded SSE frames with `setTimeout` delays and honors `init.signal` (on abort: clear timers and error the stream with a `DOMException("Aborted", "AbortError")`).

- [ ] **Step 1: Write the failing tests** by running each scenario through `createFetchTransport({ endpoint: "/x", fetch: createMockFetch({ scenario, tokenDelayMs: 0 }) })` and collecting events.

```ts
it("answer: sources first, tokens cite [1] twice and [3] once, then done", ...); // check with citedSources(parseCitations(text, 3))
it("answer: source 1 has two highlights and each slice is the intended text despite the emoji", ...);
it("no_answer ends with no_answer and all sources score ≤ 0.35", ...);
it("error_retryable ends with a retryable error", ...);
it("error_fatal is a non-retryable error", ...);
it("http_500 yields error 'Request failed (500)' retryable", ...);
it("cut_off ends without a terminal event", ...);
it("every highlight range lies inside its passage", ...);
it("scenario function receives the question", ...);
it("abort stops the stream", ...);
```

- [ ] **Step 2: Run to verify they fail.** Expected: FAIL.

- [ ] **Step 3: Implement the scenarios and `createMockFetch`.**

- [ ] **Step 4: Run tests and build.** `pnpm test && pnpm build`. Expected: PASS, and `dist/mock.js` exists and doesn't bundle React.

- [ ] **Step 5: Commit.** `git commit -m "feat: mock backend for playground and tests"`

---

### Task 7: Demo playground and smoke test

**Files:**
- Create: `apps/demo/*` per File Structure, `apps/demo/e2e/playground.spec.ts`, `apps/demo/playwright.config.ts`
- Modify: `.github/workflows/ci.yml` (add Playwright: `pnpm --filter demo exec playwright install --with-deps chromium`, then `pnpm e2e`)

**Interfaces:**
- Consumes: `useRagChat` from `@stefanromeis/rag-chat` (`"workspace:*"`), `createMockFetch` and `scenarioNames` from `@stefanromeis/rag-chat/mock`. The demo resolves the package through its built `dist` (run `pnpm build` first; dev uses `vite`'s `resolve.alias` to `packages/rag-chat/src` so changes hot-reload).
- Produces: route `/playground`, plus `/` redirecting to `/playground`.

Playground (bare, unstyled except basic layout; real components come in week 2):
- a `<select aria-label="Scenario">` with `scenarioNames`; changing it re-creates the mock fetch;
- a form with `<input aria-label="Question">` and a "Ask" button; "Stop" (enabled while streaming), "Retry" (enabled when the last answer is error/no_answer/stopped) and "Edit" (calls `editLast()` and puts the question back in the input) buttons;
- a message list. Each assistant message shows its status as `data-status` and its phase (`getPhase`) as `data-phase`, its text with each citation rendered as a button `[n]` calling `openSource(messageId, sourceIndex, occurrence)` (via `parseCitations`, streaming-aware), its error (kind + message) or no-answer reason, the source list with scores, and a "Copy" button using `formatForCopy`;
- a panel showing `activeSource` title, page, occurrence and passage (every `highlights` range wrapped in `<mark>`), with a "Close" button.

- [ ] **Step 1: Write the failing Playwright test.**

```ts
test("answer scenario streams to done", async ({ page }) => {
  await page.goto("/playground");
  await page.getByLabel("Scenario").selectOption("answer");
  await page.getByLabel("Question").fill("How do I clean the anilox roller?");
  await page.getByRole("button", { name: "Ask" }).click();
  await expect(page.locator('[data-status="done"]')).toBeVisible();
  await expect(page.locator('[data-status="done"]')).toContainText("[1]");
});
test("error scenario can be retried", ...);   // error_retryable → data-status="error" visible → Retry → streaming again
test("source opens with highlighted passage", ...); // after done, click the second "[1]" button → panel shows two <mark> elements and occurrence 1
test("no answer can be edited", ...);              // no_answer → data-status="no_answer" → Edit → input contains the question, message list empty
```

Config: `webServer: { command: "pnpm dev --port 5199", port: 5199, reuseExistingServer: !process.env.CI }`, chromium only.

- [ ] **Step 2: Run to verify it fails.** `pnpm e2e`. Expected: FAIL (route missing).

- [ ] **Step 3: Implement the demo app and the playground route.**

- [ ] **Step 4: Run the full check.** `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm e2e`. Expected: all pass. Also open `/playground` by hand: each of the 7 scenarios reaches its end state, and Stop works during "slow".

- [ ] **Step 5: Commit.** `git commit -m "feat: demo playground with mock scenarios"`

---

## Not in this plan (later weeks)

Styled components in the glass direction (tokens in the visual notes), hover previews, chips for cited sources, the mobile bottom sheet and focus return, markdown rendering, theming and the reduced-transparency fallback, contrast measurement, announcing finished answers to screen readers, focus trap (week 2). Hono + Supabase API and deploy (week 3). Changesets, npm publish, README (week 4).
