import { defineConfig } from "vitest/config";
import dts from "vite-plugin-dts";

export default defineConfig({
  plugins: [dts({ include: ["src"], exclude: ["test"] })],
  build: {
    lib: {
      entry: { index: "src/index.ts", mock: "src/mock/index.ts" },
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
  },
});
