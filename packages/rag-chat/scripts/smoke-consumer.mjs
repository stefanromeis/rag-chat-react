// Installs the package the way users do (from the packed tarball, or from npm with SMOKE_FROM=registry)
// into fresh React 18 and React 19 projects, then imports every entry point and renders <RagChat> on the server.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const here = new URL("..", import.meta.url);
const { name, version } = JSON.parse(readFileSync(new URL("package.json", here), "utf8"));
const root = mkdtempSync(join(tmpdir(), "rag-chat-smoke-"));
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

let spec;
if (process.env.SMOKE_FROM === "registry") {
  spec = `${name}@${version}`;
} else {
  const [packed] = JSON.parse(run("npm", ["pack", "--json", "--pack-destination", root], here));
  spec = join(root, packed.filename);
}

const check = `
import { createElement } from "react";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const fail = (msg) => { console.error(msg); process.exit(1); };
const core = await import("${name}/core").catch((e) => fail("${name}/core: " + e.message));
for (const fn of ["parseSse", "decodeEvent", "createFetchTransport"]) if (typeof core[fn] !== "function") fail("${name}/core lacks " + fn);
const mock = await import("${name}/mock").catch((e) => fail("${name}/mock: " + e.message));
if (typeof mock.createMockFetch !== "function") fail("${name}/mock lacks createMockFetch");
const { RagChat } = await import("${name}").catch((e) => fail("${name}: " + e.message));
const { renderToString } = await import("react-dom/server");
const html = renderToString(createElement(RagChat, { endpoint: "/x" }));
if (!html.includes("rc-root")) fail("renderToString(<RagChat>) has no rc-root");
const css = fileURLToPath(import.meta.resolve("${name}/styles.css"));
if (!existsSync(css) || !readFileSync(css, "utf8").includes("--rc-glass-bg")) fail("${name}/styles.css is missing or empty");
`;

const failed = [];
for (const react of ["18", "19"]) {
  const dir = join(root, `react${react}`);
  run("mkdir", ["-p", dir]);
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "consumer", private: true, type: "module" }));
  writeFileSync(join(dir, "check.mjs"), check);
  try {
    run("npm", ["install", spec, `react@${react}`, `react-dom@${react}`, "--no-audit", "--no-fund", "--loglevel=error"], dir);
    run("node", ["check.mjs"], dir);
  } catch (error) {
    failed.push(`react ${react}: ${(error.stderr || error.message).trim().split("\n").slice(-3).join(" | ")}`);
  }
}
rmSync(root, { recursive: true, force: true });

if (failed.length) {
  console.error("smoke failed:\n- " + failed.join("\n- "));
  process.exit(1);
}
console.log(`smoke OK (react 18, react 19; from ${process.env.SMOKE_FROM === "registry" ? "npm" : "tarball"})`);
