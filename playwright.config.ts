import { defineConfig } from "playwright/test";

// Smoke tests against the built site. Not part of the production build or deploy:
//   npx playwright install chromium   (once)
//   npm run build:pages && npm test
const port = 4173;

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  workers: 3,
  timeout: 45_000,
  reporter: "line",
  use: { baseURL: `http://127.0.0.1:${port}` },
  webServer: { command: `node tests/serve.mjs ${port}`, port, reuseExistingServer: false },
});
