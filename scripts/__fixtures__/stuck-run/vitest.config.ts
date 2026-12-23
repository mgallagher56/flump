import { defineConfig } from "vite-plus";

/** Three files for scripts/vitest/stuckFileReporter.test.ts: two never give their thread back. */
export default defineConfig({
  test: {
    pool: "vmForks",
    maxWorkers: 3,
    include: ["*.case.ts"],
    reporters: [["../../vitest/stuckFileReporter.ts", { stuckAfterMs: 3000, checkEveryMs: 500 }]],
  },
});
