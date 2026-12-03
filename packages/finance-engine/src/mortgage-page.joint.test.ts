// @vitest-environment node

import { describe, expect, it } from "vite-plus/test";
import { isJointAccount, withWholeBalances } from "./mortgage-page.js";
import { selectLoanToValue } from "./picture/selectors/loan-to-value.js";
import { PortfolioSnapshot } from "./portfolio.js";
import type { RawAccount } from "./portfolio.js";

const ltvOf = (accounts: Array<RawAccount>) => {
  const figure = selectLoanToValue(new PortfolioSnapshot(withWholeBalances(accounts), []));
  return figure.status === "known" ? figure.value : null;
};

describe("withWholeBalances (E34: the mortgage page works on the whole loan)", () => {
  it("a joint mortgage on a joint property: whole loan over whole property value", () => {
    const accounts = [
      { id: "m", name: "Mortgage", type: "Mortgage", balance: -200_000, ownership: "joint" },
      {
        id: "h",
        name: "Home",
        type: "Property",
        balance: 400_000,
        ownership: "joint",
        sharePercent: 50,
      },
    ];
    expect(ltvOf(accounts)).toEqual({ percent: 50, homeValue: 400_000, mortgageBalance: 200_000 });
    expect(new PortfolioSnapshot(withWholeBalances(accounts), []).getLatestBalance("m")).toBe(
      200_000,
    );
  });

  it("a joint mortgage on a sole property: never a shared loan over a whole value", () => {
    const accounts = [
      {
        id: "m",
        name: "Mortgage",
        type: "Mortgage",
        balance: -200_000,
        ownership: "joint",
        sharePercent: 50,
      },
      { id: "h", name: "Home", type: "Property", balance: 400_000 },
    ];
    // The shared balance (100,000) over the whole value would read 25%.
    expect(ltvOf(accounts)?.percent).toBe(50);
  });

  it("keeps every other field and leaves the input rows untouched", () => {
    const row = { id: "m", type: "Mortgage", balance: -1, ownership: "joint", sharePercent: 40 };
    const [whole] = withWholeBalances([row]);
    expect(whole).toEqual({ id: "m", type: "Mortgage", balance: -1 });
    expect(row.ownership).toBe("joint");
  });
});

describe("isJointAccount", () => {
  it("is true only for an account counted as joint", () => {
    expect(isJointAccount({ type: "Mortgage", ownership: "joint" })).toBe(true);
    expect(isJointAccount({ type: "Mortgage", ownership: "sole" })).toBe(false);
    expect(isJointAccount({ type: "Mortgage" })).toBe(false);
    expect(isJointAccount(undefined)).toBe(false);
  });
});
