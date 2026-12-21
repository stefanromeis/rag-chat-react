// Fails the build when the published entries lose what Next.js, React Router and npm consumers rely on.
import { existsSync, readFileSync } from "node:fs";

const dist = (file) => new URL(`../dist/${file}`, import.meta.url);
const read = (file) => (existsSync(dist(file)) ? readFileSync(dist(file), "utf8") : null);
const problems = [];

const index = read("index.js");
const core = read("core.js");
const mock = read("mock.js");
const css = read("rag-chat.css");
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

if (!index?.startsWith('"use client";')) problems.push('dist/index.js must exist and start with "use client";');
for (const [name, code] of [["core.js", core], ["mock.js", mock]]) {
  if (code === null) problems.push(`dist/${name} is missing`);
  else {
    if (code.includes('"use client"')) problems.push(`dist/${name} must not contain "use client"`);
    if (/from\s*["']react["']/.test(code)) problems.push(`dist/${name} must not import react`);
  }
}
if (!css?.includes("--rc-glass-bg")) problems.push("dist/rag-chat.css must exist and define --rc-glass-bg");

for (const [key, entry] of Object.entries(pkg.exports ?? {})) {
  if (typeof entry === "object" && !entry.default) problems.push(`exports["${key}"] needs a "default" condition`);
}
for (const key of [".", "./core", "./mock", "./styles.css", "./package.json"]) {
  if (!pkg.exports?.[key]) problems.push(`exports is missing "${key}"`);
}

if (problems.length) {
  console.error("check-dist failed:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log("check-dist OK");
