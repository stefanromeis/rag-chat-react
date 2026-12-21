import { useEffect, useRef, useState } from "react";
import { citedChips } from "../text/sourceGroups.js";
import { formatForCopy } from "../text/formatForCopy.js";
import type { AssistantMessage } from "../types.js";
import { useRagChatContext } from "./context.js";
import { Icon } from "./Icon.js";
import { SourceButton } from "./SourceButton.js";
import { strings } from "./strings.js";

/** Below a finished or stopped answer: the cited sources, and (last answer only) Copy and Ask again. */
export function AnswerFooter({ message, isLast }: { message: AssistantMessage; isLast: boolean }) {
  const { retry, inputRef } = useRagChatContext();
  const chips = citedChips(message);
  const [notice, setNotice] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(formatForCopy(message));
      setNotice(strings.copied);
    } catch {
      setNotice(strings.copyFailed);
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(""), 2000);
  }

  return (
    <div className="rc-answer-footer">
      {message.status === "stopped" && <p className="rc-quiet">{strings.stoppedLine}</p>}
      {chips.length > 0 && (
        <ul className="rc-chips" aria-label={strings.citedSources}>
          {chips.map((chip) => (
            <li key={chip.sourceIndex}>
              <SourceButton messageId={message.id} index={chip.sourceIndex} className="rc-chip">
                <span className="rc-chip-n">{chip.n}</span>
                <span className="rc-chip-title">{chip.title}</span>
                {chip.page !== undefined && <span className="rc-chip-page">{strings.page(chip.page)}</span>}
              </SourceButton>
            </li>
          ))}
        </ul>
      )}
      {isLast && (
        <div className="rc-actions">
          {message.content.trim() !== "" && (
            <button type="button" className="rc-button" onClick={copy}>
              <Icon name="copy" /> {strings.copy}
            </button>
          )}
          <button
            type="button"
            className="rc-button"
            onClick={() => {
              retry();
              inputRef.current?.focus(); // this button is about to disappear
            }}
          >
            {strings.askAgain}
          </button>
          <span role="status" className="rc-quiet">
            {notice}
          </span>
        </div>
      )}
    </div>
  );
}
