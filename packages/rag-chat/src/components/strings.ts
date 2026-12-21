/** All user-facing English copy in one place, so translation can come later without touching components. */
export const strings = {
  conversation: "Conversation",
  question: "Question",
  placeholder: "Ask about your documents…",
  ask: "Ask",
  stop: "Stop",
  searching: "Searching your documents…",
  writingFrom: (passages: number, documents: number) =>
    `Writing from ${passages} ${passages === 1 ? "passage" : "passages"} in ${documents} ${documents === 1 ? "document" : "documents"}`,
  announceDone: "Answer ready: ",
  notFoundHeading: "Not found in your documents",
  stoppedLine: "You stopped this answer. The text above is incomplete.",
  source: (n: number) => `Source ${n}`,
};
