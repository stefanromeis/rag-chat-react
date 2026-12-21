import { createContext, useContext, useMemo, useRef, useState, type MutableRefObject, type ReactNode, type RefObject } from "react";
import type { UseRagChatResult } from "../chat/useRagChat.js";

export type RagChatContextValue = UseRagChatResult & {
  draft: string;
  setDraft(value: string): void;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  /** The element that opened the source panel; focus returns here when it closes. */
  returnFocusRef: MutableRefObject<HTMLElement | null>;
};

const RagChatContext = createContext<RagChatContextValue | null>(null);
/** @internal For parts that work both inside and outside a provider. */
export const RagChatContextObject = RagChatContext;

/** Shares one useRagChat result with every part, so headless users can arrange the parts themselves. */
export function RagChatProvider({ chat, children }: { chat: UseRagChatResult; children: ReactNode }) {
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const value = useMemo(() => ({ ...chat, draft, setDraft, inputRef, returnFocusRef }), [chat, draft]);
  return <RagChatContext.Provider value={value}>{children}</RagChatContext.Provider>;
}

export function useRagChatContext(): RagChatContextValue {
  const value = useContext(RagChatContext);
  if (!value) throw new Error("useRagChatContext must be used inside <RagChat> or <RagChatProvider>");
  return value;
}
