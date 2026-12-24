import { describe, expect, it } from "vite-plus/test";
import {
  accountLineSource,
  housingLineSource,
  inPlaceOf,
  linkEntryTo,
  mortgageLineSource,
  removeCategory,
  takeHomeLineSource,
  usesSavedFigure,
} from "./budgetEdit.js";
import type { LinkedLineSource } from "./budgetEdit.js";

const said = ({ before, page = "", after = "" }: LinkedLineSource) => `${before}${page}${after}`;

describe("the words of editing a budget", () => {
  it.each([
    [{ link: "take_home", kind: null }, false, null, "Use your take-home pay of £950"],
    [{ link: "housing", kind: "rent" }, false, null, "Use your saved rent of £950"],
    [
      { link: "housing", kind: "rent" },
      false,
      "£475",
      "Use your saved rent of £950 (£475 at your share)",
    ],
    [{ link: "housing", kind: "mortgage" }, false, null, "Use your saved mortgage payment of £950"],
    [{ link: "housing", kind: "mortgage" }, true, null, "Use your mortgage payment of about £950"],
    [
      { link: "housing", kind: "household" },
      false,
      null,
      "Use your saved household contribution of £950",
    ],
  ] as const)("%o, estimated %s, share %s", (offer, paymentEstimated, share, words) => {
    expect(usesSavedFigure({ ...offer, paymentEstimated }, "£950", share)).toBe(words);
  });

  it("names the entry a button acts on", () => {
    expect(inPlaceOf("Use your take-home pay of £950", "Salary")).toBe(
      "Use your take-home pay of £950 in place of Salary",
    );
    expect(linkEntryTo("Savings", "Easy access ISA")).toBe("Link Savings to Easy access ISA");
    expect(removeCategory("pets")).toBe("Remove pets");
  });

  it("says where an account line's figure comes from, or why it has none", () => {
    expect(said(accountLineSource("savings", "Stocks ISA", false, "Savings"))).toBe(
      "The monthly saving on Stocks ISA comes from the Savings page and is your share if the account is joint. Change it there.",
    );
    expect(said(accountLineSource("debt", "Car loan", true, "Debt"))).toBe(
      "Linked to Car loan, which has no monthly payment saved.",
    );
    expect(said(accountLineSource("debt", null, true, "Debt"))).toBe(
      "The account this line used was removed or changed. Type your own figure or delete it.",
    );
  });

  it("says where take-home pay comes from: a salary, or typed outside the UK", () => {
    expect(said(takeHomeLineSource(false, "Income", true))).toBe(
      "From your salary in Income. A figure you type here is used instead.",
    );
    expect(said(takeHomeLineSource(false, "Income", false))).toBe(
      "From your take-home pay in Income. A figure you type here is used instead.",
    );
    expect(said(takeHomeLineSource(true, "Income", true))).toBe(
      "Linked to your take-home pay, which needs your salary in Income.",
    );
    expect(said(takeHomeLineSource(true, "Income", false))).toBe(
      "Linked to your take-home pay, which is not saved in Income yet.",
    );
  });

  it("says where a mortgage payment comes from", () => {
    expect(said(mortgageLineSource(false))).toBe("Your own cost comes from your mortgage details.");
    expect(said(mortgageLineSource(true))).toBe(
      "Linked to your mortgage payment, which is not saved yet.",
    );
  });

  it("says what a typed rent saves, the whole of it where it is shared", () => {
    expect(housingLineSource("rent")).toBe(
      "The whole rent comes from your housing details. A change here updates them across Flump.",
    );
    expect(housingLineSource("notSet", true)).toMatch(/saves there as the whole rent\.$/);
    expect(housingLineSource("notSet")).toMatch(/saves there\.$/);
    expect(housingLineSource("household")).toMatch(/^Your household contribution comes from /);
    expect(housingLineSource("shared")).toMatch(/^Your share of the whole rent /);
  });
});
