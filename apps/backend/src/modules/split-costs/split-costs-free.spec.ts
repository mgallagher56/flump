import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";

/**
 * Split costs is "completely free for all users always" (owner, 22 December 2026). Nothing in its
 * backend may ask what plan a person is on. If this fails, the check goes, not this test.
 */
const PLAN_CODE = /billing|entitlement|plan\.service|PlanService|plus_required|plan_limit_reached/i;

describe("Split costs is free for everyone", () => {
  const files = readdirSync(__dirname).filter((f) => f.endsWith(".ts") && !f.endsWith(".spec.ts"));

  it("no file of its backend knows about Flump Plus or plan limits", () => {
    expect(files).toContain("split-costs.service.ts");
    const offenders = files.filter((f) => PLAN_CODE.test(readFileSync(join(__dirname, f), "utf8")));
    expect(offenders).toEqual([]);
  });

  it("the check catches the ways the rest of the backend asks about a plan", () => {
    for (const line of [
      'import { PlanService } from "../../billing/plan.service";',
      'throw new ForbiddenException({ code: "plus_required" });',
      "await this.entitlements.for(userId)",
    ]) {
      expect(PLAN_CODE.test(line), line).toBe(true);
    }
  });
});
