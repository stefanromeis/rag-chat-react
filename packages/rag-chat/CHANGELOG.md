# @stefanromeis/rag-chat

## 0.1.0

### Minor Changes

- First public release.
  
  - `<RagChat>`: a ready-made, streaming chat with inline `[n]` citations, a source panel with highlighted passages, and a clear "not found in your documents" state.
  - `useRagChat()` and the building-block components, for teams that build their own UI.
  - `@stefanromeis/rag-chat/core`: the framework-free SSE parser, event decoder and fetch transport. `@stefanromeis/rag-chat/mock`: a scripted backend for tests and demos.
  - Works with React 18.2 and 19; styled with plain CSS custom properties.
