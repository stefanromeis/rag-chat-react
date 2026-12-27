// Fails unless the npm tarball is exactly what users should get: the built entries, README and LICENSE,
// nothing from src/, test/ or scripts/, no .env, a modest size, and a README that works on npm.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, rmSync } from "node:fs";

const here = new URL("..", import.meta.url);
// The same copy `prepack` makes, so the check reads what will be packed even if a dry run skips hooks.
for (const file of ["README.md", "LICENSE"]) {
  const source = new URL(`../../${file}`, here);
  if (existsSync(source)) copyFileSync(source, new URL(file, here));
  else rmSync(new URL(file, here), { force: true });
}

const [pack] = JSON.parse(execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], { cwd: here, encoding: "utf8" }));
const paths = pack.files.map((f) => f.path);
const problems = [];

const required = ["package.json", "README.md", "LICENSE", "dist/index.js", "dist/core.js", "dist/mock.js", "dist/rag-chat.css", "dist/index.d.ts", "dist/core.d.ts", "dist/mock/index.d.ts"];
for (const file of required) if (!paths.includes(file)) problems.push(`missing ${file}`);
// Allowlist, not a denylist: anything new in the tarball must be added here on purpose.
const ALLOWED = [
  /^(package\.json|README\.md|LICENSE|CHANGELOG\.md)$/,
  /^dist\/[\w-]+\.(js|js\.map|d\.ts|css)$/,
  /^dist\/(chat|components|mock|stream|text|transport)\/\w+\.d\.ts$/,
];
for (const path of paths) {
  const looksLikeTest = /(^|\/)(test|tests|__tests__)\/|\.test\.|\.spec\.|setup|\.env/.test(path);
  if (looksLikeTest || !ALLOWED.some((pattern) => pattern.test(path))) problems.push(`must not ship ${path}`);
}
if (pack.size >= 120_000) problems.push(`packed size ${pack.size} bytes is over 120000`);

const readmeFile = new URL("README.md", here);
const readme = existsSync(readmeFile) ? readFileSync(readmeFile, "utf8") : "";
for (const text of ["npm install @stefanromeis/rag-chat", "https://rag-chat-react.vercel.app"]) {
  if (!readme.includes(text)) problems.push(`README must mention ${text}`);
}
for (const [, target] of readme.matchAll(/\]\(\s*<?([^)\s>]+)/g)) {
  if (!target.startsWith("https://") && !target.startsWith("#")) problems.push(`README link is not absolute: ${target}`);
}
for (const [, target] of readme.matchAll(/<(?:img|a)\s[^>]*(?:src|href)="([^"]+)"/g)) {
  if (!target.startsWith("https://") && !target.startsWith("#")) problems.push(`README link is not absolute: ${target}`);
}

if (problems.length) {
  console.error("check-pack failed:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log(`check-pack OK (${paths.length} files, ${pack.size} bytes packed)`);
