// Encodes the PNG frames from e2e/demo-gif.spec.ts into docs/demo.gif (each file name ends in its delay in ms).
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import gifenc from "gifenc";
const { GIFEncoder, applyPalette, quantize } = gifenc;
import { PNG } from "pngjs";

const dir = new URL("../test-results/gif-frames/", import.meta.url);
const out = new URL("../../../docs/demo.gif", import.meta.url);
const WIDTH = 800;

/** Nearest-neighbour would alias text; average each block of source pixels instead (box filter). */
function scale(png, width) {
  const ratio = png.width / width;
  const height = Math.round(png.height / ratio);
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = 0, g = 0, b = 0, count = 0;
      for (let sy = Math.floor(y * ratio); sy < Math.max(Math.floor((y + 1) * ratio), Math.floor(y * ratio) + 1); sy++) {
        for (let sx = Math.floor(x * ratio); sx < Math.max(Math.floor((x + 1) * ratio), Math.floor(x * ratio) + 1); sx++) {
          const i = (sy * png.width + sx) * 4;
          r += png.data[i]; g += png.data[i + 1]; b += png.data[i + 2];
          count++;
        }
      }
      const o = (y * width + x) * 4;
      data[o] = r / count; data[o + 1] = g / count; data[o + 2] = b / count; data[o + 3] = 255;
    }
  }
  return { data, width, height };
}

const files = readdirSync(dir).filter((f) => f.endsWith(".png")).sort();
if (!files.length) throw new Error("no frames: run DEMO_GIF=1 pnpm --filter demo e2e demo-gif first");
const frames = files.map((file) => ({ delay: Number(file.match(/-(\d+)\.png$/)[1]), ...scale(PNG.sync.read(readFileSync(new URL(file, dir))), WIDTH) }));

// One palette for the whole GIF (from the first, a middle and the last frames), with the last slot
// kept for "transparent": a pixel that didn't change since the previous frame isn't stored again.
const sample = [frames[0], frames[Math.floor(frames.length / 2)], frames[frames.length - 2], frames[frames.length - 1]];
const joined = new Uint8Array(sample.reduce((n, f) => n + f.data.length, 0));
sample.reduce((offset, f) => (joined.set(f.data, offset), offset + f.data.length), 0);
const palette = quantize(joined, 255);
const TRANSPARENT = palette.length;
palette.push([0, 0, 0]);

const gif = GIFEncoder();
let previous = null;
for (const frame of frames) {
  const index = applyPalette(frame.data, palette.slice(0, TRANSPARENT));
  const stored = previous ? index.map((v, i) => (v === previous[i] ? TRANSPARENT : v)) : index;
  gif.writeFrame(stored, frame.width, frame.height, {
    palette,
    delay: frame.delay,
    ...(previous ? { transparent: true, transparentIndex: TRANSPARENT, dispose: 1 } : {}),
  });
  previous = index;
}
gif.finish();
writeFileSync(out, gif.bytes());
console.log(`docs/demo.gif: ${files.length} frames, ${(statSync(out).size / 1e6).toFixed(2)} MB`);
