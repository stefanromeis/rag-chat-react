import type { ReactNode } from "react";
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
  return (
    <div
      className={className ? `rc-root ${className}` : "rc-root"}
      data-theme={theme}
      data-transparency={transparency}
      data-source-open={chat.activeSource ? "" : undefined}
    >
      <RagChatProvider chat={chat}>
        <Sheet placeholder={placeholder} emptyState={emptyState} documents={documents} suggestions={suggestions} />
        <SourcePanel />
      </RagChatProvider>
    </div>
  );
}
