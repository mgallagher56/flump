import { AI_DATA_SETS, ASK_QUESTION_IDS } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import { ASK_QUESTION_DATA_SETS, budgetReadsTakeHome } from "./ask-data-sets";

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

  it("budgetReadsTakeHome is true only for a take-home pay line", () => {
    expect(budgetReadsTakeHome([{ linked: "take_home" }])).toBe(true);
    expect(budgetReadsTakeHome([{ linked: "housing" }, {}])).toBe(false);
    expect(budgetReadsTakeHome([])).toBe(false);
  });
});
