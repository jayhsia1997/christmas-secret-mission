import { defineConfig, devices } from "@playwright/test";

const PORT = 4317;
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
  },
  projects: [{ name: "mobile", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: `pnpm exec vite --mode fixture --host 127.0.0.1 --port ${PORT} --strictPort --bypass-lock`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
  },
});
