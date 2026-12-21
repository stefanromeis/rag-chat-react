import { useEffect, useRef } from "react";
import { Announcer } from "./Announcer.js";
import { useRagChatContext } from "./context.js";
import { Message } from "./Message.js";
import { strings } from "./strings.js";

const STICK_DISTANCE = 80;

/** The conversation. Follows new content unless the reader has scrolled up. */
export function MessageList() {
  const { messages } = useRagChatContext();
  const ref = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  useEffect(() => {
    const el = ref.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  return (
    <>
      <div
        ref={ref}
        className="rc-log"
        role="log"
        aria-live="off"
        aria-label={strings.conversation}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_DISTANCE;
        }}
      >
        {messages.map((m, i) => (
          <Message key={m.id} message={m} isLast={i === messages.length - 1} />
        ))}
      </div>
      <Announcer messages={messages} />
    </>
  );
}
