# Week 2: Ready-Made Components in the Glass Design — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the ready-made layer of `@stefanromeis/rag-chat`: `<RagChat />` and the parts it is built from, styled in the chosen "Glass over halftone" direction, accessible, themable, and shown in the demo playground.

**Architecture:** A `RagChatProvider` puts one `useRagChat` result (plus UI state: composer text, theme) into context. Every part (`MessageList`, `Message`, `Citation`, `SourcePanel`, `Composer`, `NoAnswer`, `EmptyState`, `Suggestions`) reads that context, so `<RagChat />` is only the provider plus a default layout, and headless users can rearrange parts. Styling is one plain CSS file (`@stefanromeis/rag-chat/styles.css`) of `--rc-*` custom properties scoped to `.rc-root`. Pure logic (markdown blocks, error copy, source grouping) lives in a new `./core` entry with no `"use client"`, usable from Next.js server components.

**Tech Stack:** as week 1 (TypeScript 5, React 18/19 peer, Vite library mode, Vitest + Testing Library, Playwright). New dev-only: `@testing-library/user-event`, `@axe-core/playwright`, demo-only `@fontsource-variable/geist` and `@fontsource-variable/source-serif-4`. The package still has **zero runtime dependencies**.

**Spec:** `docs/superpowers/specs/2026-12-21-rag-chat-ui-design.md` (sections 3, 8, 9) and `docs/superpowers/specs/2026-12-21-chat-ui-visual-notes.md` (tokens, state decisions, section 2 [component] items). Week-1 plan for existing interfaces: `docs/superpowers/plans/2026-12-21-week1-core-and-playground.md`.

## Global Constraints

- Everything from week 1's Global Constraints still holds (ESM only, zero runtime deps, React peer `^18.2.0 || ^19.0.0`, no `crypto.randomUUID`, `.js` extensions on relative imports, `"use client"` on `dist/index.js`).
- No Tailwind, no UI kit, no CSS-in-JS. One CSS file, every token a `--rc-*` custom property with the exact names and values from the visual notes' token table. Class names prefixed `rc-`.
- The package ships **system font stacks** (`--rc-font-sans: system-ui, sans-serif`, `--rc-font-serif: Georgia, serif`); only the demo loads Geist and Source Serif 4.
- Nothing touches `window`, `document`, `matchMedia` or `navigator` during render (SSR-safe); browser APIs only in effects and event handlers.
- All user-facing English copy lives in `src/components/strings.ts` (one object), so translation can come later without touching components.
- Text on glass is only `--rc-ink` / `--rc-muted`. The passage card, user bubble, composer input and error alerts are solid surfaces (visual notes §1).
- `.rc-glass` falls back to `--rc-surface-solid` under `@supports not (backdrop-filter: blur(1px))` and `@media (prefers-reduced-transparency: reduce)`. Animations (caret blink, indeterminate bar, sheet slide) stop under `prefers-reduced-motion: reduce`.
- Hit targets: 44px on mobile (≤ 640px), 32px minimum on desktop.

## Review Focus

1. **Screen readers during streaming:** a token stream must not be read out word by word. Only the finished answer is announced, once, and stopped / not-found / error are announced too. Test in Task 3.
2. **Focus after closing the source panel** (Esc, Close button, swipe, or its message disappearing on retry): focus returns to the citation button that opened it, or to the composer input if that button is gone. Test in Task 6.
3. **Answers containing things that look like markup** (`<script>`, `**`, a lone `[`, a numbered list whose items carry citations, citation markers inside inline code): nothing is injected as HTML, citations still work inside list items, and code spans stay literal. Test in Task 2.
4. **Theme and transparency settings:** `theme="dark"` / `"light"` force the theme, `"system"` follows the OS, and reduced transparency gives solid surfaces that still pass contrast. Test (axe, both themes) in Task 8.
5. **Long or odd content:** a 2 000-character passage, a source with no page or url, 12 sources, a very long unbroken word: no layout overflow out of the sheet/panel, and the switcher stays usable. Test in Task 6 (unit: switcher renders 12, no crash) and Task 8 (e2e: no horizontal scroll at 375px).

---

## File Structure

