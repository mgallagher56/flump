import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vite-plus/test";

const BACKEND = join(__dirname, "..", "..");
const READS_PLANS = /\bSavedPlan\b|\/plan-writes"|(?:FROM|JOIN|INTO|UPDATE|TABLE)\s+"?plans"?\b/;

const readersIn = (root: string): Array<string> =>
  readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter(
      (file) =>
        file.endsWith(".ts") && !file.endsWith(".spec.ts") && !file.startsWith("migrations"),
    )
    .filter((file) => READS_PLANS.test(readFileSync(join(root, file), "utf8")))
    .map((file) => relative(BACKEND, join(root, file)))
    .sort();

describe("who reads saved plans", () => {
  it("is the plans routes, a budget save, and the export and erasure list: no AI tool, question or job", () => {
    expect(readersIn(BACKEND)).toEqual([
      "config/typeorm.options.ts",
      "entities/saved-plan.entity.ts",
      "modules/budget/budget.service.ts",
      "modules/plans/plan-writes.ts",
      "modules/plans/saved-plans.service.ts",
      "modules/privacy/user-data-registry.ts",
    ]);
  });
});
