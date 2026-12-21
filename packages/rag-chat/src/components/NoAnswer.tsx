import { useId } from "react";
import { LOW_MATCH } from "../text/sourceGroups.js";
import type { AssistantMessage } from "../types.js";
import { useRagChatContext } from "./context.js";
import { Icon } from "./Icon.js";
import { SourceButton } from "./SourceButton.js";
import { strings } from "./strings.js";

/** Refills the composer with the last question so it can be rephrased. */
export function useEditQuestion() {
  const { editLast, setDraft, inputRef } = useRagChatContext();
  return () => {
    const question = editLast();
    if (question === null) return;
    setDraft(question);
    inputRef.current?.focus();
  };
}

/** "Not found in your documents": no answer text, and the passages that were checked. */
export function NoAnswer({ message, isLast }: { message: AssistantMessage; isLast: boolean }) {
  const headingId = useId();
  const edit = useEditQuestion();
  return (
    <div className="rc-no-answer" role="group" aria-labelledby={headingId}>
      <div className="rc-no-answer-head">
        <Icon name="search" size={18} />
        <h3 id={headingId} className="rc-no-answer-title">
          {strings.notFoundHeading}
        </h3>
      </div>
      {message.noAnswerReason && <p className="rc-quiet">{message.noAnswerReason}</p>}
      {message.sources.length > 0 && (
        <ul className="rc-checked" aria-label={strings.passagesChecked}>
          {message.sources.map((source, i) => (
            <li key={source.id}>
              <SourceButton messageId={message.id} index={i} className="rc-checked-item">
                <span className="rc-checked-title">{source.title}</span>
                {source.page !== undefined && <span className="rc-chip-page">{strings.page(source.page)}</span>}
                {source.score !== undefined && source.score < LOW_MATCH && <span className="rc-badge">{strings.lowMatch}</span>}
              </SourceButton>
            </li>
          ))}
        </ul>
      )}
      {isLast && (
        <div className="rc-actions">
          <button type="button" className="rc-button rc-button-primary" onClick={edit}>
            {strings.editQuestion}
          </button>
        </div>
      )}
    </div>
  );
}