```
packages/rag-chat/
  src/core.ts                         NEW entry: types + all pure logic (no React)
  src/index.ts                        re-exports core + hook + components
  src/text/parseMarkdown.ts           blocks + inline marks, citation-aware
  src/text/errorText.ts               friendly copy per ErrorKind
  src/text/sourceGroups.ts            passages/documents counts, cited chips data
  src/components/strings.ts           all English UI copy
  src/components/context.tsx          RagChatProvider, useRagChatContext
  src/components/RagChat.tsx          provider + default layout + theme
  src/components/MessageList.tsx      role="log" list + live announcer
  src/components/Announcer.tsx        visually hidden polite region
  src/components/Message.tsx          user bubble / assistant answer dispatcher
  src/components/AnswerContent.tsx    renders parseMarkdown blocks with Citation
  src/components/AnswerFooter.tsx     cited chips, Copy, Ask again, stopped line
  src/components/NoAnswer.tsx         not-found state
  src/components/ErrorNotice.tsx      error alert
  src/components/Citation.tsx         cite tag + hover/focus preview
  src/components/SourcePanel.tsx      <dialog>: desktop side panel / mobile sheet
  src/components/Composer.tsx         input + Ask/Stop
  src/components/EmptyState.tsx       heading, documents, Suggestions
  src/components/Suggestions.tsx      suggestion buttons that ask
  src/components/Icon.tsx             4 inline SVG icons (search, alert, copy, close)
  src/styles/rag-chat.css             tokens, glass, layout, states, themes
  test/setup.ts                       dialog shim for jsdom if needed, matchMedia stub
apps/demo/
  app/routes/playground.tsx           now <RagChat> + scenario picker over a halftone backdrop
  app/routes/headless.tsx             the week-1 bare page, kept as the headless example
  app/routes.ts                       + "headless"
  app/playground.css                  halftone backdrop, fonts
  e2e/headless.spec.ts                week-1 specs moved here (URL /headless)
  e2e/playground.spec.ts              new component specs + axe
```

---

### Task 1: Package entries: `./core`, `./styles.css`, export conditions, React 18 CI

**Files:**
- Create: `src/core.ts`, `src/styles/rag-chat.css` (tokens only for now: `:where(.rc-root)` light values, `.rc-root[data-theme="dark"]` dark values, `@media (prefers-color-scheme: dark) { .rc-root[data-theme="system"] {…} }`)
- Modify: `src/index.ts` (`export * from "./core.js"` plus the hook), `vite.config.ts`, `package.json`, `scripts/check-dist.mjs`, `src/transport/fetchTransport.ts`, `.github/workflows/ci.yml`
- Test: `test/fetchTransport.test.ts` (one new case), `test/useRagChat.cleanup.test.tsx` (skip guard)

**Interfaces:**
- Produces: package exports `"."`, `"./core"`, `"./mock"`, `"./styles.css"`, `"./package.json"`. Each JS entry has `types`, `import` **and** `default`. `"sideEffects": ["**/*.css"]`.
- `core` = everything in today's `index.ts` except `useRagChat` and its types.

- [ ] **Step 1: Write the failing transport test.**

```ts
it("cancels the body of a non-OK response", async () => {
  let cancelled = false;
  const body = new ReadableStream({ cancel() { cancelled = true; } });
  await run(fakeFetch(new Response(body, { status: 503 })).fn);
  expect(cancelled).toBe(true);
});
```

- [ ] **Step 2: Extend `check-dist.mjs`** so it fails unless: `dist/core.js` exists and does **not** contain `"use client"` or `from "react"`; `dist/index.js` starts with `"use client";`; `dist/rag-chat.css` exists and contains `--rc-glass-bg`; `package.json` `exports` has `default` on every JS entry and has `"./styles.css"` and `"./package.json"`.

- [ ] **Step 3: Run to verify both fail.** `pnpm --filter @stefanromeis/rag-chat test` → the cancel test FAILS; `pnpm --filter @stefanromeis/rag-chat build` → check-dist FAILS (no core.js).

