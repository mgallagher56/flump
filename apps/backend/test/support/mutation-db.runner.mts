// The Vitest runner of a mutation run's database pass (vitest.stryker-db.config.ts). Stryker runs
// only the tests that reach a fault. These specs end with a check on everything their tests did, so
// they run whole: run in part, the check has nothing to look at and a caught fault counts as missed.
import { readFileSync } from "node:fs";
import { TestRunner } from "vite-plus/test";

const LAST_CHECK_NEEDS_ALL = /Violations\]|expect\(model\.answer\)\.not/;

export default class extends TestRunner {
  onBeforeCollect(paths: Array<{ filepath: string }> | Array<string>): void {
    const sources = paths.map((path) =>
      readFileSync(typeof path === "string" ? path : path.filepath, "utf8"),
    );
    if (sources.some((source) => LAST_CHECK_NEEDS_ALL.test(source))) {
      this.config = { ...this.config, testNamePattern: undefined };
    }
  }
}
