import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relative URLs: the build works at a domain root or in a subfolder
  base: "./",
  build: {
    target: "es2022",
    // Rapier's WASM is inlined in its JS, so that one chunk is large on purpose
    chunkSizeWarningLimit: 2600,
    rollupOptions: {
      output: {
        manualChunks: (id: string) =>
          id.includes("rapier") ? "rapier" : id.includes("node_modules/three") ? "three" : undefined,
      },
    },
  },
  test: { include: ["test/**/*.test.ts"] },
});
