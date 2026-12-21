import type { Range, Source } from "../types.js";

export type ScenarioName = "answer" | "no_answer" | "error_retryable" | "error_fatal" | "http_500" | "cut_off" | "slow";

export const scenarioNames: readonly ScenarioName[] = [
  "answer",
  "no_answer",
  "error_retryable",
  "error_fatal",
  "http_500",
  "cut_off",
  "slow",
];

/** Ranges are found with indexOf, so they are UTF-16 offsets by construction. */
function rangesOf(passage: string, ...quotes: string[]): Range[] {
  return quotes.map((quote) => {
    const start = passage.indexOf(quote);
    if (start === -1) throw new Error(`Fixture quote not found: ${quote}`);
    return [start, start + quote.length];
  });
}

function source(fields: Omit<Source, "highlights">, ...quotes: string[]): Source {
  return quotes.length ? { ...fields, highlights: rangesOf(fields.passage, ...quotes) } : fields;
}

export const answerSources: Source[] = [
  source(
    {
      id: "fx8-maint-41-2",
      documentId: "fx8-maintenance",
      title: "Maintenance Guide FX-8, rev. 4",
      page: 41,
      score: 0.91,
      passage:
        "Anilox rollers must be cleaned after every shift. 🛑 Stop the press and lock out the drive before cleaning. " +
        "Use a soft brass or nylon brush with the approved cleaning fluid. " +
        "Never use a steel brush: it scores the ceramic surface and ruins the cell structure.",
    },
    "Use a soft brass or nylon brush with the approved cleaning fluid.",
    "Never use a steel brush: it scores the ceramic surface and ruins the cell structure.",
  ),
  source(
    {
      id: "fx8-maint-42-1",
      documentId: "fx8-maintenance",
      title: "Maintenance Guide FX-8, rev. 4",
      page: 42,
      score: 0.78,
      passage:
        "After cleaning, inspect the cells under the 200x loupe. " +
        "Plugged cells show as dark spots; repeat the cleaning cycle if more than 5% of cells are plugged.",
    },
    "After cleaning, inspect the cells under the 200x loupe.",
  ),
  source(
    {
      id: "fx8-safety-12-3",
      documentId: "fx8-safety",
      title: "Safety Manual FX-8",
      page: 12,
      score: 0.74,
      url: "https://example.com/manuals/fx8-safety.pdf#page=12",
      passage:
        "Wear nitrile gloves and eye protection when handling cleaning fluids. Ventilate the area for at least 10 minutes.",
    },
    "Wear nitrile gloves and eye protection when handling cleaning fluids.",
  ),
];

export const answerText =
  "Stop the press and lock out the drive, then clean the anilox roller with a soft brass or nylon brush " +
  "and the approved cleaning fluid [1]. Never use a steel brush: it scores the ceramic surface [1]. " +
  "Wear nitrile gloves and eye protection while you work [3].";

export const noAnswerSources: Source[] = [
  {
    id: "fx8-ink-07-1",
    documentId: "fx8-maintenance",
    title: "Maintenance Guide FX-8, rev. 4",
    page: 7,
    score: 0.31,
    passage: "The inking unit consists of the chamber doctor blade, the anilox roller and the plate cylinder.",
  },
  {
    id: "fx8-parts-88-4",
    documentId: "fx8-parts",
    title: "Spare Parts List FX-8",
    page: 88,
    score: 0.27,
    passage: "Order numbers for doctor blades, end seals and anilox sleeves are listed in table 12.",
  },
  {
    id: "fx8-safety-03-1",
    documentId: "fx8-safety",
    title: "Safety Manual FX-8",
    page: 3,
    score: 0.22,
    passage: "Only trained operators may run the press. Keep this manual next to the machine.",
  },
];

/** Splits text into word tokens that keep their trailing space, like a model stream. */
export function tokenize(text: string): string[] {
  return text.match(/\S+\s*/g) ?? [];
}
