import { AI_DATA_SETS, ASK_QUESTION_IDS } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import { ASK_QUESTION_DATA_SETS, askDataSetsNeeded } from "./ask-data-sets";

describe("ASK_QUESTION_DATA_SETS", () => {
  it("gives every in-app question at least one known data set", () => {
    expect(Object.keys(ASK_QUESTION_DATA_SETS).sort()).toEqual([...ASK_QUESTION_IDS].sort());
    for (const sets of Object.values(ASK_QUESTION_DATA_SETS)) {
      expect(sets.length).toBeGreaterThan(0);
      for (const set of sets) {
        expect(AI_DATA_SETS).toContain(set);
      }
    }
  });

  it("maps each question to the pages its figures come from, the salary's included", () => {
    expect(ASK_QUESTION_DATA_SETS).toEqual({
      "budget-improve": ["budget"],
      "budget-keep-to": ["budget"],
    });
  });
});

const needed = (
  lines: Parameters<typeof askDataSetsNeeded>[1]["budgetRows"],
  housingPayment: Parameters<typeof askDataSetsNeeded>[1]["housingPayment"] = null,
) => askDataSetsNeeded("budget-improve", { budgetRows: lines, housingPayment });

describe("askDataSetsNeeded", () => {
  it("needs the budget alone when no line reads another set", () => {
    expect(needed([])).toEqual(["budget"]);
    expect(needed([{}, { linked: undefined }])).toEqual(["budget"]);
  });

  it("adds the set each linked line's figure is read from", () => {
    expect(needed([{ linked: "take_home" }])).toEqual(["budget", "profile"]);
    expect(needed([{ linked: "savings" }])).toEqual(["accounts", "budget"]);
    expect(needed([{ linked: "debt" }])).toEqual(["budget", "debt"]);
  });

  it("reads the housing line's set from where the payment is saved, both when unknown", () => {
    const housing = [{ linked: "housing" as const }];
    expect(needed(housing, { source: "profile" })).toEqual(["budget", "profile"]);
    expect(needed(housing, { source: "accounts" })).toEqual(["accounts", "budget"]);
    expect(needed(housing, {})).toEqual(["accounts", "budget", "profile"]);
    // Estimated from the mortgage's rate, which is a debt detail.
    expect(needed(housing, { source: "accounts", paymentEstimated: true })).toEqual([
      "accounts",
      "budget",
      "debt",
    ]);
    expect(needed(housing, null)).toEqual(["accounts", "budget", "profile"]);
    // A saved rent that is not a line in the budget needs nothing more.
    expect(needed([{}], { source: "profile" })).toEqual(["budget"]);
  });

  it("lists each set once, in settings order", () => {
    expect(
      needed([
        { linked: "debt" },
        { linked: "take_home" },
        { linked: "savings" },
        { linked: "debt" },
      ]),
    ).toEqual(["accounts", "budget", "debt", "profile"]);
  });
});
