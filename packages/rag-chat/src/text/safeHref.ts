/** Only http(s) and relative URLs may become links; javascript:, data: and the rest are dropped. */
export function safeHref(url: string): string | undefined {
  try {
    const { protocol } = new URL(url, "http://relative.invalid/");
    return protocol === "http:" || protocol === "https:" ? url : undefined;
  } catch {
    return undefined;
  }
}
