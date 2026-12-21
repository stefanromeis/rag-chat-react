/** Pure logic: types, stream parsing, transport, state, text helpers. No React, no "use client". */
export type * from "./types.js";
export { parseSse } from "./stream/parseSse.js";
export type { SseFrame } from "./stream/parseSse.js";
export { decodeEvent, ProtocolError } from "./stream/decodeEvent.js";
export { normalizeHighlights } from "./stream/normalizeHighlights.js";
export { createFetchTransport } from "./transport/fetchTransport.js";
export type { FetchTransportOptions } from "./transport/fetchTransport.js";
export { buildHistory, chatReducer, initialChatState } from "./chat/chatReducer.js";
export { getPhase } from "./chat/selectors.js";
export type { Phase } from "./chat/selectors.js";
export { citedSources, parseCitations } from "./text/parseCitations.js";
export type { CitationPart } from "./text/parseCitations.js";
export { excerpt } from "./text/excerpt.js";
export { formatForCopy } from "./text/formatForCopy.js";
export { parseMarkdown } from "./text/parseMarkdown.js";
export type { Block, Inline } from "./text/parseMarkdown.js";
