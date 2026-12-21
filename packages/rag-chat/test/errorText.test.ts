import { errorText } from "../src/text/errorText";

describe("errorText", () => {
  it("explains each kind in plain words", () => {
    expect(errorText({ kind: "http", message: "Request failed (502)", retryable: true, code: "502" })).toEqual({
      title: "The server had a problem",
      body: "It answered with an error (502).",
    });
    expect(errorText({ kind: "network", message: "Network error", retryable: true })).toEqual({
      title: "Couldn't reach the server",
      body: "Check your connection and try again.",
    });
    expect(errorText({ kind: "cut_off", message: "The answer was cut off.", retryable: true }).title).toBe(
      "The answer was cut off",
    );
    expect(errorText({ kind: "protocol", message: "x", retryable: false }).title).toBe("Unexpected response");
  });

  it("uses the backend's own text for server errors", () => {
    expect(errorText({ kind: "server", message: "The model timed out.", retryable: true })).toEqual({
      title: "Something went wrong",
      body: "The model timed out.",
    });
  });

  it("handles an http error without a code", () => {
    expect(errorText({ kind: "http", message: "x", retryable: false }).body).toBe("It answered with an error.");
  });
});
