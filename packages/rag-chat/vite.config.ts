import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vitest/config";
import dts from "vite-plugin-dts";

/** Ships the stylesheet as its own file (dist/rag-chat.css) instead of injecting it from JS. */
function copyStylesheet(): Plugin {
  return {
    name: "rag-chat-stylesheet",
    apply: "build",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "rag-chat.css",
        source: readFileSync(new URL("./src/styles/rag-chat.css", import.meta.url), "utf8"),
      });
    },
  };
}

export default defineConfig({
  plugins: [dts({ include: ["src"], exclude: ["test"] }), copyStylesheet()],
  build: {
    lib: {
      entry: { index: "src/index.ts", core: "src/core.ts", mock: "src/mock/index.ts" },
      formats: ["es"],
    },
    rollupOptions: {
      external: ["react", "react-dom", "react/jsx-runtime"],
      output: {
        banner: (chunk) => (chunk.name === "index" ? '"use client";' : ""),
      },
    },
    sourcemap: true,
    minify: false,
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["test/setup.ts"],
  },
});
