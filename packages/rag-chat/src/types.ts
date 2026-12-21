/** UTF-16 code-unit offsets into `Source.passage`, end exclusive. */
export type Range = [start: number, end: number];

export type Source = {
  /** Passage (chunk) id. */
  id: string;
  /** Groups passages that come from the same document. UIs fall back to `title`. */
  documentId?: string;
  title: string;
  page?: number;
  url?: string;
  passage: string;
  /** Validated, sorted and non-overlapping after decoding. */
  highlights?: Range[];
  /** 0–1, higher is a closer match. */
  score?: number;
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
