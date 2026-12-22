import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Test against the package source, as the demo does, so the API needs no package build first.
    alias: { "@stefanromeis/rag-chat/core": fileURLToPath(new URL("../../packages/rag-chat/src/core.ts", import.meta.url)) },
  },
  test: { globals: true, environment: "node" },
});
