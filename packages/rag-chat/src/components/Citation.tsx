import { useEffect, useId, useRef, useState } from "react";
import { excerpt } from "../text/excerpt.js";
import type { Source } from "../types.js";
import { useRagChatContext } from "./context.js";
import { strings } from "./strings.js";

const HOVER_DELAY_MS = 150;

/**
 * A citation tag. Hover (after 150 ms) or keyboard focus shows a preview of the passage;
 * click opens the source panel at this occurrence. The preview is never focusable itself.
 */
export function Citation({
  messageId,
  n,
  sourceIndex,
  occurrence,
  source,
}: {
  messageId: string;
  n: number;
  sourceIndex: number;
  occurrence: number;
  source: Source;
}) {
  const { openSource, activeSource, returnFocusRef } = useRagChatContext();
  const previewId = useId();
  const [shown, setShown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pointerDown = useRef(false);
  useEffect(() => () => clearTimeout(timer.current), []);

  const hide = () => {
    clearTimeout(timer.current);
    setShown(false);
  };
  const pressed =
    activeSource?.messageId === messageId && activeSource.index === sourceIndex && activeSource.occurrence === occurrence;

  return (
    <span className="rc-cite-wrap">
      <button
        type="button"
        className="rc-cite"
        aria-label={strings.source(n)}
        aria-describedby={previewId}
        aria-pressed={pressed}
        data-cite-key={`${messageId}:${sourceIndex}:${occurrence}`}
        onPointerEnter={() => {
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setShown(true), HOVER_DELAY_MS);
        }}
        onPointerLeave={hide}
        onPointerDown={() => {
          pointerDown.current = true;
        }}
        onFocus={() => {
          // Keyboard focus shows the preview at once; focus that comes from a click does not.
          if (!pointerDown.current) setShown(true);
          pointerDown.current = false;
        }}
        onBlur={hide}
        onKeyDown={(e) => {
          if (e.key === "Escape" && shown) {
            e.stopPropagation();
            hide();
          }
        }}
        onClick={(e) => {
          hide();
          returnFocusRef.current = e.currentTarget;
          openSource(messageId, sourceIndex, occurrence);
        }}
      >
        {n}
      </button>
      <span id={previewId} role="tooltip" className="rc-preview rc-glass" hidden={!shown}>
        <span className="rc-preview-head">
          <span className="rc-preview-title">{source.title}</span>
          {source.page !== undefined && <span className="rc-chip-page">{strings.page(source.page)}</span>}
        </span>
        <span className="rc-preview-text">{excerpt(source, source.highlights?.[0])}</span>
      </span>
    </span>
  );
}