- [ ] **Step 4: Implement.** Add `core: "src/core.ts"` as a lib entry. Import the CSS from nowhere in JS; copy it with a tiny Vite plugin (`generateBundle` → `emitFile({ type: "asset", fileName: "rag-chat.css", source })`) so it is not injected. Exports map: `"./styles.css": "./dist/rag-chat.css"`. In the transport, `await response.body?.cancel().catch(() => {})` before yielding the HTTP error. In `useRagChat.cleanup.test.tsx`, wrap the Activity test in `it.skipIf(!("Activity" in React))`.

- [ ] **Step 5: React 18 job.** Add a second CI job `react18`: after install, `pnpm --filter @stefanromeis/rag-chat add -D react@18 react-dom@18 @types/react@18 @types/react-dom@18` then `pnpm --filter @stefanromeis/rag-chat test`. (It edits the lockfile only inside the CI checkout.)

- [ ] **Step 6: Verify.** `pnpm test && pnpm lint && pnpm typecheck && pnpm build` → all pass, check-dist OK, attw shows 🟢 for `node16 (from ESM)` and `bundler` on all four entries (the CSS entry is ignored by attw).

- [ ] **Step 7: Commit.** `feat: core and styles entries, export conditions, React 18 CI`

---

### Task 2: Markdown blocks with citations

**Files:**
- Create: `src/text/parseMarkdown.ts`, `src/components/AnswerContent.tsx`
- Modify: `src/core.ts` (export `parseMarkdown`, types)
- Test: `test/parseMarkdown.test.ts`, `test/AnswerContent.test.tsx`

**Interfaces:**
- Consumes: `parseCitations`, `CitationPart` (week 1).
- Produces:
  ```ts
  export type Inline =
    | { type: "text"; text: string }
    | { type: "strong"; children: Inline[] }
    | { type: "em"; children: Inline[] }
    | { type: "code"; text: string }                       // literal, never parsed for citations
    | { type: "cite"; n: number; sourceIndex: number; occurrence: number };
  export type Block =
    | { type: "paragraph"; children: Inline[] }
    | { type: "list"; ordered: boolean; items: Inline[][] }
    | { type: "heading"; children: Inline[] };              // "#".."###" all render as one level (h3-styled <p role="heading" aria-level={3}>)
  export function parseMarkdown(content: string, sourceCount: number, options?: { streaming?: boolean }): Block[];
  export function AnswerContent(props: { message: AssistantMessage }): JSX.Element; // renders blocks; cites as <Citation>
  ```
- Supported syntax (decided here, nothing else): blank-line-separated paragraphs (single newlines become `<br>`), `- `/`* ` and `1. ` lists, `#`/`##`/`###` headings, `**strong**`, `*em*`/`_em_`, `` `code` ``. No links, images, tables, HTML. Unmatched markers stay literal. Occurrence numbering runs across the whole message (block order), matching `parseCitations` on the raw text. Streaming: a trailing unfinished citation is hidden (delegate to `parseCitations`), and a trailing unclosed `**`/`` ` `` renders literally until closed.
- `AnswerContent` renders React elements only (no `dangerouslySetInnerHTML`). Until Task 5 exists, a cite renders as a plain `<button type="button" aria-label={`Source ${n}`}>{n}</button>`; Task 5 swaps in `Citation` with the same accessible name.

- [ ] **Step 1: Write the failing tests.**

```ts
expect(parseMarkdown("Wipe it [1].", 3)).toEqual([{ type: "paragraph", children: [
  { type: "text", text: "Wipe it " }, { type: "cite", n: 1, sourceIndex: 0, occurrence: 0 }, { type: "text", text: "." }] }]);
expect(parseMarkdown("1. Stop the press [1]\n2. Use a brush [1]", 3)).toEqual([{ type: "list", ordered: true, items: [
  [{ type: "text", text: "Stop the press " }, { type: "cite", n: 1, sourceIndex: 0, occurrence: 0 }],
  [{ type: "text", text: "Use a brush " }, { type: "cite", n: 1, sourceIndex: 0, occurrence: 1 }]] }]);
expect(parseMarkdown("Use `[1]` literally", 3)).toEqual([{ type: "paragraph", children: [
  { type: "text", text: "Use " }, { type: "code", text: "[1]" }, { type: "text", text: " literally" }] }]);
