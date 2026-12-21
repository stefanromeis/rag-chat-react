import { safeHref } from "../src/text/safeHref";

describe("safeHref", () => {
  it.each([
    ["https://example.com/a.pdf#page=3", "https://example.com/a.pdf#page=3"],
    ["http://example.com", "http://example.com"],
    ["/docs/a.pdf", "/docs/a.pdf"],
    ["docs/a.pdf", "docs/a.pdf"],
  ])("keeps %s", (url, expected) => expect(safeHref(url)).toBe(expected));

  it.each(["javascript:alert(1)", " JavaScript:alert(1)", "java\tscript:alert(1)", "data:text/html,<script>x</script>", "vbscript:x", "mailto:a@b.c"])(
    "drops %s",
    (url) => expect(safeHref(url)).toBeUndefined(),
  );
});
