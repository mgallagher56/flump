// @vitest-environment node

import { fileURLToPath } from "node:url";
import type { EntitlementsResponse } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import { PLAN_DESCRIPTION, PLAN_TITLE } from "./components/PlanSection/PlanSection";
import { FREE_PLAN_NAME, PLUS_PLAN_NAME, planStatusLine } from "./plusCopy";

/**
 * The mobile Settings' "Your plan" says what web's says. The app keeps those words in
 * `apps/mobile/src/copy/plan.ts`; this test, run by web's suite so a web-only change fails at once,
 * pins them to web's own.
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);

interface MobilePlan {
  PLAN: { title: string; description: string; freeName: string; plusName: string };
  planStatusLine(entitlements: EntitlementsResponse): string | null;
}

async function mobile(): Promise<MobilePlan> {
  const words: MobilePlan = await import(
    /* @vite-ignore */ fileURLToPath(new URL("copy/plan.ts", MOBILE_SRC))
  );
  return words;
}

const PLANS: ReadonlyArray<EntitlementsResponse> = [
  { plus: false, until: null, source: null },
  { plus: true, until: null, source: "stripe" },
  { plus: true, until: "2027-01-16T10:00:00.000Z", source: "stripe" },
  // 23:30 UTC on 31 March is 1 April in London (BST).
  { plus: true, until: "2027-03-31T23:30:00.000Z", source: "manual" },
  { plus: true, until: "2027-12-31T23:30:00.000Z", source: "app_store" },
  { plus: true, until: "2027-06-01T00:00:00.000Z", source: "play" },
];

describe("the mobile plan says what web's says", () => {
  it("the title, description and plan names", async () => {
    const { PLAN } = await mobile();
    expect(PLAN.title).toBe(PLAN_TITLE);
    expect(PLAN.description).toBe(PLAN_DESCRIPTION);
    expect(PLAN.freeName).toBe(FREE_PLAN_NAME);
    expect(PLAN.plusName).toBe(PLUS_PLAN_NAME);
  });

  it("the line under the plan for each kind of plan", async () => {
    const m = await mobile();
    for (const plan of PLANS) {
      expect(m.planStatusLine(plan)).toBe(planStatusLine(plan));
    }
    expect(
      m.planStatusLine({ plus: true, until: "2027-03-31T23:30:00.000Z", source: "manual" }),
    ).toBe("Until 1 April 2027");
  });
});
