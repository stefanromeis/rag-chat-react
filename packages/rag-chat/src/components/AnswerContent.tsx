import { Fragment, useContext, type ReactNode } from "react";
import { Citation } from "./Citation.js";
import { RagChatContextObject } from "./context.js";
import { parseMarkdown, type Block, type Inline } from "../text/parseMarkdown.js";
import type { AssistantMessage } from "../types.js";

type CiteRenderer = (cite: Extract<Inline, { type: "cite" }>, key: string) => ReactNode;

/** Without a chat around it (static rendering), a citation is a plain, inert tag. */
const plainCite: CiteRenderer = (cite, key) => (
  <button key={key} type="button" className="rc-cite" aria-label={`Source ${cite.n}`}>
    {cite.n}
  </button>
);

function withBreaks(text: string, key: string): ReactNode {
  const lines = text.split("\n");
  return lines.map((line, i) => (
    <Fragment key={`${key}-${i}`}>
      {i > 0 && <br />}
      {line}
    </Fragment>
  ));
}

function renderInline(nodes: Inline[], renderCite: CiteRenderer, prefix: string): ReactNode[] {
  return nodes.map((node, i) => {
    const key = `${prefix}-${i}`;
    switch (node.type) {
      case "text":
        return <Fragment key={key}>{withBreaks(node.text, key)}</Fragment>;
      case "strong":
        return <strong key={key}>{renderInline(node.children, renderCite, key)}</strong>;
      case "em":
        return <em key={key}>{renderInline(node.children, renderCite, key)}</em>;
      case "code":
        return <code key={key}>{node.text}</code>;
      case "cite":
        return renderCite(node, key);
    }
  });
}

function renderBlock(block: Block, i: number, renderCite: CiteRenderer): ReactNode {
  const key = `b${i}`;
  switch (block.type) {
    case "paragraph":
      return <p key={key}>{renderInline(block.children, renderCite, key)}</p>;
    case "heading":
      return (
        <p key={key} role="heading" aria-level={3} className="rc-answer-heading">
          {renderInline(block.children, renderCite, key)}
        </p>
      );
    case "list": {
      const List = block.ordered ? "ol" : "ul";
      return (
        <List key={key} start={block.type === "list" && block.ordered ? block.start : undefined}>
          {block.items.map((item, j) => (
            <li key={j}>{renderInline(item, renderCite, `${key}-${j}`)}</li>
          ))}
        </List>
      );
    }
  }
}

/** Renders an answer's text: the small markdown subset plus citation tags. React elements only, never raw HTML. */
export function AnswerContent({
  message,
  renderCite,
  dim = false,
}: {
  message: AssistantMessage;
  renderCite?: CiteRenderer;
  dim?: boolean;
}) {
  const inChat = useContext(RagChatContextObject) !== null;
  const blocks = parseMarkdown(message.content, message.sources.length, { streaming: message.status === "streaming" });
  if (blocks.length === 0) return null;
  const cite: CiteRenderer =
    renderCite ??
    (inChat
      ? (c, key) => (
          <Citation
            key={key}
            messageId={message.id}
            n={c.n}
            sourceIndex={c.sourceIndex}
            occurrence={c.occurrence}
            source={message.sources[c.sourceIndex]!}
          />
        )
      : plainCite);
  return (
    <div className={dim ? "rc-answer-text rc-dim" : "rc-answer-text"}>
      {blocks.map((block, i) => renderBlock(block, i, cite))}
    </div>
  );
}
