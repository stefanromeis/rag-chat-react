import type { RagEvent, Source } from "../types.js";
import { normalizeHighlights } from "./normalizeHighlights.js";
import type { SseFrame } from "./parseSse.js";

/** The backend sent something that does not match the streaming contract. */
export class ProtocolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProtocolError";
  }
}

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

function parseJson(frame: SseFrame): unknown {
  try {
    return JSON.parse(frame.data);
  } catch {
    throw new ProtocolError(`Invalid JSON in "${frame.event}" event`);
  }
}

function decodeSource(raw: unknown): Source {
  if (!isObject(raw) || typeof raw.id !== "string" || typeof raw.title !== "string" || typeof raw.passage !== "string") {
    throw new ProtocolError("A source needs string id, title and passage");
  }
  const source: Source = { id: raw.id, title: raw.title, passage: raw.passage };
  if (typeof raw.documentId === "string") source.documentId = raw.documentId;
  if (typeof raw.page === "number" && Number.isFinite(raw.page)) source.page = raw.page;
  if (typeof raw.url === "string") source.url = raw.url;
  if (typeof raw.score === "number" && Number.isFinite(raw.score)) source.score = Math.min(1, Math.max(0, raw.score));
  const ranges = [
    ...(Array.isArray(raw.highlights) ? raw.highlights : []),
    ...(raw.highlight !== undefined ? [raw.highlight] : []),
  ];
  const highlights = normalizeHighlights(raw.passage, ranges);
  if (highlights.length > 0) source.highlights = highlights;
  return source;
}

/**
 * Turns one SSE frame into a typed event. Unknown event names return null so newer
 * backends don't break older clients; malformed known events throw ProtocolError.
 */
export function decodeEvent(frame: SseFrame): RagEvent | null {
  switch (frame.event) {
    case "sources": {
      const data = parseJson(frame);
      if (!Array.isArray(data)) throw new ProtocolError('"sources" must be an array');
      return { type: "sources", sources: data.map(decodeSource) };
    }
    case "token": {
      const data = parseJson(frame);
      if (!isObject(data) || typeof data.text !== "string") throw new ProtocolError('"token" needs a string text');
      return { type: "token", text: data.text };
    }
    case "no_answer": {
      const data = parseJson(frame);
      if (!isObject(data)) throw new ProtocolError('"no_answer" must be an object');
      return typeof data.reason === "string" ? { type: "no_answer", reason: data.reason } : { type: "no_answer" };
    }
    case "done": {
      const data = parseJson(frame);
      if (!isObject(data)) throw new ProtocolError('"done" must be an object');
      return isObject(data.usage) ? { type: "done", usage: data.usage as Record<string, number> } : { type: "done" };
    }
    case "error": {
      const data = parseJson(frame);
      if (!isObject(data) || typeof data.message !== "string" || typeof data.retryable !== "boolean") {
        throw new ProtocolError('"error" needs a string message and a boolean retryable');
      }
      const event: RagEvent = { type: "error", kind: "server", message: data.message, retryable: data.retryable };
      if (typeof data.code === "string") event.code = data.code;
      return event;
    }
    default:
      return null;
  }
}
