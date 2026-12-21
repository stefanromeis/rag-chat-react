// Fails the build when the published entries lose what Next.js and React Router rely on.
import { readFileSync } from "node:fs";

const problems = [];
const index = readFileSync(new URL("../dist/index.js", import.meta.url), "utf8");
const mock = readFileSync(new URL("../dist/mock.js", import.meta.url), "utf8");

if (!index.startsWith('"use client";')) problems.push('dist/index.js must start with "use client";');
if (mock.includes('"use client"')) problems.push('dist/mock.js must not contain "use client"');
if (/from\s*["']react["']/.test(mock)) problems.push("dist/mock.js must not import react");

if (problems.length) {
  console.error("check-dist failed:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log("check-dist OK");
