import "@fontsource-variable/geist";
import "@fontsource-variable/source-serif-4";
import "@stefanromeis/rag-chat/styles.css";
import "../playground.css";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { RagChat, type Theme } from "@stefanromeis/rag-chat";
import { createMockFetch, scenarioNames, type ScenarioName } from "@stefanromeis/rag-chat/mock";

const documents = [
  { title: "Maintenance Guide FX-8, rev. 4", pages: 212 },
  { title: "Safety Manual FX-8", pages: 48 },
];

const suggestions = [
  "How do I clean the anilox roller?",
  "Which gloves do I need for cleaning fluids?",
  "How do I check the cells after cleaning?",
  "What does the warranty cover?",
];

export const meta = () => [{ title: "RAG Chat — Playground" }];

/** The ready-made <RagChat> over mock answers. Pick a scenario to reach every state on purpose. */
export default function Playground() {
  const [scenario, setScenario] = useState<ScenarioName>("answer");
  const [theme, setTheme] = useState<Theme>("system");
  const [params] = useSearchParams();
  // Browsers can't be told to "reduce transparency" from a test, so the demo also takes it from the URL.
  const transparency = params.get("transparency") === "reduce" ? "reduce" : "auto";
  const mockFetch = useMemo(() => createMockFetch({ scenario }), [scenario]);

  return (
    <div className="pg" data-theme={theme}>
      <div className="pg-backdrop" aria-hidden="true">
        <span className="pg-screen pg-cyan" />
        <span className="pg-screen pg-magenta" />
        <span className="pg-screen pg-yellow" />
      </div>
      <header className="pg-toolbar">
        <strong className="pg-brand">RAG Chat</strong>
        <label className="pg-field">
          <span>Scenario</span>
          <select aria-label="Scenario" value={scenario} onChange={(e) => setScenario(e.target.value as ScenarioName)}>
            {scenarioNames.map((name) => (
              <option key={name} value={name}>
                {name.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </label>
        <label className="pg-field">
          <span>Theme</span>
          <select aria-label="Theme" value={theme} onChange={(e) => setTheme(e.target.value as Theme)}>
            <option value="system">system</option>
            <option value="light">light</option>
            <option value="dark">dark</option>
          </select>
        </label>
        <Link className="pg-link" to="/live">
          Live demo
        </Link>
        <Link className="pg-link" to="/headless">
          Headless example
        </Link>
      </header>
      <main className="pg-main">
        <RagChat
          endpoint="/api/ask"
          fetch={mockFetch}
          theme={theme}
          transparency={transparency}
          documents={documents}
          suggestions={suggestions}
        />
      </main>
    </div>
  );
}
