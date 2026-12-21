import { errorText } from "../text/errorText.js";
import type { AssistantMessage } from "../types.js";
import { useRagChatContext } from "./context.js";
import { Icon } from "./Icon.js";
import { useEditQuestion } from "./NoAnswer.js";
import { strings } from "./strings.js";

/** A solid alert naming what went wrong, with Try again (retryable) or Edit question (not retryable). */
export function ErrorNotice({ message, isLast }: { message: AssistantMessage; isLast: boolean }) {
  const { retry, inputRef } = useRagChatContext();
  const edit = useEditQuestion();
  if (!message.error) return null;
  const { title, body } = errorText(message.error);
  return (
    <div className="rc-error" role="alert">
      <Icon name="alert" size={18} />
      <div className="rc-error-body">
        <p className="rc-error-title">{title}</p>
        <p>{body}</p>
        {isLast && (
          <div className="rc-actions">
            {message.error.retryable ? (
              <button
                type="button"
                className="rc-button"
                onClick={() => {
                  retry();
                  inputRef.current?.focus(); // this notice is about to disappear
                }}
              >
                {strings.tryAgain}
              </button>
            ) : (
              <button type="button" className="rc-button" onClick={edit}>
                {strings.editQuestion}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
