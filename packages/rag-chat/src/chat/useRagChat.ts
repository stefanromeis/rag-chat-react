import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { createFetchTransport } from "../transport/fetchTransport.js";
import type { AskRequest, ChatAction, ChatMessage, ChatState, ChatStatus, RagEvent, Source, Transport } from "../types.js";
import { buildHistory, chatReducer, initialChatState } from "./chatReducer.js";
import { createId } from "./createId.js";

export type UseRagChatOptions = {
  endpoint?: string;
  headers?: Record<string, string>;
  fetch?: typeof fetch;
  /** Wins over endpoint/headers/fetch. */
  transport?: Transport;
  /** How many history items are sent with each question. Default 10. */
  maxHistory?: number;
};

export type ActiveSource = {
  messageId: string;
  index: number;
  source: Source;
  /** Which [n] occurrence (0-based, per source) was clicked. */
  occurrence?: number;
};

export type UseRagChatResult = {
  messages: ChatMessage[];
  status: ChatStatus;
  /** Ignored while an answer is streaming or when the question is blank. */
  ask(question: string): void;
  stop(): void;
  /** Re-asks the last question, replacing its answer. Only when idle. */
  retry(): void;
  /** Removes the last question and answer and returns the question, to refill the input. Null while streaming. */
  editLast(): string | null;
  /** Null as soon as the message it belongs to is gone. */
  activeSource: ActiveSource | null;
  openSource(messageId: string, index: number, occurrence?: number): void;
  closeSource(): void;
};

type Opened = { messageId: string; index: number; occurrence?: number };
type Flight = { controller: AbortController; assistantId: string };

const TERMINAL = new Set<RagEvent["type"]>(["done", "no_answer", "error"]);
const isAbort = (error: unknown) => error instanceof Error && error.name === "AbortError";

export function useRagChat(options: UseRagChatOptions): UseRagChatResult {
  const [state, dispatch] = useReducer(chatReducer, initialChatState);
  const [opened, setOpened] = useState<Opened | null>(null);

  // Mirrors the reducer state synchronously, so callbacks fired in the same tick see each other's changes.
  const stateRef = useRef<ChatState>(initialChatState);
  const flightRef = useRef<Flight | null>(null);
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const send = useCallback((action: ChatAction) => {
    stateRef.current = chatReducer(stateRef.current, action);
    dispatch(action);
  }, []);

  // Runs on unmount, and also when React hides the chat (<Activity>) or Fast Refresh re-runs effects:
  // then the state survives, so the answer must not stay "streaming" with nothing feeding it.
  useEffect(
    () => () => {
      const flight = flightRef.current;
      if (!flight) return;
      flightRef.current = null;
      flight.controller.abort();
      send({ type: "stop", assistantId: flight.assistantId });
    },
    [send],
  );

  const start = useCallback(
    (question: string, previous: ChatMessage[]) => {
      const opts = optionsRef.current;
      let transport = opts.transport;
      if (!transport) {
        if (!opts.endpoint) throw new Error("useRagChat needs an endpoint or a transport");
        transport = createFetchTransport({ endpoint: opts.endpoint, headers: opts.headers, fetch: opts.fetch });
      }
      const request: AskRequest = { question, history: buildHistory(previous, opts.maxHistory ?? 10) };
      const flight: Flight = { controller: new AbortController(), assistantId: createId("a") };
      flightRef.current = flight;
      send({ type: "ask", userId: createId("u"), assistantId: flight.assistantId, question });

      const { signal } = flight.controller;
      void (async () => {
        try {
          for await (const event of transport(request, signal)) {
            if (signal.aborted) return;
            send({ type: "event", assistantId: flight.assistantId, event });
            if (TERMINAL.has(event.type)) {
              // Free the chat for the next question now; closing the old stream can take a while.
              if (flightRef.current === flight) flightRef.current = null;
              break;
            }
          }
          if (!signal.aborted) send({ type: "end", assistantId: flight.assistantId });
        } catch (error) {
          if (signal.aborted || isAbort(error)) return;
          send({
            type: "event",
            assistantId: flight.assistantId,
            event: { type: "error", kind: "network", message: "Something went wrong", retryable: true },
          });
        } finally {
          if (flightRef.current === flight) flightRef.current = null;
        }
      })();
    },
    [send],
  );

  const ask = useCallback(
    (question: string) => {
      const trimmed = question.trim();
      if (!trimmed || flightRef.current) return;
      start(trimmed, stateRef.current.messages);
    },
    [start],
  );

  const stop = useCallback(() => {
    const flight = flightRef.current;
    if (!flight) return;
    flightRef.current = null;
    flight.controller.abort();
    send({ type: "stop", assistantId: flight.assistantId });
  }, [send]);

  /** The last question, if the conversation ends in a finished question + answer pair. */
  const lastPair = useCallback((): string | null => {
    if (flightRef.current) return null;
    const messages = stateRef.current.messages;
    const answer = messages[messages.length - 1];
    const question = messages[messages.length - 2];
    if (answer?.role !== "assistant" || question?.role !== "user") return null;
    return question.content;
  }, []);

  const retry = useCallback(() => {
    const question = lastPair();
    if (question === null) return;
    send({ type: "retry" });
    start(question, stateRef.current.messages);
  }, [lastPair, send, start]);

  const editLast = useCallback((): string | null => {
    const question = lastPair();
    if (question === null) return null;
    send({ type: "retry" });
    return question;
  }, [lastPair, send]);

  const openSource = useCallback((messageId: string, index: number, occurrence?: number) => {
    const message = stateRef.current.messages.find((m) => m.id === messageId);
    if (message?.role !== "assistant" || !Number.isInteger(index) || index < 0 || index >= message.sources.length) return;
    setOpened(occurrence === undefined ? { messageId, index } : { messageId, index, occurrence });
  }, []);

  const closeSource = useCallback(() => setOpened(null), []);

  const activeSource = useMemo((): ActiveSource | null => {
    if (!opened) return null;
    const message = state.messages.find((m) => m.id === opened.messageId);
    const source = message?.role === "assistant" ? message.sources[opened.index] : undefined;
    return source ? { ...opened, source } : null;
  }, [opened, state.messages]);

  return {
    messages: state.messages,
    status: state.status,
    ask,
    stop,
    retry,
    editLast,
    activeSource,
    openSource,
    closeSource,
  };
}
