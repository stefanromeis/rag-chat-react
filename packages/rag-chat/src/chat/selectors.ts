import type { AssistantMessage, AssistantStatus } from "../types.js";

export type Phase = "searching" | "writing" | Exclude<AssistantStatus, "streaming">;

/** "searching" until sources or text arrive, "writing" while streaming after that, else the status. */
export function getPhase(message: AssistantMessage): Phase {
  if (message.status !== "streaming") return message.status;
  return message.sources.length === 0 && message.content === "" ? "searching" : "writing";
}
