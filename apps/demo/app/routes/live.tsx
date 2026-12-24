import "@fontsource-variable/geist";
import "@fontsource-variable/source-serif-4";
import "@stefanromeis/rag-chat/styles.css";
import "../playground.css";
import { useState } from "react";
import { Link } from "react-router";
import { RagChat, type Theme } from "@stefanromeis/rag-chat";

// The public Supabase Edge Function. Not a secret: it has its own quotas and no key.
const endpoint =
  (import.meta.env.VITE_API_URL as string | undefined) ?? "https://emvtwwqcywwfptmdlhzq.supabase.co/functions/v1/ask";

const documents = [
  { title: "Maintenance Guide FX-8, rev. 4", pages: 10 },
  { title: "Safety Manual FX-8", pages: 6 },
  { title: "Spare Parts List FX-8", pages: 4 },
];

const suggestions = [
  "How do I clean the anilox roller?",
  "What protective gear do I need when cleaning?",
  "How do I change the doctor blade?",
  "Can I use a steel brush on the anilox?",
];

export const meta = () => [{ title: "RAG Chat — Live demo" }];

/** The ready-made <RagChat> on the real backend: retrieval over the FX-8 manuals, answers by Gemini. */
export default function Live() {
  const [theme, setTheme] = useState<Theme>("system");

  return (
    <div className="pg" data-theme={theme}>
      <div className="pg-backdrop" aria-hidden="true">
        <span className="pg-screen pg-cyan" />
        <span className="pg-screen pg-magenta" />
        <span className="pg-screen pg-yellow" />
      </div>
      <header className="pg-toolbar">
        <strong className="pg-brand">RAG Chat · Live</strong>
        <label className="pg-field">
          <span>Theme</span>
          <select aria-label="Theme" value={theme} onChange={(e) => setTheme(e.target.value as Theme)}>
            <option value="system">system</option>
            <option value="light">light</option>
            <option value="dark">dark</option>
          </select>
        </label>
        <Link className="pg-link" to="/playground">
          Playground
        </Link>
      </header>
      <p className="pg-notice">
        Live answers from the fictional FX-8 manuals, written by Gemini (free tier). Questions are sent to Google and
        may be used to improve its products.
      </p>
      <main className="pg-main">
        <RagChat endpoint={endpoint} theme={theme} documents={documents} suggestions={suggestions} />
      </main>
    </div>
  );
}
