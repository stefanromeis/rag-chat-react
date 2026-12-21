import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { safeHref } from "../text/safeHref.js";
import { citedChips } from "../text/sourceGroups.js";
import type { AssistantMessage, Source } from "../types.js";
import { useRagChatContext } from "./context.js";
import { Icon } from "./Icon.js";
import { strings } from "./strings.js";

const SWIPE_CLOSE_PX = 80;

/** The passage with every highlight range wrapped in <mark>. Ranges are already sorted and merged. */
function Passage({ source }: { source: Source }) {
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const [start, end] of source.highlights ?? []) {
    if (start > cursor) parts.push(source.passage.slice(cursor, start));
    parts.push(
      <mark key={start} className="rc-mark">
        {source.passage.slice(start, end)}
      </mark>,
    );
    cursor = end;
  }
  parts.push(source.passage.slice(cursor));
  return <p className="rc-paper">{parts}</p>;
}

/**
 * The open source, in a native modal <dialog>: a side panel on wide screens, a bottom sheet on
 * narrow ones (CSS only). The browser supplies the focus trap, the inert page and Esc.
 */
export function SourcePanel() {
  const { activeSource, closeSource, openSource, messages, returnFocusRef, inputRef } = useRagChatContext();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  const dragStart = useRef<number | null>(null);
  const active = useRef(activeSource);
  useLayoutEffect(() => {
    active.current = activeSource;
  }, [activeSource]);

  // activeSource is a new object on every streamed token; only a change of source may move focus.
  const openKey = activeSource ? `${activeSource.messageId}:${activeSource.index}:${activeSource.occurrence ?? ""}` : null;
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (openKey && !dialog.open) dialog.showModal();
    if (!openKey && dialog.open) dialog.close();
    if (openKey) headingRef.current?.focus();
  }, [openKey]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onCancel = (event: Event) => {
      event.preventDefault(); // close through state, so every path ends the same way
      closeSource();
    };
    const onClose = () => {
      if (active.current) closeSource();
      const back = returnFocusRef.current;
      returnFocusRef.current = null;
      (back?.isConnected ? back : inputRef.current)?.focus();
    };
    dialog.addEventListener("cancel", onCancel);
    dialog.addEventListener("close", onClose);
    return () => {
      dialog.removeEventListener("cancel", onCancel);
      dialog.removeEventListener("close", onClose);
    };
  }, [closeSource, returnFocusRef, inputRef]);

  const message = messages.find((m): m is AssistantMessage => m.id === activeSource?.messageId && m.role === "assistant");
  const source = activeSource?.source;
  const href = source?.url ? safeHref(source.url) : undefined;
  const count = message && activeSource ? (citedChips(message).find((c) => c.sourceIndex === activeSource.index)?.count ?? 0) : 0;

  return (
    <dialog
      ref={dialogRef}
      className="rc-panel rc-glass"
      aria-labelledby={headingId}
      onClick={(e) => {
        if (e.target === e.currentTarget) closeSource(); // the backdrop
      }}
    >
      {message && source && activeSource && (
        <div className="rc-panel-inner">
          <div
            className="rc-handle"
            aria-hidden="true"
            onPointerDown={(e) => {
              dragStart.current = e.clientY;
              e.currentTarget.setPointerCapture?.(e.pointerId);
            }}
            onPointerUp={(e) => {
              if (dragStart.current !== null && e.clientY - dragStart.current > SWIPE_CLOSE_PX) closeSource();
              dragStart.current = null;
            }}
            onPointerCancel={() => {
              dragStart.current = null;
            }}
          />
          <header className="rc-panel-head">
            <div>
              <h2 id={headingId} ref={headingRef} tabIndex={-1} className="rc-panel-title">
                {source.title}
              </h2>
              <p className="rc-quiet">
                {strings.sourceOf(activeSource.index + 1, message.sources.length)}
                {source.page !== undefined && ` · ${strings.page(source.page)}`}
              </p>
              {count > 1 && <p className="rc-quiet">{strings.citedTimes(count)}</p>}
            </div>
            <button type="button" className="rc-button rc-icon-button" aria-label={strings.close} onClick={closeSource}>
              <Icon name="close" />
            </button>
          </header>
          <div className="rc-panel-body">
            <Passage source={source} />
          </div>
          <footer className="rc-panel-foot">
            <ul className="rc-switcher" aria-label={strings.sources}>
              {message.sources.map((s, i) => (
                <li key={s.id}>
                  <button
                    type="button"
                    className="rc-switch"
                    aria-label={strings.sourceNamed(i + 1, s.title)}
                    aria-current={i === activeSource.index ? "true" : undefined}
                    onClick={() => openSource(message.id, i)}
                  >
                    {i + 1}
                  </button>
                </li>
              ))}
            </ul>
            {href && (
              <a className="rc-button" href={href} target="_blank" rel="noreferrer">
                {strings.openPage(source.page)}
              </a>
            )}
          </footer>
        </div>
      )}
    </dialog>
  );
}
