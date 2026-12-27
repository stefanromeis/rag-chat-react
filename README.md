# RAG Chat UI

Streaming RAG chat for React: inline citations, source panel, honest no-answer state.

[![npm](https://img.shields.io/npm/v/@stefanromeis/rag-chat)](https://www.npmjs.com/package/@stefanromeis/rag-chat)
[![CI](https://github.com/stefanromeis/rag-chat-react/actions/workflows/ci.yml/badge.svg)](https://github.com/stefanromeis/rag-chat-react/actions/workflows/ci.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/stefanromeis/rag-chat-react/blob/main/LICENSE)

[![The chat answering a question about the FX-8 manuals, then showing the cited passage highlighted in the source panel](https://raw.githubusercontent.com/stefanromeis/rag-chat-react/main/docs/demo.gif)](https://rag-chat-react.vercel.app)

## Try it

- **[Live demo](https://rag-chat-react.vercel.app)**: real answers over three fictional printing-press manuals, retrieved from pgvector and written by Gemini.
- **[Playground](https://rag-chat-react.vercel.app/playground)**: every state on purpose (streaming, citations, not found, errors, stop and retry), with no backend.
- **[Headless example](https://rag-chat-react.vercel.app/headless)**: the same chat as bare markup over the hook.

## Install

```sh
npm install @stefanromeis/rag-chat
```

React 18.2 or 19 is required. The ready-made UI is one component plus one stylesheet:

```tsx
import { RagChat } from "@stefanromeis/rag-chat";
import "@stefanromeis/rag-chat/styles.css";

export function Help() {
  return (
    <RagChat
      endpoint="/api/ask"
      suggestions={["How do I clean the anilox roller?"]}
    />
  );
}
```

It styles itself through CSS custom properties (`--rc-*`), follows the system light or dark theme unless you pass `theme`, and needs no UI kit.

## Headless

Build your own markup on the same state machine. The hook streams the answer, keeps the sources, and knows which citation is open:

```tsx
import { useRagChat, parseCitations } from "@stefanromeis/rag-chat";

function MyChat() {
  const chat = useRagChat({ endpoint: "/api/ask" });
  // chat.messages, chat.status ("idle" | "streaming"),
  // chat.ask(question), chat.stop(), chat.retry(), chat.editLast(),
  // chat.openSource(messageId, index), chat.activeSource, chat.closeSource()
  // parseCitations(text, sourceCount) splits an answer into text and [n] parts.
}
```

The parts in between are exported too: `RagChatProvider` with `MessageList`, `Message`, `Composer`, `SourcePanel` and the others, to rearrange the ready-made UI. `@stefanromeis/rag-chat/core` has the framework-free pieces (SSE parser, event decoder, transport), and `@stefanromeis/rag-chat/mock` has a scripted backend for tests and demos.

## Backend contract

The component sends `POST {endpoint}` with `{ "question": string, "history": [{ "role", "content" }] }` and reads a `text/event-stream` reply with these events:

| Event | Data | Meaning |
| --- | --- | --- |
| `sources` | `[{ id, title, passage, page?, url?, highlights? }]` | The passages the answer may cite as `[1]`, `[2]`, …; `highlights` are `[start, end]` offsets into `passage`. |
| `token` | `{ text }` | The next piece of the answer. |
| `no_answer` | `{ reason? }` | The documents don't contain the answer. `reason` is shown to the reader. |
| `done` | `{}` or `{ usage }` | The answer is complete. |
| `error` | `{ message, retryable, code? }` | Something failed; `retryable` decides whether "Try again" is offered. |

A second `sources` event before `done` may replace the first, for example to add the highlighted spans once the answer is known. Any language and any model can produce this; [`apps/api`](https://github.com/stefanromeis/rag-chat-react/tree/main/apps/api) is a working example (Hono, pgvector, Gemini) that runs as a Supabase Edge Function.

## How it fits together

![Your React app renders RagChat or calls useRagChat; the package posts to any backend and reads its server-sent events](https://raw.githubusercontent.com/stefanromeis/rag-chat-react/main/docs/diagram.svg)

## Design decisions

- **A wire contract, not a vendor SDK.** Five plain SSE events keep the UI independent of the retrieval stack and the model.
- **"Not found" is a real answer.** When the documents don't cover a question, the reader sees that clearly, instead of a guess that looks like an answer.
- **Citations you can check.** Every `[n]` opens the passage it came from, with the supporting sentences highlighted.
- **Screen readers hear the answer once,** when it's finished, not word by word while it streams.
- **One `<dialog>` for the sources:** a side panel on wide screens and a bottom sheet on phones, with focus handled by the browser.
- **Plain CSS with custom properties,** so it fits any design system and ships no runtime styling library.
- **A live demo that costs nothing to run:** free tiers of Supabase, Vercel and Gemini, with an answer cache and rate limits.

## Docs

[Architecture](https://github.com/stefanromeis/rag-chat-react/blob/main/docs/ARCHITECTURE.md): the state machine, the stream parser, accessibility, and the live backend.

## License

[MIT](https://github.com/stefanromeis/rag-chat-react/blob/main/LICENSE) © Stefan Romeis
