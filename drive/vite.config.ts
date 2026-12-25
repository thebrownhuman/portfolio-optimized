import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

/**
 * Rapier's npm package carries its WebAssembly as text inside the JavaScript: a third more to
 * download, and all of it to parse and decode before anything runs. This takes the text out and
 * ships the binary next to it, which browsers compile while it is still arriving.
 */
function rapierBinary(): Plugin {
  return {
    name: "rapier-binary",
    apply: "build",
    enforce: "pre",
    transform(code, id) {
      if (!id.endsWith("rapier3d-compat/dist/rapier.mjs")) return;
      const text = /\w+\.toByteArray\("AGFzbQ[\w+/=]+"\)\.buffer/g;
      if (code.match(text)?.length !== 1) this.error("Rapier no longer carries its WebAssembly the way this plugin expects");
      return { code: `import rapierWasm from "./rapier_wasm3d_bg.wasm?url";\n${code.replace(text, "rapierWasm")}`, map: null };
    },
  };
}

/** Asks for the big files at once, not only when the code that needs them has arrived */
function earlyRequests(): Plugin {
  return {
    name: "early-requests",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(_, { bundle = {} }) {
        const find = (name: RegExp) => {
          const file = Object.keys(bundle).find((f) => name.test(f));
          if (!file) throw new Error(`No file like ${name} in the build`);
          return `./${file}`;
        };
        const code = [/\/game-.*\.js$/, /\/three-.*\.js$/, /\/rapier-.*\.js$/, /\/sunset.*\.js$/];
        return [
          ...code.map((name) => ({ tag: "link", attrs: { rel: "modulepreload", crossorigin: true, href: find(name) }, injectTo: "head" as const })),
          { tag: "link", attrs: { rel: "preload", as: "fetch", crossorigin: true, href: find(/\.wasm$/) }, injectTo: "head" as const },
        ];
      },
    },
  };
}

export default defineConfig({
  // Relative URLs: the build works at a domain root or in a subfolder
  base: "./",
  plugins: [rapierBinary(), earlyRequests()],
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks: (id: string) =>
          id.includes("rapier") ? "rapier" : id.includes("node_modules/three") ? "three" : undefined,
      },
    },
  },
  test: { include: ["test/**/*.test.ts"] },
});
