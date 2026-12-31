import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

/**
 * The same tests in the engines of Chrome, Firefox and Safari, as a file made by one must open in
 * the others.
 */
export default defineConfig({
  test: {
    include: ["test/*.test.ts"],
    testTimeout: 600_000,
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      provider: playwright(),
      instances: [{ browser: "chromium" }, { browser: "firefox" }, { browser: "webkit" }],
    },
  },
});
