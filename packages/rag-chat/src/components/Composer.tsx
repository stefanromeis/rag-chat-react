import type { FormEvent, KeyboardEvent } from "react";
import { useRagChatContext } from "./context.js";
import { strings } from "./strings.js";

/** The question input. Enter asks, Shift+Enter adds a line, Ask turns into Stop while an answer streams. */
export function Composer({ placeholder = strings.placeholder }: { placeholder?: string }) {
  const { draft, setDraft, inputRef, ask, stop, status } = useRagChatContext();
  const streaming = status === "streaming";

  function submit(event?: FormEvent) {
    event?.preventDefault();
    if (streaming || !draft.trim()) return;
    ask(draft);
    setDraft("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <form className="rc-composer" onSubmit={submit}>
      <textarea
        ref={inputRef}
        className="rc-input"
        aria-label={strings.question}
        placeholder={placeholder}
        rows={1}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
      />
      {streaming ? (
        <button type="button" className="rc-button rc-button-primary" onClick={stop}>
          {strings.stop}
        </button>
      ) : (
        <button type="submit" className="rc-button rc-button-primary">
          {strings.ask}
        </button>
      )}
    </form>
  );
}
