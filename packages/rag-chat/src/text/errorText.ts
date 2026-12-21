import type { AssistantMessage } from "../types.js";

/** Plain-language copy for an error, by kind. Backend (server) messages are user-facing by contract. */
export function errorText(error: NonNullable<AssistantMessage["error"]>): { title: string; body: string } {
  switch (error.kind) {
    case "network":
      return { title: "Couldn't reach the server", body: "Check your connection and try again." };
    case "http":
      return {
        title: "The server had a problem",
        body: error.code ? `It answered with an error (${error.code}).` : "It answered with an error.",
      };
    case "server":
      return { title: "Something went wrong", body: error.message };
    case "cut_off":
      return { title: "The answer was cut off", body: "The connection closed before the answer finished." };
    case "protocol":
      return { title: "Unexpected response", body: "The server sent something this chat can't read." };
  }
}
