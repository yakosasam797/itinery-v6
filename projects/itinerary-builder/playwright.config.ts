import { defineConfig } from "@playwright/test";
const port = process.env.PARYA_TEST_PORT || "5190";
export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    headless: true,
    viewport: { width: 1440, height: 1000 },
  },
  webServer: {
    command: `npm run dev -- --port ${port}`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: true,
  },
  reporter: "list",
});
