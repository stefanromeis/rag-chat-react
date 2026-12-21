import { getPhase } from "../chat/selectors.js";
import { countPassagesAndDocuments } from "../text/sourceGroups.js";
import type { AssistantMessage, ChatMessage } from "../types.js";
import { AnswerContent } from "./AnswerContent.js";
import { AnswerFooter } from "./AnswerFooter.js";
import { ErrorNotice } from "./ErrorNotice.js";
import { NoAnswer } from "./NoAnswer.js";
import { strings } from "./strings.js";

function StatusLine({ message }: { message: AssistantMessage }) {
  const phase = getPhase(message);
  if (phase !== "searching" && phase !== "writing") return null;
  const { passages, documents } = countPassagesAndDocuments(message.sources);
  return (
    <div className="rc-status-line">
      <span>{phase === "searching" ? strings.searching : strings.writingFrom(passages, documents)}</span>
      <span className="rc-progress" aria-hidden="true" />
    </div>
  );
}

export function Message({ message, isLast = false }: { message: ChatMessage; isLast?: boolean }) {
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
      {message.status === "no_answer" ? (
        <NoAnswer message={message} isLast={isLast} />
      ) : (
        <AnswerContent message={message} dim={message.status === "error" && message.error?.retryable === true} />
      )}
      {streaming && message.content !== "" && <span className="rc-caret" aria-hidden="true" />}
      {(message.status === "done" || message.status === "stopped") && <AnswerFooter message={message} isLast={isLast} />}
      {message.status === "error" && <ErrorNotice message={message} isLast={isLast} />}
    </article>
  );
}
