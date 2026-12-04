// @vitest-environment node

import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { FIGURE_WORKINGS_BUILT, OMITTED_FIGURE_WORKING } from "./figure-workings-switch.js";
import { buildFinancialPicture } from "./picture/build.js";
import type { FinancialPicture } from "./picture/build.js";
import { SAMPLE_HOUSEHOLDS } from "./sample-households.js";

const AS_OF = new Date("2026-11-15T12:00:00Z");

/** The picture with every working left out: `working`, `workings` and `...Working` keys. */
function withoutWorkings(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(withoutWorkings);
  }
  if (value === null || typeof value !== "object") {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => key !== "working" && key !== "workings" && !key.endsWith("Working"))
      .map(([key, entry]) => [key, withoutWorkings(entry)]),
  );
}

/** Builds a picture with the switch module (and every selector) loaded under the given flag. */
async function pictureWithFlag(
  omit: boolean,
  fixture: Parameters<typeof buildFinancialPicture>[0],
): Promise<FinancialPicture> {
  vi.resetModules();
  vi.stubGlobal("__FLUMP_OMIT_FIGURE_WORKINGS__", omit);
  const build = await import("./picture/build.js");
  return build.buildFinancialPicture(fixture, { asOf: AS_OF });
}

describe("figure workings switch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("builds workings wherever the flag is not defined (web, mobile, backend, tests)", () => {
    expect(FIGURE_WORKINGS_BUILT).toBe(true);
    const picture = buildFinancialPicture(SAMPLE_HOUSEHOLDS.homeowner.fixture, { asOf: AS_OF });
    expect(picture.takeHome.status).toBe("known");
    if (picture.takeHome.status === "known" && picture.takeHome.value.basis === "worked-out") {
      expect(picture.takeHome.value.workings.takeHome.figureLabel).toBe("take-home pay");
    }
    expect(picture.netWorth.workings.netWorth.figureLabel).toBe("net worth");
  });

  it("leaves every working out when the bundle defines the flag as true", async () => {
    const picture = await pictureWithFlag(true, SAMPLE_HOUSEHOLDS.homeowner.fixture);
    expect(picture.netWorth.workings.netWorth).toEqual(OMITTED_FIGURE_WORKING);
    expect(picture.netWorth.workings.totalAssets).toEqual(OMITTED_FIGURE_WORKING);
    expect(picture.pensionPotsWorking).toEqual(OMITTED_FIGURE_WORKING);
    expect(picture.isaAllowanceWorking).toEqual(OMITTED_FIGURE_WORKING);
    expect(picture.mortgageBalanceWorking).toBeNull();
    expect(picture.consumerDebtWorking).toBeNull();
    expect(picture.savings.working).toEqual(OMITTED_FIGURE_WORKING);
    if (picture.takeHome.status === "known" && picture.takeHome.value.basis === "worked-out") {
      expect(picture.takeHome.value.workings.takeHome).toEqual(OMITTED_FIGURE_WORKING);
    } else {
      throw new Error("the homeowner sample has a worked-out take-home");
    }
    if (picture.budget.status !== "known" || picture.monthsOfCover.status !== "known") {
      throw new Error("the homeowner sample has a known budget and breathing room");
    }
    expect(picture.budget.value.workings.goingOut).toEqual(OMITTED_FIGURE_WORKING);
    expect(picture.monthsOfCover.value.workings.months).toEqual(OMITTED_FIGURE_WORKING);
  });

  it("an explicit false still builds them", async () => {
    const picture = await pictureWithFlag(false, SAMPLE_HOUSEHOLDS.homeowner.fixture);
    expect(picture.netWorth.workings.netWorth.figureLabel).toBe("net worth");
  });

  it.each(Object.entries(SAMPLE_HOUSEHOLDS))(
    "gives the %s sample the same figures with or without workings",
    async (_name, household) => {
      const shown = await pictureWithFlag(false, household.fixture);
      const omitted = await pictureWithFlag(true, household.fixture);
      expect(withoutWorkings(omitted)).toEqual(withoutWorkings(shown));
      // The comparison is not empty: the figures it compares are there.
      expect(omitted.netWorth.netWorth).toBe(shown.netWorth.netWorth);
      expect(typeof shown.netWorth.netWorth).toBe("number");
    },
  );
});
