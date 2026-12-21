import { useState } from "react";
import type { AssistantMessage, ChatMessage } from "../types.js";
import { plainText } from "../text/plainText.js";
import { strings } from "./strings.js";

function announcement(message: AssistantMessage): string {
  switch (message.status) {
    case "done":
      return strings.announceDone + plainText(message.content, message.sources.length);
    case "no_answer":
      return strings.notFoundHeading;
    case "stopped":
      return strings.stoppedLine;
    default:
      return ""; // errors announce themselves through role="alert"
  }
}

/**
 * One polite live region. The log itself is aria-live="off", so screen readers never read
 * tokens as they stream; this announces each answer once, when it stops streaming.
 */
export function Announcer({ messages }: { messages: ChatMessage[] }) {
  const last = messages[messages.length - 1];
  const [seen, setSeen] = useState<{ id?: string; status?: string }>({});
  const [text, setText] = useState("");

  if (last?.role === "assistant" && (last.id !== seen.id || last.status !== seen.status)) {
    if (last.id === seen.id && seen.status === "streaming") setText(announcement(last));
    else if (last.status === "streaming") setText("");
    setSeen({ id: last.id, status: last.status });
  }

  return (
    <div className="rc-announcer rc-visually-hidden" role="status" aria-live="polite">
      {text}
    </div>
  );
}
