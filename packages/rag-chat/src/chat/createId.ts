let counter = 0;

/** Page-unique ids. Avoids crypto.randomUUID(), which is missing on plain-http non-localhost origins. */
export function createId(prefix: "u" | "a"): string {
  counter += 1;
  return `rc-${prefix}-${counter}`;
}
