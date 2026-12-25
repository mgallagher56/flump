import { planResultSaid } from "./planResultSaid";

const shown = { hidden: false, spoken: (text: string) => text };
const hidden = {
  hidden: true,
  spoken: (text: string) => text.replaceAll(/-?£[\d,]+/g, "Hidden"),
};
const takeHome = { now: 2453, next: 2021 };

describe("planResultSaid", () => {
  it("says nothing while there is no result", () => {
    expect(
      planResultSaid({ takeHome: null, tryWords: [], withPlan: undefined, words: shown }),
    ).toBeUndefined();
  });

  it("says Not set for a figure it does not know, never £0", () => {
    expect(planResultSaid({ takeHome: null, tryWords: [], withPlan: null, words: shown })).toBe(
      "Illustration. With this plan. Left over: Not set.",
    );
  });

  it("says the words of a thing to try in place of the plan's figure", () => {
    const tryWords = ["With this change, £900 is left over."];
    expect(
      planResultSaid({ takeHome: null, tryWords, withPlan: { leftOver: 900 }, words: shown }),
    ).toBe("Illustration. With this change, £900 is left over.");
  });

  it("gives no amount or sign away where amounts are hidden", () => {
    expect(
      planResultSaid({ takeHome, tryWords: [], withPlan: { leftOver: -200 }, words: hidden }),
    ).toBe(
      "Take-home pay, Each month. Now: Hidden. New pay: Hidden. Illustration. With this plan. Left over: Hidden.",
    );
  });
});
