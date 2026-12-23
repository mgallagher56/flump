import { describe, expect, it } from "vite-plus/test";
import {
  convertHouseholdAccounts,
  convertHouseholdAmount,
  currenciesToConvert,
} from "./household-currency.js";
import type { HouseholdRates } from "./household-currency.js";

const inPounds: HouseholdRates = { currency: "GBP", perUnit: new Map([["EUR", 0.87]]) };

const account = (over: object = {}) => ({
  id: "x",
  balance: 1000,
  currency: "EUR",
  monthlyContribution: null as number | null,
  creditLimit: null as number | null,
  history: [] as Array<{ year: number; month: number; value: number }>,
  ...over,
});

describe("convertHouseholdAmount", () => {
  it("multiplies by what one unit buys, to the penny", () => {
    // 1,234.56 x 0.87 = 1,074.0672
    expect(convertHouseholdAmount({ amount: 1234.56, currency: "EUR" }, inPounds)).toBe(1074.07);
  });

  it("rounds a half penny away from zero, held or owed", () => {
    // 0.50 x 0.87 = 0.435; in floating point 43.5 pennies is the exact edge.
    expect(convertHouseholdAmount({ amount: 0.5, currency: "EUR" }, inPounds)).toBe(0.44);
    expect(convertHouseholdAmount({ amount: -0.5, currency: "EUR" }, inPounds)).toBe(-0.44);
    // 1.50 x 0.67 = 1.005, which is stored just below the edge.
    const rates = { currency: "GBP", perUnit: new Map([["EUR", 0.67]]) };
    expect(convertHouseholdAmount({ amount: 1.5, currency: "EUR" }, rates)).toBe(1.01);
  });

  it("never gives minus zero", () => {
    // 0.001 x 0.87 rounds to nothing.
    expect(convertHouseholdAmount({ amount: -0.001, currency: "EUR" }, inPounds)).toBe(0);
  });

  it("leaves an amount already in the viewer's currency as it is", () => {
    expect(convertHouseholdAmount({ amount: 12.345, currency: "GBP" }, inPounds)).toBe(12.345);
  });

  it.each([
    ["no rate", new Map<string, number>()],
    ["a zero rate", new Map([["EUR", 0]])],
    ["a negative rate", new Map([["EUR", -1]])],
    ["a rate that is not a number", new Map([["EUR", Number.NaN]])],
  ])("gives null for %s", (_name, perUnit) => {
    expect(
      convertHouseholdAmount({ amount: 5, currency: "EUR" }, { currency: "GBP", perUnit }),
    ).toBeNull();
  });
});

describe("currenciesToConvert", () => {
  it("names each other currency once, in order", () => {
    expect(currenciesToConvert(["USD", "GBP", "EUR", "USD"], "GBP")).toEqual(["EUR", "USD"]);
    expect(currenciesToConvert(["GBP"], "GBP")).toEqual([]);
  });
});

describe("convertHouseholdAccounts", () => {
  it("converts every money field and month, and keeps the balance it came from", () => {
    const [converted] =
      convertHouseholdAccounts(
        [
          account({
            monthlyContribution: 100,
            creditLimit: 2000,
            history: [{ year: 2026, month: 11, value: 900 }],
          }),
        ],
        inPounds,
      ) ?? [];
    // x 0.87: 1,000 is 870; 100 is 87; 2,000 is 1,740; 900 is 783.
    expect(converted).toEqual({
      id: "x",
      currency: "GBP",
      balance: 870,
      monthlyContribution: 87,
      creditLimit: 1740,
      history: [{ year: 2026, month: 11, value: 783 }],
      original: { amount: 1000, currency: "EUR" },
    });
  });

  it("leaves missing amounts missing and an account in the viewer's currency untouched", () => {
    const mine = account({ currency: "GBP", balance: 50 });
    const result = convertHouseholdAccounts([account(), mine], inPounds);
    expect(result?.[0]).toMatchObject({ monthlyContribution: null, creditLimit: null });
    expect(result?.[1]).toEqual({ ...mine, original: null });
  });

  it("gives nothing at all when one account has no rate", () => {
    expect(
      convertHouseholdAccounts([account(), account({ currency: "USD" })], inPounds),
    ).toBeNull();
  });
});
