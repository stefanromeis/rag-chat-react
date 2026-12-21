import type { ReactNode } from "react";
import { useRagChatContext } from "./context.js";

/** A button that opens a source and remembers itself as the place focus returns to. */
export function SourceButton({
  messageId,
  index,
  occurrence,
  className,
  label,
  children,
}: {
  messageId: string;
  index: number;
  occurrence?: number;
  className: string;
  label?: string;
  children: ReactNode;
}) {
  const { openSource, activeSource, returnFocusRef } = useRagChatContext();
  const pressed =
    activeSource?.messageId === messageId &&
    activeSource.index === index &&
    (occurrence === undefined || activeSource.occurrence === occurrence);
  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      aria-pressed={pressed}
      onClick={(e) => {
        returnFocusRef.current = e.currentTarget;
        openSource(messageId, index, occurrence);
      }}
    >
      {children}
    </button>
  );
}
