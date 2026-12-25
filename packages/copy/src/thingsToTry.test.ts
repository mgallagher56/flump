import { PLAN_TRIES } from "@flump/finance-engine/plans";
import type { TryFigure } from "@flump/finance-engine/plans";
import { describe, expect, it } from "vite-plus/test";
import { TRY_PLUS_NOTE } from "./plan.js";
import { THINGS_TO_TRY, TRY_DETAIL, TRY_NAME, tryResultWords } from "./thingsToTry.js";

const known = (yours: number, withPlan: number): TryFigure => ({
  status: "known",
  yours,
  withPlan,
});
const words = (leftOver: TryFigure, setAside: TryFigure | null = null) =>
  tryResultWords({ to: "2027-12", leftOver, setAside });

describe("things you could try", () => {
  it("names every option as a thing, with no advice, praise or fenced subject", () => {
    const all = [
      TRY_PLUS_NOTE,
      ...Object.values(THINGS_TO_TRY),
      ...PLAN_TRIES.flatMap((option) => [TRY_NAME[option], TRY_DETAIL[option]]),
    ];
    expect(all.length).toBe(Object.keys(THINGS_TO_TRY).length + 11);
    expect(
      all.filter((text) =>
        /£|\b(should|recommend\w*|best|better|easy|improve|boost|a little|biggest|largest|start here|on track|behind|apply|save|saves|tax|pensions?|ISA|invest\w*|debts?|loans?|mortgages?|benefits?|insurance|switch|deal)\b/i.test(
          text,
        ),
      ),
    ).toEqual([]);
  });

  it("says left over the same way in every direction", () => {
    expect(words(known(7350, 7550))).toEqual([
      "With this change, £7,550 is left over in the next 12 months. That is £200 more than your figures.",
    ]);
    expect(words(known(7550, 7350))[0]).toContain("That is £200 less than your figures.");
    expect(words(known(7350, 7350.2))[0]).toContain("That is the same as your figures.");
  });

  it("shows what is set aside first, then left over", () => {
    expect(words(known(7350, 6350), known(2200, 3200))).toEqual([
      "With this change, £3,200 is set aside by the end of December 2027. That is £1,000 more than your figures.",
      "With this change, £6,350 is left over in the next 12 months. That is £1,000 less than your figures.",
    ]);
  });

  it("states a short side plainly with no difference", () => {
    expect(words(known(-100, 250))).toEqual([
      "With this change, the next 12 months have £250 left over. Your figures are short by £100.",
    ]);
    expect(words(known(250, -100))).toEqual([
      "With this change, the next 12 months are short by £100. Your figures have £250 left over.",
    ]);
    expect(words(known(-300, -100))).toEqual([
      "With this change, the next 12 months are short by £100. Your figures are short by £300.",
    ]);
  });

  it("says what stops a figure being known", () => {
    expect(words({ status: "noIncome" }, known(0, 0))).toEqual([
      "With this change, £0 is set aside by the end of December 2027. That is the same as your figures.",
      "There is no money in on your budget, so what is left over is not known.",
    ]);
    expect(words({ status: "notSet" })).toEqual([
      "Part of your budget is not set, so there is no total for the year.",
    ]);
  });
});
