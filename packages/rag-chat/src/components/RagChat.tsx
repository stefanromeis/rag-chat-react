import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useRagChat, type UseRagChatOptions } from "../chat/useRagChat.js";
import { Composer } from "./Composer.js";
import { RagChatProvider, useRagChatContext } from "./context.js";
import { EmptyState } from "./EmptyState.js";
import { MessageList } from "./MessageList.js";
import { SourcePanel } from "./SourcePanel.js";

export type Theme = "light" | "dark" | "system";

export type RagChatProps = UseRagChatOptions & {
  placeholder?: string;
  /** Default "system". */
  theme?: Theme;
  /** Replaces the default empty state. */
  emptyState?: ReactNode;
  documents?: Array<{ title: string; pages?: number }>;
  suggestions?: string[];
  /** "reduce" forces solid surfaces; "auto" (default) follows prefers-reduced-transparency. */
  transparency?: "auto" | "reduce";
  className?: string;
};

function Sheet({
  placeholder,
  emptyState,
  documents,
  suggestions,
}: Pick<RagChatProps, "placeholder" | "emptyState" | "documents" | "suggestions">) {
  const { messages } = useRagChatContext();
  return (
    <section className="rc-sheet rc-glass">
      {messages.length === 0 && (emptyState ?? <EmptyState documents={documents} suggestions={suggestions} />)}
      <MessageList />
      <Composer placeholder={placeholder} />
    </section>
  );
}

const SIDE_PANEL_MIN_VIEWPORT = 900;
const SIDE_PANEL_SPACE = 456; // 440px panel + 16px inset, fixed to the viewport's right edge
const MIN_READABLE_CHAT = 480;

/**
 * While the side panel is open, how much the chat should pad its right edge so the panel sits
 * beside the conversation instead of over it. Zero when the panel doesn't reach the chat, or when
 * making room would leave too little chat to read (then the panel simply covers it).
 */
function usePanelRoom(rootRef: React.RefObject<HTMLDivElement | null>, open: boolean): number {
  const [room, setRoom] = useState(0);
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect || window.innerWidth < SIDE_PANEL_MIN_VIEWPORT) return setRoom(0);
      const overlap = Math.ceil(rect.right - (window.innerWidth - SIDE_PANEL_SPACE));
      setRoom(overlap > 0 && rect.width - overlap >= MIN_READABLE_CHAT ? overlap : 0);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open, rootRef]);
  return open ? room : 0;
}

/** The ready-made chat: one provider plus the default layout. */
export function RagChat({
  placeholder,
  theme = "system",
  emptyState,
  documents,
  suggestions,
  transparency = "auto",
  className,
  ...options
}: RagChatProps) {
  const chat = useRagChat(options);
  const rootRef = useRef<HTMLDivElement>(null);
  const room = usePanelRoom(rootRef, chat.activeSource !== null);
  return (
    <div
      className={className ? `rc-root ${className}` : "rc-root"}
      data-theme={theme}
      data-transparency={transparency}
      data-source-open={chat.activeSource ? "" : undefined}
      ref={rootRef}
      style={room ? { paddingRight: room } : undefined}
    >
      <RagChatProvider chat={chat}>
        <Sheet placeholder={placeholder} emptyState={emptyState} documents={documents} suggestions={suggestions} />
        <SourcePanel />
      </RagChatProvider>
    </div>
  );
}