expect(parseMarkdown("**Never** use steel [1]", 3)[0]).toMatchObject({ children: [{ type: "strong", children: [{ type: "text", text: "Never" }] }, { type: "text", text: " use steel " }, { type: "cite", n: 1 }] });
expect(parseMarkdown("a ** b", 3)).toEqual([{ type: "paragraph", children: [{ type: "text", text: "a ** b" }] }]);
expect(parseMarkdown("Para one.\n\nPara two.", 3)).toHaveLength(2);
expect(parseMarkdown("Writing **bo", 3, { streaming: true })).toEqual([{ type: "paragraph", children: [{ type: "text", text: "Writing **bo" }] }]);
expect(parseMarkdown("", 3)).toEqual([]);

// AnswerContent
it("never injects HTML", ...);           // content "<img src=x onerror=alert(1)> [1]" → container.querySelector("img") === null, text visible
it("renders citations as buttons named by source number", ...); // "a [1] b [1]" → getAllByRole("button", { name: "Source 1" }) has length 2
it("renders an ordered list", ...);      // getByRole("list") with 2 listitems
```

- [ ] **Step 2: Run to verify they fail.** `pnpm --filter @stefanromeis/rag-chat test` → FAIL, modules missing.

- [ ] **Step 3: Implement** `parseMarkdown` (split blocks by blank lines, classify each block by its first line; inline pass: code spans first, then `parseCitations` on the non-code text with a shared occurrence counter, then strong/em on text runs) and `AnswerContent`.

- [ ] **Step 4: Run tests.** Expected: PASS.

- [ ] **Step 5: Commit.** `feat: citation-aware markdown rendering`

---

### Task 3: Provider, layout, composer, message list, announcements, glass CSS

**Files:**
- Create: `src/components/{strings.ts,context.tsx,RagChat.tsx,MessageList.tsx,Announcer.tsx,Message.tsx,Composer.tsx,Icon.tsx}`, `test/setup.ts`
- Modify: `src/index.ts`, `src/styles/rag-chat.css` (glass, layout, user bubble, composer, caret, status line), `vite.config.ts` (`test.setupFiles: ["test/setup.ts"]`)
- Test: `test/RagChat.test.tsx`

**Interfaces:**
- Consumes: `useRagChat`, `UseRagChatOptions`, `getPhase`, `AnswerContent`.
- Produces:
  ```ts
  export type Theme = "light" | "dark" | "system";
  export type RagChatContextValue = UseRagChatResult & {
    draft: string; setDraft(value: string): void;
    inputRef: React.RefObject<HTMLTextAreaElement | null>;
    /** The element that opened the source panel; focus returns here when it closes (set by Citation and chips). */
    returnFocusRef: React.MutableRefObject<HTMLElement | null>;
  };
  export function RagChatProvider(props: { chat: UseRagChatResult; children: ReactNode }): JSX.Element;
  export function useRagChatContext(): RagChatContextValue; // throws "must be used inside <RagChat> or <RagChatProvider>"
  export type RagChatProps = UseRagChatOptions & {
    placeholder?: string; theme?: Theme;            // default "system"
    emptyState?: ReactNode;                         // replaces the default EmptyState (Task 7)
    documents?: Array<{ title: string; pages?: number }>; suggestions?: string[];
    /** "reduce" forces solid surfaces; "auto" (default) follows prefers-reduced-transparency. */
    transparency?: "auto" | "reduce";
    className?: string;
  };
  export function RagChat(props: RagChatProps): JSX.Element; // <div class="rc-root" data-theme={theme} data-transparency={transparency}> provider + MessageList + Composer + SourcePanel
  export function MessageList(): JSX.Element;
  export function Message(props: { message: ChatMessage; isLast: boolean }): JSX.Element;
  export function Composer(props: { placeholder?: string }): JSX.Element;
  ```
- `Composer`: a `<form>` with an auto-growing `<textarea aria-label={strings.question}>` (Enter submits, Shift+Enter newline), the submit button labelled **Ask** while idle and a **Stop** button while streaming (the input stays typeable, visual notes state 2). Submitting calls `ask(draft)` and clears the draft.
- `MessageList`: `<div role="log" aria-live="off" aria-label={strings.conversation}>`; auto-scrolls to the bottom on new content unless the user has scrolled up more than 80px.
- `Announcer`: one visually hidden `<div role="status" aria-live="polite">`. When the last assistant message leaves `streaming` it announces exactly once: done → `strings.announceDone + content` (citations as "[1]"), no_answer → `strings.notFoundHeading`, stopped → `strings.stoppedLine`; errors are not announced here (the alert does that).
- Streaming status line (visual notes state 2): phase `searching` → `strings.searching`; `writing` → `strings.writingFrom(passages, documents)` using `sourceGroups` (Task 4 creates it; in this task count `sources.length` and distinct `documentId ?? title`). A caret `<span class="rc-caret" aria-hidden>` follows streaming text.

- [ ] **Step 1: Write `test/setup.ts`.** If `HTMLDialogElement.prototype.showModal` is missing, add `showModal`/`close` that set/remove `open` and dispatch `close`; stub `window.matchMedia` to return `matches: false`.

- [ ] **Step 2: Write the failing tests** (render `<RagChat transport={ctl.transport} />` with week-1's `controlledTransport`, `userEvent`).

```ts
it("asks on Enter and clears the input", ...);                // type "Q?{Enter}" → calls[0].request.question === "Q?", textbox value ""
it("Shift+Enter inserts a newline", ...);
it("shows Stop while streaming and stops", ...);              // Stop click → signal aborted, button "Ask" back
it("does not announce tokens, announces the finished answer once", ...); // push tokens → status region empty; done → contains "Wipe it"; rerender → still one announcement
it("announces not found and stopped", ...);
it("shows searching then writing status", ...);               // before sources: "Searching your documents…"; after sources: "Writing from 3 passages in 2 documents"
it("sets data-theme and data-transparency", ...);             // theme="dark" → data-theme="dark"; default "system"; transparency default "auto"
it("useRagChatContext outside a provider throws", ...);
it("renders on the server", ...);                             // separate file, @vitest-environment node: renderToString(<RagChat endpoint="/x" />) contains "rc-root"
```

- [ ] **Step 3: Run to verify they fail.** Expected: FAIL, modules missing.

- [ ] **Step 4: Implement** the components, `strings.ts` (all copy from visual notes §1 state table) and the CSS: tokens → `.rc-glass` (`background: var(--rc-glass-bg); backdrop-filter: blur(var(--rc-glass-blur)) saturate(170%); border: 1px solid var(--rc-glass-border); box-shadow: var(--rc-glass-shadow); border-radius: 20px`) with both fallbacks (`@media (prefers-reduced-transparency: reduce)` and `.rc-root[data-transparency="reduce"]` share one rule), layout grid (chat sheet + 440px panel column on ≥ 900px), user bubble (radius 14 14 4 14), composer, type and spacing scale from the visual notes.

- [ ] **Step 5: Run tests.** Expected: PASS. `pnpm lint && pnpm typecheck` pass.

- [ ] **Step 6: Commit.** `feat: RagChat provider, layout, composer and announcements`

---

### Task 4: Answer states: footer, not found, error, stopped

**Files:**
- Create: `src/text/errorText.ts`, `src/text/sourceGroups.ts`, `src/components/{AnswerFooter.tsx,NoAnswer.tsx,ErrorNotice.tsx}`
- Modify: `src/components/Message.tsx`, `src/core.ts`, `src/index.ts` (export `NoAnswer`, `ErrorNotice`), CSS
- Test: `test/errorText.test.ts`, `test/sourceGroups.test.ts`, `test/answerStates.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  export function errorText(error: NonNullable<AssistantMessage["error"]>): { title: string; body: string };
  // network → "Couldn't reach the server" / "Check your connection and try again."
  // http    → "The server had a problem" / `It answered with an error (${code}).`
  // server  → "Something went wrong" / error.message (backend text is user-facing by contract)
  // cut_off → "The answer was cut off" / "The connection closed before the answer finished."
  // protocol→ "Unexpected response" / "The server sent something this chat can't read."
  export function countPassagesAndDocuments(sources: Source[]): { passages: number; documents: number }; // documents by documentId ?? title
  export function citedChips(message: AssistantMessage): Array<{ sourceIndex: number; n: number; title: string; page?: number; count: number }>; // first-cited order
  export const LOW_MATCH = 0.5; // score below → "low match"
  ```
- Last assistant message only gets actions (older answers show chips but no buttons):
  - **done:** cited chips (click → `openSource(id, sourceIndex)`), **Copy** (`navigator.clipboard.writeText(formatForCopy(m))`, then `role="status"` "Copied with source list" for 2s; on failure "Couldn't copy"), **Ask again** (`retry()`).
  - **stopped:** text full strength + quiet line `strings.stoppedLine`, chips for sources cited so far, Copy, Ask again.
  - **no_answer** (`NoAnswer`): no answer text, dashed outline (`--rc-dash`), search icon, heading `strings.notFoundHeading` ("Not found in your documents"), `noAnswerReason` as a secondary line if present, the checked passages (title, page, `low match` badge when `score < LOW_MATCH`) as buttons opening the source, hidden when there are none; main action **Edit question** → `const q = editLast(); if (q) { setDraft(q); inputRef.current?.focus(); }`.
  - **error** (`ErrorNotice`, solid alert `role="alert"`): title/body from `errorText`; retryable → partial text kept at 60% opacity + **Try again** (`retry()`); not retryable → **Edit question**.

- [ ] **Step 1: Write the failing tests.**

```ts
expect(errorText({ kind: "http", message: "Request failed (502)", retryable: true, code: "502" }))
  .toEqual({ title: "The server had a problem", body: "It answered with an error (502)." });
