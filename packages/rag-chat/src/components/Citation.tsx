import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { excerpt } from "../text/excerpt.js";
import type { Source } from "../types.js";
import { useRagChatContext } from "./context.js";
import { strings } from "./strings.js";

const HOVER_DELAY_MS = 150;
/** Time to move the pointer from the tag onto the preview before it hides (WCAG 1.4.13, hoverable). */
const HIDE_DELAY_MS = 120;
const GAP = 8;

type Popover = HTMLElement & { showPopover?: () => void; hidePopover?: () => void };

/** Places the preview above the tag (below if there is no room), kept inside the viewport. */
function place(tag: HTMLElement, preview: HTMLElement) {
  const t = tag.getBoundingClientRect();
  const p = preview.getBoundingClientRect();
  const above = t.top - GAP - p.height;
  const top = above >= GAP ? above : t.bottom + GAP;
  const left = Math.min(Math.max(GAP, t.left + t.width / 2 - p.width / 2), window.innerWidth - p.width - GAP);
  preview.style.top = `${Math.max(GAP, top)}px`;
  preview.style.left = `${Math.max(GAP, left)}px`;
}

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
  const tagRef = useRef<HTMLButtonElement>(null);
  const previewRef = useRef<Popover>(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  // The preview lives in the top layer (popover) so the conversation's scroll box can't clip it.
  useLayoutEffect(() => {
    const preview = previewRef.current;
    const tag = tagRef.current;
    if (!preview || !tag || typeof preview.showPopover !== "function") return;
    if (!shown) return;
    preview.showPopover();
    place(tag, preview);
    return () => preview.hidePopover?.();
  }, [shown]);

  useEffect(() => {
    if (!shown) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShown(false); // dismissible without moving the pointer
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [shown]);

  const hide = () => {
    clearTimeout(timer.current);
    setShown(false);
  };
  const hideSoon = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setShown(false), HIDE_DELAY_MS);
  };
  const keep = () => clearTimeout(timer.current);
  const pressed =
    activeSource?.messageId === messageId && activeSource.index === sourceIndex && activeSource.occurrence === occurrence;

  return (
    <span className="rc-cite-wrap">
      <button
        ref={tagRef}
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
        onPointerLeave={hideSoon}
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
      <span
        ref={previewRef}
        id={previewId}
        role="tooltip"
        popover="manual"
        className="rc-preview rc-glass"
        hidden={!shown}
        onPointerEnter={keep}
        onPointerLeave={hideSoon}
      >
        <span className="rc-preview-head">
          <span className="rc-preview-title">{source.title}</span>
          {source.page !== undefined && <span className="rc-chip-page">{strings.page(source.page)}</span>}
        </span>
        <span className="rc-preview-text">{excerpt(source, source.highlights?.[0])}</span>
      </span>
    </span>
  );
}
