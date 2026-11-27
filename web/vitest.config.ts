import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// Unit tests: the mock API (which encodes the contract and the tenant rules) and pure UI logic.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    setupFiles: ["src/test/setup.ts"],
  },
});
