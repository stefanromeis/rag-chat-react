import { getPhase } from "../chat/selectors.js";
import type { AssistantMessage, ChatMessage, Source } from "../types.js";
import { AnswerContent } from "./AnswerContent.js";
import { strings } from "./strings.js";

function counts(sources: Source[]) {
  return { passages: sources.length, documents: new Set(sources.map((s) => s.documentId ?? s.title)).size };
}

function StatusLine({ message }: { message: AssistantMessage }) {
  const phase = getPhase(message);
  if (phase !== "searching" && phase !== "writing") return null;
  const { passages, documents } = counts(message.sources);
  return (
    <div className="rc-status-line">
      <span>{phase === "searching" ? strings.searching : strings.writingFrom(passages, documents)}</span>
      <span className="rc-progress" aria-hidden="true" />
    </div>
  );
}

export function Message({ message }: { message: ChatMessage; isLast?: boolean }) {
  if (message.role === "user") {
    return (
      <div className="rc-msg rc-msg-user">
        <p className="rc-bubble">{message.content}</p>
      </div>
    );
  }
  const streaming = message.status === "streaming";
  return (
    <article
      className="rc-msg rc-msg-assistant"
      data-status={message.status}
      data-phase={getPhase(message)}
      aria-busy={streaming || undefined}
    >
      <StatusLine message={message} />
      <AnswerContent message={message} />
      {streaming && message.content !== "" && <span className="rc-caret" aria-hidden="true" />}
    </article>
  );
}
