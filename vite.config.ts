import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

const PRODUCTION_ENTRY = "/src/main.tsx";
const FIXTURE_ENTRY = "/src/fixtures/main.tsx";

/** `vite --mode fixture` boots the real app on in-memory fixture data instead of Firebase. */
function fixtureEntry(): Plugin {
  return {
    name: "fixture-entry",
    config(_, { command }) {
      if (command === "build") {
        throw new Error("Fixture mode is preview/test only; never build it for deployment.");
      }
    },
    transformIndexHtml(html) {
      if (!html.includes(PRODUCTION_ENTRY)) {
        throw new Error(`index.html no longer references ${PRODUCTION_ENTRY}`);
      }
      return html.replace(PRODUCTION_ENTRY, FIXTURE_ENTRY);
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const fixture = mode === "fixture";
  return {
    plugins: [react(), tailwindcss(), fixture ? fixtureEntry() : null],
    // Fixture mode must never reach real Firebase: read env files from a folder that has none.
    envDir: fixture ? "src/fixtures" : undefined,
    test: {
      environment: "node",
      include: ["src/**/*.test.ts"],
    },
  };
});