expect(errorText({ kind: "server", message: "The model timed out.", retryable: true }).body).toBe("The model timed out.");
expect(countPassagesAndDocuments(answerSources)).toEqual({ passages: 3, documents: 2 }); // fixtures from ../src/mock/scenarios
expect(citedChips({ ...msg, content: "a [3] b [1] c [3]" }).map(c => [c.n, c.count])).toEqual([[3, 2], [1, 1]]);

it("done answer: chips list only cited sources; Copy writes formatForCopy", ...);
it("Ask again re-asks", ...);
it("not found shows checked passages with low-match badges and Edit question refills and focuses the input", ...);
it("retryable error dims partial text and offers Try again", ...);
it("non-retryable error offers Edit question, not Try again", ...);
it("stopped shows the stopped line and keeps the text", ...);
it("only the last answer has action buttons", ...);
```

- [ ] **Step 2: Run to verify they fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run tests.** Expected: PASS.
- [ ] **Step 5: Commit.** `feat: answer, not-found, error and stopped states`

---

### Task 5: Citation tag with hover and focus preview

**Files:**
- Create: `src/components/Citation.tsx`
- Modify: `src/components/AnswerContent.tsx` (use `Citation`), CSS
- Test: `test/Citation.test.tsx`

**Interfaces:**
- Consumes: `excerpt`, context `openSource`, `activeSource`.
- Produces: `export function Citation(props: { messageId: string; n: number; sourceIndex: number; occurrence: number; source: Source }): JSX.Element;`
- Renders `<button type="button" class="rc-cite" aria-describedby={previewId} data-cite-key={`${messageId}:${sourceIndex}:${occurrence}`}>{n}</button>` with visible text `n` in a 12px tag (`--rc-cite-*`), accessible name `"Source n"` via `aria-label`. Active (its source open and same occurrence) → `aria-pressed="true"` and accent style.
- Preview card (glass, radius 12): title, page, first highlight excerpt (`excerpt(source, source.highlights?.[0])`) else passage start; shown after 150 ms hover or immediately on keyboard focus (`:focus-visible` logic via `onFocus` + `matches(":focus-visible")` guarded); hidden on mouse leave, blur, Esc. Uses `role="tooltip"` and `id={previewId}` (`useId`). Never focusable itself.
- Click → sets `returnFocusRef.current` to the button (context, Task 3), then `openSource(messageId, sourceIndex, occurrence)`. Chips and passage buttons from Task 4 do the same.

- [ ] **Step 1: Write the failing tests.**

```ts
it("has an accessible name and describes itself with the preview", ...);   // getByRole("button", { name: "Source 1" }); aria-describedby points to a tooltip containing the excerpt
it("shows the preview on keyboard focus and hides it on Escape", ...);
it("shows the preview after hovering 150ms", ...);                        // vi.useFakeTimers
it("click opens the source with its occurrence", ...);                    // second "[1]" → activeSource.occurrence === 1
it("marks the open citation as pressed", ...);
```

- [ ] **Step 2–4: Fail, implement, pass.**
- [ ] **Step 5: Commit.** `feat: citation tags with previews`

---

### Task 6: Source panel (desktop side panel, mobile bottom sheet)

**Files:**
- Create: `src/components/SourcePanel.tsx`
- Modify: `src/components/RagChat.tsx`, CSS
- Test: `test/SourcePanel.test.tsx`

**Interfaces:**
- Consumes: context `activeSource`, `closeSource`, `openSource`, `messages`, `returnFocusRef`, `inputRef`.
- Produces: `export function SourcePanel(): JSX.Element | null;`
- A native `<dialog class="rc-panel rc-glass" aria-labelledby={headingId}>` opened with `showModal()` when `activeSource` becomes non-null, closed with `close()` when it becomes null. One element, two layouts by CSS: ≥ 900px a 440px side panel aligned with the chat sheet (no scrim: `::backdrop` transparent); < 900px a bottom sheet (max-height 75dvh, top radius 24, `::backdrop` `--rc-scrim`, drag handle). Native modal gives the focus trap, `inert` page and Esc (`cancel` event → `closeSource()`).
- Contents, top to bottom: heading (`tabindex="-1"`, focused on open) = source title; meta line `p. 41 · Maintenance Guide` style (page omitted when missing); "Cited twice in this answer" line when the source is cited more than once (`citedChips`); the **paper card** (`--rc-paper`, serif 17/1.7) with every `highlights` range in `<mark class="rc-mark">` (all ranges same strength in v1, as decided in week 1); footer: source switcher (one button per source of that message, `aria-current="true"` on the open one, numbered 1..n, wraps), "Open page 41" link (`target="_blank" rel="noreferrer"`) only when `url` exists, Close button.
- Close paths (Esc, Close button, backdrop click on mobile, swipe down > 80px on the handle with pointer events, or the message disappearing) all end in `closeSource()`; on dialog `close` focus `returnFocusRef.current` if it is still connected, else `inputRef.current`.
- The page thumbnail from the mockups is **not** built: the contract has no position-on-page data. Recorded as a known gap.

- [ ] **Step 1: Write the failing tests.**

```ts
it("opens as a modal dialog labelled by the source title and focuses the heading", ...);
it("highlights every range", ...);                         // fixture source 1 → 2 <mark>, texts equal the fixture quotes
it("says when a source is cited twice", ...);
it("switches sources with the numbered buttons", ...);     // click "3" → heading "Safety Manual FX-8"; aria-current moves
it("shows Open page link only with a url", ...);
it("Escape closes and returns focus to the citation that opened it", ...);
it("Close button closes and returns focus", ...);
it("swipe down on the handle closes", ...);                 // pointerdown y=0, pointermove y=120, pointerup
it("closes and focuses the input when its message disappears", ...); // open, then retry() → dialog closed, input focused
it("renders 12 sources in the switcher without crashing and a source without page or url", ...);
```

- [ ] **Step 2–4: Fail, implement, pass.**
- [ ] **Step 5: Commit.** `feat: source panel and mobile sheet`

---

### Task 7: Empty state and suggestions

**Files:**
- Create: `src/components/{EmptyState.tsx,Suggestions.tsx}`
- Modify: `src/components/RagChat.tsx` (render `emptyState ?? <EmptyState documents suggestions />` when there are no messages), `src/index.ts`, CSS
- Test: `test/EmptyState.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  export function Suggestions(props: { items: string[] }): JSX.Element;       // buttons; click → ask(item)
  export function EmptyState(props: { documents?: Array<{ title: string; pages?: number }>; suggestions?: string[]; heading?: string }): JSX.Element;
  ```
- Visual notes state 1: heading (default `strings.emptyHeading` "Ask about your documents"), one line `strings.emptyIntro` ("Answers cite their sources. You'll be told when the documents don't cover it."), documents as chips (title + "N pages"), up to 4 suggestions. Works without documents or suggestions.

- [ ] **Step 1: Write the failing tests.**

```ts
it("shows heading, intro, document chips and suggestions", ...);
it("clicking a suggestion asks it", ...);                    // calls[0].request.question equals the suggestion
it("custom emptyState replaces the default", ...);
it("is hidden once there are messages", ...);
it("Suggestions works inside a custom layout with RagChatProvider", ...);
```

- [ ] **Step 2–4: Fail, implement, pass.**
- [ ] **Step 5: Commit.** `feat: empty state and suggestions`

---

### Task 8: Demo playground on the real components, accessibility e2e

**Files:**
- Create: `apps/demo/app/routes/headless.tsx` (move the week-1 page here), `apps/demo/app/playground.css`, `apps/demo/e2e/headless.spec.ts` (week-1 specs, URL `/headless`)
- Modify: `apps/demo/app/routes.ts`, `apps/demo/app/routes/playground.tsx`, `apps/demo/e2e/playground.spec.ts`, `apps/demo/app/root.tsx` (favicon `<link rel="icon" href="data:image/svg+xml,…">`), `apps/demo/package.json`
- Test: `apps/demo/e2e/playground.spec.ts`

**Interfaces:**
- Consumes: `RagChat`, `@stefanromeis/rag-chat/styles.css`, `createMockFetch`, `scenarioNames`, `answerSources`.
- Playground: a slim glass toolbar (scenario `<select aria-label="Scenario">`, theme `<select aria-label="Theme">` light/dark/system, link to `/headless`) above `<RagChat endpoint="/api/ask" fetch={mockFetch} theme={theme} documents={[{ title: "Maintenance Guide FX-8, rev. 4", pages: 212 }, { title: "Safety Manual FX-8", pages: 48 }]} suggestions={[4 FX-8 questions]} />`, over the CMYK halftone backdrop (CSS radial-gradient dot screens at 15°/75°/0°), fonts set via `--rc-font-sans: "Geist Variable"`, `--rc-font-serif: "Source Serif 4 Variable"` on `.rc-root`.

- [ ] **Step 1: Move the week-1 page and specs** to `/headless`; run `pnpm e2e` → the 12 existing specs pass at the new URL.

- [ ] **Step 2: Write the failing component specs** (`@axe-core/playwright`).

```ts
test("answer streams with citation tags and opens the source panel", ...);  // tags "Source 1" ×2; click second → dialog with 2 <mark>, "Cited twice in this answer"
test("Escape closes the panel and focus returns to the citation", ...);     // expect(page.getByRole("button", { name: "Source 1" }).nth(1)).toBeFocused()
test("not found shows checked passages and Edit question refills the input", ...);
test("retryable error → Try again → answer", ...);                          // switch scenario to answer before Try again
test("suggestion click asks", ...);
for (const theme of ["light", "dark"]) {
  test(`no axe violations in ${theme} theme across states`, ...);           // empty, done + panel open, no_answer, error_retryable; AxeBuilder().include(".rc-root").analyze() → violations []
}
test("mobile: sheet opens, swipe closes, no horizontal scroll at 375px", ...); // viewport 375x812; document.documentElement.scrollWidth <= 375
test("reduced transparency gives solid surfaces", ...);                     // theme select stays; set ?transparency=reduce → computed backdrop-filter of .rc-glass is "none", background equals --rc-surface-solid; axe passes
```

- [ ] **Step 3: Implement the playground.** It reads `?transparency=reduce` from the URL and passes it to `RagChat` (Playwright cannot emulate `prefers-reduced-transparency`, which is why the prop exists).

- [ ] **Step 4: Run.** `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm e2e` → all pass, axe reports no violations (contrast now measured, not estimated). If a token fails contrast, change the token value in `rag-chat.css` **and** in the visual notes' token table, and note the change in the commit message.

- [ ] **Step 5: Look at it.** Open `/playground` in a browser at 1280×800 and 375×812 in both themes; walk all 7 scenarios. Save 4 screenshots (desktop light with panel open, desktop dark not-found, mobile sheet, empty state) to `docs/screenshots/` for the week-4 README.

- [ ] **Step 6: Commit.** `feat: demo playground on RagChat with accessibility checks`

---

## Not in this plan

Live backend and deploy (week 3). README, GIF, changesets, npm publish (week 4). Per-citation highlight ranges and the page thumbnail (need contract data). Translations (strings are centralised for it). Markdown links, tables and images.
