import { fileURLToPath } from "node:url";
import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";

const pkgSrc = (file: string) => fileURLToPath(new URL(`../../packages/rag-chat/src/${file}`, import.meta.url));

export default defineConfig(({ command }) => ({
  plugins: [reactRouter()],
  // In dev, read the package from source so changes hot-reload. Builds use the package's dist.
  resolve:
    command === "serve"
      ? {
          alias: [
            { find: /^@stefanromeis\/rag-chat\/mock$/, replacement: pkgSrc("mock/index.ts") },
            { find: /^@stefanromeis\/rag-chat\/styles\.css$/, replacement: pkgSrc("styles/rag-chat.css") },
            { find: /^@stefanromeis\/rag-chat$/, replacement: pkgSrc("index.ts") },
          ],
        }
      : {},
}));
