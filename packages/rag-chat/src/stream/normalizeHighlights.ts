import type { Range } from "../types.js";

/**
 * Turns untrusted highlight ranges into safe ones: keeps only integer pairs with
 * 0 <= start < end <= passage.length (UTF-16 offsets), sorts them, and merges
 * overlapping or touching ranges.
 */
export function normalizeHighlights(passage: string, ranges: unknown): Range[] {
  if (!Array.isArray(ranges)) return [];
  const valid: Range[] = [];
  for (const r of ranges) {
    if (!Array.isArray(r) || r.length !== 2) continue;
    const [start, end] = r as unknown[];
    if (!Number.isInteger(start) || !Number.isInteger(end)) continue;
    const s = start as number;
    const e = end as number;
    if (s < 0 || e > passage.length || s >= e) continue;
    valid.push([s, e]);
  }
  valid.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Range[] = [];
  for (const range of valid) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([range[0], range[1]]);
  }
  return merged;
}
