import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  formatForCopy,
  getPhase,
  parseCitations,
  useRagChat,
  type ActiveSource,
  type AssistantMessage,
} from "@stefanromeis/rag-chat";
import { createMockFetch, scenarioNames, type ScenarioName } from "@stefanromeis/rag-chat/mock";

import "../headless.css";

export const meta = () => [{ title: "RAG Chat — Headless example" }];

/** Headless example: bare markup over useRagChat, for teams that build their own UI. Every state can be reached on purpose. */
export default function Headless() {
  const [scenario, setScenario] = useState<ScenarioName>("answer");
  const [question, setQuestion] = useState("");
  const mockFetch = useMemo(() => createMockFetch({ scenario }), [scenario]);
  const chat = useRagChat({ endpoint: "/api/ask", fetch: mockFetch });

  const last = chat.messages.at(-1);
  const idle = chat.status === "idle";
  const canRetry = idle && last?.role === "assistant" && ["error", "no_answer", "stopped"].includes(last.status);
  const canEdit = idle && last?.role === "assistant";

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!question.trim() || !idle) return;
    chat.ask(question);
    setQuestion("");
  }

  return (
    <div className="headless layout">
      <main>
        <h1>Headless example</h1>
        <div className="toolbar">
          <label>
            Scenario{" "}
            <select aria-label="Scenario" value={scenario} onChange={(e) => setScenario(e.target.value as ScenarioName)}>
              {scenarioNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <span className="meta">status: {chat.status}</span>
        </div>

        <form className="composer" onSubmit={onSubmit}>
          <input aria-label="Question" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask about the FX-8 manuals…" />
          <button type="submit" disabled={!idle}>
            Ask
          </button>
          <button type="button" onClick={chat.stop} disabled={idle}>
            Stop
          </button>
          <button type="button" onClick={chat.retry} disabled={!canRetry}>
            Retry
          </button>
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => {
              const previous = chat.editLast();
              if (previous !== null) setQuestion(previous);
            }}
          >
            Edit
          </button>
        </form>

        <div role="log" aria-label="Conversation">
          {chat.messages.map((m) =>
            m.role === "user" ? (
              <p key={m.id} className="user">
                {m.content}
              </p>
            ) : (
              <Answer key={m.id} message={m} onCite={chat.openSource} />
            ),
          )}
        </div>
      </main>

      <SourcePanel active={chat.activeSource} onClose={chat.closeSource} />
    </div>
  );
}

function Answer({
  message,
  onCite,
}: {
  message: AssistantMessage;
  onCite: (messageId: string, index: number, occurrence?: number) => void;
}) {
  const [copied, setCopied] = useState(false);
  const parts = parseCitations(message.content, message.sources.length, { streaming: message.status === "streaming" });

  return (
    <article data-status={message.status} data-phase={getPhase(message)}>
      <p className="meta">
        {getPhase(message)}
        {message.sources.length > 0 && ` · ${message.sources.length} passages`}
      </p>
      <p>
        {parts.map((part, i) =>
          part.type === "text" ? (
            <span key={i}>{part.text}</span>
          ) : (
            <button key={i} type="button" className="cite" onClick={() => onCite(message.id, part.sourceIndex, part.occurrence)}>
              [{part.n}]
            </button>
          ),
        )}
      </p>
      {message.status === "no_answer" && (
        <p>
          <strong>Not found in your documents.</strong> {message.noAnswerReason}
        </p>
      )}
      {message.error && (
        <p role="alert">
          {message.error.kind}: {message.error.message} {message.error.retryable ? "(retryable)" : "(not retryable)"}
        </p>
      )}
      {message.sources.length > 0 && (
        <ol className="meta">
          {message.sources.map((s, i) => (
            <li key={s.id}>
              <button type="button" onClick={() => onCite(message.id, i)}>
                Source {i + 1}: {s.title}
              </button>{" "}
              {s.page !== undefined && `p. ${s.page}`} {s.score !== undefined && `· score ${s.score.toFixed(2)}`}
            </li>
          ))}
        </ol>
      )}
      {message.status !== "streaming" && message.content && (
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(formatForCopy(message));
            setCopied(true);
          }}
        >
          Copy
        </button>
      )}
      {copied && (
        <span role="status" className="meta">
          {" "}
          Copied with source list
        </span>
      )}
    </article>
  );
}

function SourcePanel({ active, onClose }: { active: ActiveSource | null; onClose: () => void }) {
  return (
    <aside aria-label="Source">
      <h2>Source</h2>
      {!active ? (
        <p className="meta">No source open. Click a citation.</p>
      ) : (
        <>
          <p>
            <strong>{active.source.title}</strong>
            {active.source.page !== undefined && `, p. ${active.source.page}`}
          </p>
          <p className="meta">
            source {active.index + 1}
            {active.occurrence !== undefined && ` · occurrence ${active.occurrence + 1}`}
          </p>
          <p>{highlight(active.source.passage, active.source.highlights ?? [])}</p>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </>
      )}
    </aside>
  );
}

function highlight(passage: string, ranges: Array<[number, number]>): ReactNode[] {
  const out: ReactNode[] = [];
  let cursor = 0;
  ranges.forEach(([start, end], i) => {
    if (start > cursor) out.push(passage.slice(cursor, start));
    out.push(<mark key={i}>{passage.slice(start, end)}</mark>);
    cursor = end;
  });
  if (cursor < passage.length) out.push(passage.slice(cursor));
  return out;
}
