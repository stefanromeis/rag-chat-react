# RAG Chat UI: Visual Notes

Date: 2026-12-21 · Spec: `2026-12-21-rag-chat-ui-design.md` · Plan checked against: `../plans/2026-12-21-week1-core-and-playground.md`
Mockups: design canvas "RAG chat — visual directions" (https://claude.ai/artifact/4Ftqww5qx1UM7ryuxZ5ppJ), page "C: all states".

## 1. Chosen direction: C, "Glass over halftone"

Stefan saw A (Process ink) and B (Margin notes), asked for a glass look, and picked C. He then asked for a more modern font, so the UI face is now Geist.

- **Look.** The chat and the source panel are two frosted sheets floating over the host page. The canvas shows the host page as CMYK halftone screens at their print angles, but that backdrop belongs to the demo, not the package.
- **What is solid, not glass.** Text on glass is only ink-strong (`--rc-ink`, `--rc-muted`). Some things always sit on solid surfaces, so their contrast never depends on what's behind the glass:
  - the source passage and its highlights (a "paper" card),
  - the user's question bubble,
  - the input,
  - error alerts.
- **The main interaction** is the citation and source panel:
  - the answer is in sans, and the source passage switches to a serif, so it reads as the document's own voice;
  - citations are small cyan tags;
  - the cited range has a yellow highlight with a cyan underline;
  - a small page thumbnail shows where the passage sits on its page;
  - 1-2-3 buttons in the panel footer switch between sources.
- **Kept from A:** the sans/serif split, the cite tags, the highlight style and the page thumbnail. **Kept from B:** the source switcher.
- **Mobile source view:** a **bottom sheet**, about 620 of 844 px tall, not full screen. The answer stays in view above it, so people keep the claim and its evidence together. Swipe down, Esc or the close button dismisses it (behaviour in section 3.6).
- **Fallback:** `.rc-glass` uses `backdrop-filter`. It falls back to `--rc-surface-solid` under `@supports not (backdrop-filter…)` and under `@media (prefers-reduced-transparency: reduce)`.

### Tokens (CSS custom properties)

The package ships **system font stacks** as defaults, so it forces no web font on users. The demo sets Geist and Source Serif 4.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--rc-font-sans` | `system-ui, sans-serif` (demo: `'Geist'`) | same | UI and answer |
| `--rc-font-serif` | `Georgia, serif` (demo: `'Source Serif 4'`) | same | source passage, passage snippets |
| `--rc-bg` | `#E8EDF1` | `#0E1520` | fallback behind the glass; also the text colour on ink-coloured buttons |
| `--rc-glass-bg` | `rgba(250,252,253,.74)` | `rgba(20,28,38,.70)` | chat sheet, source panel, hover preview |
| `--rc-glass-border` | `rgba(255,255,255,.75)` | `rgba(255,255,255,.10)` | 1px sheet border |
| `--rc-glass-blur` | `28px` | `28px` | `blur()` amount; saturate 170% / 160% |
| `--rc-surface-solid` | `#F3F6F8` | `#18212B` | glass fallback |
| `--rc-ink` | `#101A24` | `#E8EDF1` | text; primary button background (Ask) |
| `--rc-muted` | `#33404C` | `#B4C0CB` | secondary text (kept dark enough to read on glass) |
| `--rc-faint` | `rgba(16,26,36,.12)` | `rgba(255,255,255,.12)` | dividers, page-thumbnail lines |
| `--rc-control-bg` | `rgba(255,255,255,.65)` | `rgba(255,255,255,.07)` | secondary buttons, chips |
| `--rc-control-border` | `rgba(16,26,36,.16)` | `rgba(255,255,255,.18)` | |
| `--rc-accent` | `#006A8C` | `#5CCBEB` | active citation, focus ring, links |
| `--rc-on-accent` | `#FFFFFF` | `#0E1520` | text on the accent colour |
| `--rc-cite-bg` / `-border` / `-ink` | `#E3F2F8` / `#8CC6D9` / `#00546F` | `#163240` / `#2F6577` / `#A6E3F5` | citation tag at rest |
| `--rc-paper` / `--rc-paper-ink` | `#FFFFFF` / `#26313C` | `#18222D` / `#CDD6DE` | source passage card |
| `--rc-mark` / `--rc-mark-ink` | `#FFE66B` / `#101A24` | `#5A4F12` / `#FFF6CF` | highlight for the citation that was opened (+ 2px accent underline) |
| `--rc-mark-soft` | `#FFF5C4` | `#2F2B16` | other cited ranges in the same passage |
| `--rc-user-bg` / `--rc-user-ink` | `#101A24` / `#F3F6F8` | `#E8EDF1` / `#0E1520` | question bubble |
| `--rc-input-bg` | `#FFFFFF` | `#18222D` | composer |
| `--rc-dash` | `rgba(16,26,36,.52)` | `rgba(232,237,241,.45)` | not-found outline (1.5px dashed) |
| `--rc-error-bg` / `-border` / `-ink` | `#FDECEC` / `#E3A1A5` / `#8A1820` | `#3A1518` / `#8C3A40` / `#FFD3D5` | error alert |
| `--rc-scrim` | `rgba(16,26,36,.35)` | `rgba(4,8,12,.5)` | behind the mobile sheet |

**Type scale (px / line-height).** All weights are 400 or 600.

| Size | Line-height | Use |
|---|---|---|
| 12 | — | citation tag |
| 13 | 1.45 | meta, labels, chips |
| 14 | 1.4 | suggestions, alert body |
| 15 | 1.55 | UI body, input |
| **16** | **1.65** | **answer** |
| **17** | **1.7** | **serif source passage**, panel title |
| 24 / 30 | 1.2 | empty-state heading, mobile / desktop |

**Spacing scale:** 4, 8, 12, 16, 20, 24, 32, 56. The mockups also use 6, 10 and 14 inside controls; round those onto the scale when building.

**Radii:**

| Radius | Use |
|---|---|
| 3 | page thumbnail |
| 5 | citation tag |
| 8 | small square buttons |
| 10 | buttons, chips |
| 12 | passage card, alerts, hover preview |
| 14 | composer, question bubble (14 14 4 14) |
| 20 | desktop glass sheets |
| 24 | mobile sheet top corners |

**Elevation:** `--rc-glass-shadow: inset 0 1px 0 rgba(255,255,255,.9), 0 18px 48px rgba(18,40,60,.14)`; dark: `inset 0 1px 0 rgba(255,255,255,.08), 0 18px 48px rgba(0,0,0,.3)`.

**Contrast:** the colour pairs were chosen for WCAG AA, but I estimated them by hand and haven't measured them. Week 2 should measure them (axe in the Playwright run), including `--rc-muted` on glass over a saturated backdrop.

### State decisions

| State | Decision |
|---|---|
| 1. Empty | A heading, one line of what to expect ("you'll be told when the manuals don't cover it"), the document set as chips (title + page count), and 4 suggested questions. Clicking a suggestion asks it. |
| 2. Streaming | Sources arrive before the first token, so a status line says "Writing from 3 passages in 2 documents" with a small indeterminate bar. A blinking caret follows the text (static under reduced motion). Ask becomes **Stop**. The input stays typeable. |
| 3. Finished | Citation tags in the text. Chips below list **only cited** sources. Copy and Ask again. Hovering or focusing a citation shows a preview card (title, section, page, first words of the cited range); clicking opens the panel. |
| 4. Source open | Desktop: a glass side panel (440px) next to the chat. Mobile: a bottom sheet. When one source is cited twice, both ranges are highlighted: strong for the citation that was opened, light for the other. Footer: 1-2-3 switcher and "Open page 41" (when `url` exists). |
| 5. Not found | No answer text. A **dashed outline** instead of an answer, with its own icon and the heading "Not found in your documents". **It shows the passages that were checked**, labelled "low match", so people can judge whether to rephrase. Main action: **Edit question**. |
| 6. Error | Retryable: partial text kept but dimmed, a solid alert naming what happened, and **Try again**. Not retryable: no Try again; the alert says what to change and offers **Edit question**. |
| 7. Stopped | Partial text kept at full strength, a quiet line "You stopped this answer. The text above is incomplete.", chips for sources cited so far, Copy and Ask again. |

## 2. What the design needs that the week-1 plan doesn't provide

Grouped by where the change lands. **[contract]** changes the backend contract (spec section 7), **[hook]** changes `useRagChat` or the reducer, **[util]** is a pure helper the package should export, **[component]** is week-2 component work that the plan should still name.

### 2.1 Citation hover previews

- **[util] Citation parser.** The plan explicitly doesn't parse `[n]` in week 1, but every state from 3 onward needs it.
  - `parseCitations(content, sourceCount)` returns parts: `{ type: "text", text }` or `{ type: "cite", n, sourceIndex, occurrence }`.
  - While streaming, a trailing incomplete marker (`[`, `[1`) at the end of the content must stay hidden until it closes, or the UI flickers.
  - Markers outside `1..sources.length` (`[7]`) render as plain text.
  - Adjacent markers (`[1][3]`, `[1, 3]`) should be decided and tested.
- **[util] `excerpt(source, range?, maxChars = 160)`** gives the preview text: the cited range, else the start of the passage.
- No hook state is needed: hover is a component concern. The preview is wired with `aria-describedby`, and it opens on focus as well as hover.

### 2.2 More than one highlight range per source

- **[contract]** `highlight?: [start, end]` allows one range. The design needs several: `highlights?: Array<[number, number]>`. Keep accepting `highlight` and normalise it to `highlights`.
- **[contract] Offsets must be defined.** They should be **UTF-16 code-unit offsets** (JavaScript string indices) into `passage`. A Python backend counts code points, so "Grüße" works but an emoji shifts every later range. State this in the contract and test it with a non-BMP character.
- **[hook/util]** Validate ranges: drop those outside `0..passage.length`, sort them, and merge overlaps before rendering `<mark>`. The plan only has a mock test that "every highlight range lies inside its passage"; the client still needs to defend against bad ranges.
- **[contract, optional] Per-citation ranges.** To draw the strong highlight on the range for *this* citation, the UI needs to know which range each citation occurrence refers to. Option: an optional final `citations` event `[{ n, occurrence, range }]`. Without it, all ranges of the source are drawn at the same strength. That fallback is acceptable for v1, but the plan should say so.

### 2.3 Same source cited twice

- **[hook]** `openSource(messageId, index)` loses *which* occurrence was clicked. Proposal: `openSource(messageId, index, occurrence?)` and `ActiveSource.occurrence?: number`. This drives the strong-vs-light highlight and the "Cited twice in this answer" line.
- **[util]** Count occurrences per source from the parsed citations, for chips (dedupe) and the "cited twice" text.
- **[contract]** Make the meaning of `id` explicit (passage/chunk id) and add optional `documentId`. The streaming line "3 passages in 2 documents" and de-duplicating chips both need to know when two passages come from the same document. Fall back to `title`.

### 2.4 Copy with or without `[n]` markers

- **[util]** `formatForCopy(message, { citations: "markers" | "strip" })`.
  - Default `"markers"`: the answer text with `[n]` plus a numbered source list, e.g. `[1] Maintenance Guide FX-8, rev. 4, p. 41` (with the url if present).
  - `"strip"`: removes the markers and fixes the spacing they leave ("brush [1]." becomes "brush.", not "brush .").
  - Optionally also write `text/html` with real links.
- **[component]** The clipboard is written only inside the click handler (SSR-safe). A `role="status"` confirmation ("Copied with source list") follows. The plan has no copy action at all yet.

### 2.5 What the no-answer state shows

- **[hook] Decided: show the passages checked.** The reducer already keeps `sources` on a `no_answer` message, which is good. The plan should add a reducer test that `sources` survive `no_answer`.
- **[contract]** The "low match" label and the order need `score?: number` (0–1, higher is closer) on `Source`. Without it the UI can't honestly call them low matches. If there are no sources, the list is hidden.
- **[hook]** Edit question, used in both not-found and the not-retryable error, needs an action the plan lacks. Proposal: `editLast(): string | null`. It removes the last user and assistant pair (same as `retry` does) and returns the question, so the composer can be refilled. `noAnswerReason` from the backend can appear as a secondary line, but the heading and copy are the UI's.

### 2.6 Mobile source-panel focus behaviour

- **[component]** On open:
  - focus moves to the sheet heading (`tabindex="-1"`);
  - focus is trapped inside the sheet, with the rest of the page `inert`.
- **[component]** On close (Esc, the close button or swipe down): focus returns to the **citation button that opened it**. The component records the trigger element when it opens the sheet; headless users do the same. The hook can't hold DOM refs, so document this pattern in the headless docs.
- **[component]** Swipe-to-close also needs a visible close button, since swiping is not accessible on its own. Mobile hit targets are 44px; the desktop source switcher uses 32px.
- **[hook] Stale `activeSource`.** The plan doesn't cover this. After `retry`, `editLast`, a new `ask`, or a message being removed, `activeSource` can point at a message that no longer exists. `activeSource` should close itself when its message disappears or is replaced. Add a test.

### 2.7 Other gaps found while drawing

- **[hook] Error kind for good copy.** Messages like `"Request failed (502)"` and `"Network error"` are written for developers, not end users. Add `error.kind: "network" | "http" | "server" | "cut_off" | "protocol"` (plus an optional backend `code`) so the UI can show "The answer was cut off: the model timed out." and translate it later. Backend `error.message` should be documented as user-facing text.
- **[hook] Streaming phases.** "Searching…" (no sources yet) and "Writing from N passages" (sources but no tokens) can be worked out from the current state, so no new state is needed. The plan should list them as selectors so the playground can show them.
- **[component prop] Document list for the empty state.** Titles and page counts aren't in the contract. They come from a `documents` prop on `<RagChat>` / `emptyState`, which keeps the backend contract small.
- **[component] Chips list cited sources only.** The plan's playground lists all retrieved sources. That's fine for week 1, but the week-2 components should use the parser.
- **[component] `theme` and transparency.** `theme="system"` plus the `prefers-reduced-transparency` fallback.
- **[component] Announcements.** The finished answer is announced once. "Stopped" and errors also need an announcement (the alerts use `role="alert"`).
- **[mock]** The mock scenarios should add the fixtures the mockups use, so the playground reaches every visual state:
  - one source cited twice, with two ranges;
  - a `no_answer` with scored sources;
  - a non-BMP character in a passage;
  - a not-retryable error with user-facing text.
