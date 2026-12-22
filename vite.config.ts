import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // Dev server: /about, /projects and /projects/<slug> load the projects entry (in
    // production they are prerendered files, see scripts/build-projects.mjs)
    {
      name: "projects-dev-routes",
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          // (no @types/node in this project, so the request is typed by hand)
          const r = req as { url?: string };
          if (r.url && /^\/(about|projects(\/[\w-]*)?)\/?(\?|$)/.test(r.url)) r.url = "/projects.html";
          next();
        });
      },
    },
  ],
  build: {
    // Vite 5's default. Vite 7 raised its own to Safari 16 / Chrome 107, which would
    // lose the visitors on older iPhones
    target: ["es2020", "edge88", "firefox78", "chrome87", "safari14"],
    // Read by scripts/build-projects.mjs (home chunks to prefetch), then deleted
    manifest: true,
    rollupOptions: {
      // Two pages: the home page and the /projects template
      input: {
        main: "index.html",
        projects: "projects.html",
      },
      output: {
        // Keep the heavy TechStack-only libraries out of the character's path
        manualChunks(id) {
          // Shared helpers/React get their own chunks; otherwise Rollup hoists them into
          // the first manual chunk that uses them and the entry ends up importing rapier
          if (id.includes("vite/preload-helper") || id.includes("commonjsHelpers")) return "helpers";
          if (!id.includes("node_modules")) return;
          if (/node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return "react";
          // The character's loaders (GLTF/RGBE); shared with drei, so pin it
          if (id.includes("three-stdlib")) return "three-stdlib";
          if (id.includes("@dimforge") || id.includes("@react-three/rapier")) return "rapier";
          if (id.includes("postprocessing") || id.includes("n8ao")) return "postprocessing";
          if (/node_modules[\\/]three[\\/]/.test(id)) return "three";
        },
      },
    },
  },
});
