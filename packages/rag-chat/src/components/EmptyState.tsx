import { strings } from "./strings.js";
import { Suggestions } from "./Suggestions.js";

const MAX_SUGGESTIONS = 4;

/** The first screen: what this chat knows about, and a few questions to start with. */
export function EmptyState({
  documents = [],
  suggestions = [],
  heading = strings.emptyHeading,
}: {
  documents?: Array<{ title: string; pages?: number }>;
  suggestions?: string[];
  heading?: string;
}) {
  return (
    <div className="rc-empty">
      <h2 className="rc-empty-title">{heading}</h2>
      <p className="rc-quiet">{strings.emptyIntro}</p>
      {documents.length > 0 && (
        <ul className="rc-docs" aria-label={strings.yourDocuments}>
          {documents.map((doc) => (
            <li key={doc.title} className="rc-doc">
              <span className="rc-doc-title">{doc.title}</span>
              {doc.pages !== undefined && <span className="rc-chip-page">{strings.pages(doc.pages)}</span>}
            </li>
          ))}
        </ul>
      )}
      <Suggestions items={suggestions.slice(0, MAX_SUGGESTIONS)} />
    </div>
  );
}
