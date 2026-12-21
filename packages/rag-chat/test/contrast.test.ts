// @vitest-environment node
// Axe can't see through backdrop-filter glass, so contrast is measured here from the real tokens:
// each text colour against the surface it actually sits on, glass composited over the page colour.
import { readFileSync } from "node:fs";

type RGBA = [number, number, number, number];
const css = readFileSync(new URL("../src/styles/rag-chat.css", import.meta.url), "utf8");

function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(selector + " {");
  const body = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...body.matchAll(/--rc-([\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
}
const light = tokens(":where(.rc-root)");
const dark = { ...light, ...tokens('.rc-root[data-theme="dark"]') };

function parse(value: string): RGBA {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1]!.slice(i, i + 2), 16)).concat(1) as RGBA;
  const rgba = /^rgba?\(([^)]+)\)$/.exec(value);
  if (rgba) {
    const [r, g, b, a = "1"] = rgba[1]!.split(",").map((s) => s.trim());
    return [Number(r), Number(g), Number(b), Number(a)];
  }
  throw new Error(`Unparseable colour ${value}`);
}
const over = (top: RGBA, under: RGBA): RGBA => {
  const a = top[3];
  return [0, 1, 2].map((i) => top[i]! * a + under[i]! * (1 - a)).concat(1) as RGBA;
};
const lum = ([r, g, b]: RGBA) =>
  [r, g, b]
    .map((c) => c / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
const ratio = (fg: RGBA, bg: RGBA) => {
  const solidFg = over(fg, bg);
  const [hi, lo] = [lum(solidFg), lum(bg)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

for (const [name, t] of [["light", light], ["dark", dark]] as const) {
  const c = (key: string) => parse(t[key]!);
  const page = c("bg");
  const surfaces = { glass: over(c("glass-bg"), page), solid: c("surface-solid") };

  describe(`contrast, ${name} theme`, () => {
    for (const [surfaceName, surface] of Object.entries(surfaces)) {
      const control = over(c("control-bg"), surface);
      it.each([
        ["ink on the sheet", "ink", surface, 4.5],
        ["muted text on the sheet", "muted", surface, 4.5],
        ["chip and button text", "ink", control, 4.5],
        ["chip page and badge text", "muted", control, 4.5],
        ["focus ring", "accent", surface, 3],
        ["not-found dashed outline", "dash", surface, 3],
      ])(`%s (${surfaceName})`, (_label, fg, bg, min) => {
        expect(ratio(c(fg), bg as RGBA)).toBeGreaterThanOrEqual(min);
      });
    }
    it.each([
      ["primary button", "bg", "ink"],
      ["citation tag", "cite-ink", "cite-bg"],
      ["pressed citation / current source", "on-accent", "accent"],
      ["highlighted passage", "mark-ink", "mark"],
      ["passage text", "paper-ink", "paper"],
      ["error notice", "error-ink", "error-bg"],
      ["user bubble", "user-ink", "user-bg"],
      ["input text", "ink", "input-bg"],
      ["input placeholder", "muted", "input-bg"],
    ])("%s ≥ 4.5", (_label, fg, bg) => {
      expect(ratio(c(fg), c(bg))).toBeGreaterThanOrEqual(4.5);
    });
  });
}
