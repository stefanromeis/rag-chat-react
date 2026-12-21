import type { AssistantMessage, ChatAction, ChatMessage, ChatState, HistoryItem } from "../types.js";

export const initialChatState: ChatState = { messages: [], status: "idle" };

const CUT_OFF = { kind: "cut_off", message: "The answer was cut off.", retryable: true } as const;

function updateStreaming(
  state: ChatState,
  assistantId: string,
  update: (message: AssistantMessage) => AssistantMessage,
): ChatState {
  const index = state.messages.findIndex((m) => m.id === assistantId);
  const message = state.messages[index];
  if (!message || message.role !== "assistant" || message.status !== "streaming") return state;
  const next = update(message);
  const messages = state.messages.slice();
  messages[index] = next;
  return { messages, status: next.status === "streaming" ? "streaming" : "idle" };
}

/** All chat state transitions. Pure: no React, no I/O. */
export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case "ask":
      return {
        status: "streaming",
        messages: [
          ...state.messages,
          { id: action.userId, role: "user", content: action.question },
          { id: action.assistantId, role: "assistant", content: "", sources: [], status: "streaming" },
        ],
      };

    case "event": {
      const { event } = action;
      return updateStreaming(state, action.assistantId, (m) => {
        switch (event.type) {
          case "sources":
            return { ...m, sources: event.sources };
          case "token":
            return { ...m, content: m.content + event.text };
          case "done":
            return { ...m, status: "done" };
          case "no_answer":
            return event.reason === undefined
              ? { ...m, status: "no_answer" }
              : { ...m, status: "no_answer", noAnswerReason: event.reason };
          case "error": {
            const { kind, message, retryable, code } = event;
            return { ...m, status: "error", error: code === undefined ? { kind, message, retryable } : { kind, message, retryable, code } };
          }
        }
      });
    }

    case "stop":
      return updateStreaming(state, action.assistantId, (m) => ({ ...m, status: "stopped" }));

    case "end":
      return updateStreaming(state, action.assistantId, (m) => ({ ...m, status: "error", error: { ...CUT_OFF } }));

    case "retry": {
      const n = state.messages.length;
      if (state.status !== "idle" || n < 2) return state;
      if (state.messages[n - 1]!.role !== "assistant" || state.messages[n - 2]!.role !== "user") return state;
      return { status: "idle", messages: state.messages.slice(0, n - 2) };
    }
  }
}

/**
 * The history sent with a new question: question + answer pairs whose answer finished
 * (done or stopped) with text, so user and assistant turns always alternate. The last
 * `max` items, starting with a user turn.
 */
export function buildHistory(messages: ChatMessage[], max: number): HistoryItem[] {
  const items: HistoryItem[] = [];
  for (let i = 1; i < messages.length; i++) {
    const question = messages[i - 1]!;
    const answer = messages[i]!;
    if (question.role !== "user" || answer.role !== "assistant") continue;
    if ((answer.status !== "done" && answer.status !== "stopped") || answer.content.trim() === "") continue;
    items.push({ role: "user", content: question.content }, { role: "assistant", content: answer.content });
  }
  const trimmed = max > 0 ? items.slice(-max) : [];
  while (trimmed[0]?.role === "assistant") trimmed.shift();
  return trimmed;
}
