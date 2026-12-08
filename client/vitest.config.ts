// Vitest settings for the client tests.
//
// The tests run in jsdom (a browser-like environment inside Node), so
// React components can be rendered and checked. The setup file loads
// jest-dom's extra matchers (like toBeInTheDocument). No extra Vite
// plugin is needed: Vitest's built-in esbuild handles the JSX in the
// test files.
import { defineConfig } from "vitest/config";

export default defineConfig({
  // The automatic JSX runtime, so test files can use JSX without
  // importing React in every file (the same as Next.js does).
  esbuild: { jsx: "automatic" },
  test: {
    environment: "jsdom",
    // Globals on, so Testing Library's automatic cleanup (which hooks
    // into the global afterEach) clears the DOM between tests.
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}"],
  },
});
