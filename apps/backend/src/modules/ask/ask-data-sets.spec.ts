import { AI_DATA_SETS, ASK_QUESTION_IDS } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import { ASK_QUESTION_DATA_SET } from "./ask-data-sets";

describe("ASK_QUESTION_DATA_SET", () => {
  it("gives every in-app question exactly one known data set", () => {
    expect(Object.keys(ASK_QUESTION_DATA_SET).sort()).toEqual([...ASK_QUESTION_IDS].sort());
    for (const set of Object.values(ASK_QUESTION_DATA_SET)) {
      expect(AI_DATA_SETS).toContain(set);
    }
  });

  it("maps each question to the page its figures come from", () => {
    expect(ASK_QUESTION_DATA_SET).toEqual({
      "budget-improve": "budget",
      "budget-keep-to": "budget",
    });
  });
});
