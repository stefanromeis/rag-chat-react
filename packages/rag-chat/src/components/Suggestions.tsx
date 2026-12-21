import { useRagChatContext } from "./context.js";
import { strings } from "./strings.js";

/** Suggested questions; clicking one asks it. Works in any layout inside a provider. */
export function Suggestions({ items }: { items: string[] }) {
  const { ask, status, inputRef } = useRagChatContext();
  if (items.length === 0) return null;
  return (
    <ul className="rc-suggestions" aria-label={strings.tryAsking}>
      {items.map((item) => (
        <li key={item}>
          <button type="button" className="rc-suggestion" disabled={status === "streaming"} onClick={() => {
              ask(item);
              inputRef.current?.focus(); // the suggestions disappear with the first question
            }}>
            {item}
          </button>
        </li>
      ))}
    </ul>
  );
}
