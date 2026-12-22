import { describe, expect, it } from "vite-plus/test";
import {
  ACCOUNT_SUBTYPES,
  ACCOUNT_SUBTYPES_BY_TYPE,
  ACCOUNT_TYPES,
  AccountType,
  CREDIT_LIMIT_ACCOUNT_TYPES,
  PROMO_RATE_ACCOUNT_TYPES,
  PortfolioHistoryPointDto,
  StoredAccountType,
} from "./domains/accounts.js";
import { ImportAccount } from "./domains/imports.js";

const typesTaking = (subtype: string): Array<string> =>
  Object.entries(ACCOUNT_SUBTYPES_BY_TYPE)
    .filter(([, subtypes]) => (subtypes as ReadonlyArray<string>).includes(subtype))
    .map(([type]) => type);

const importRow = (type: string) => ImportAccount.safeParse({ ref: "od", name: "Bank", type });

describe("account subtypes by type", () => {
  // A subtype on any other type is refused (account-intake.service.ts), so a subtype no type
  // takes could never be saved, and one taken by two types would be ambiguous. A Junior ISA is the
  // one kind that may hold cash or shares, so the account's own type says which.
  it("junior_isa is taken by savings and investments", () => {
    expect(typesTaking("junior_isa")).toEqual(["Saving", "Investment"]);
  });

  it.each(ACCOUNT_SUBTYPES.filter((s) => s !== "junior_isa"))(
    "%s is taken by exactly one account type",
    (subtype) => {
      expect(typesTaking(subtype)).toHaveLength(1);
    },
  );

  it("files each subtype under the account it describes", () => {
    // ISAs and notice accounts are savings; a stocks and shares ISA is an investment; a
    // buy-to-let mortgage is a Mortgage and a let property a Property (value map: "accounts row
    // of type Mortgage with subtype btl_mortgage", "account_subtype on Property rows").
    expect(typesTaking("cash_isa")).toEqual(["Saving"]);
    expect(typesTaking("lifetime_isa")).toEqual(["Saving"]);
    expect(typesTaking("notice")).toEqual(["Saving"]);
    expect(typesTaking("stocks_and_shares_isa")).toEqual(["Investment"]);
    expect(typesTaking("btl_mortgage")).toEqual(["Mortgage"]);
    expect(typesTaking("home")).toEqual(["Property"]);
    expect(typesTaking("rental")).toEqual(["Property"]);
    expect(typesTaking("car_finance")).toEqual(["Loan"]);
  });
});

describe("credit limit and 0% date account types", () => {
  it("take a limit on a card and a current account's arranged overdraft", () => {
    expect([...CREDIT_LIMIT_ACCOUNT_TYPES].sort()).toEqual(["Credit Card", "Current"]);
  });

  it("take a 0% end date on a card only, never a current account", () => {
    expect([...PROMO_RATE_ACCOUNT_TYPES].sort()).toEqual(["Credit Card"]);
  });
});

describe("account types", () => {
  it("has no Overdraft: saved ones became current accounts (owner, 10 December 2026)", () => {
    expect(ACCOUNT_TYPES).toHaveLength(10);
    expect(AccountType.safeParse("Overdraft").success).toBe(false);
    expect(AccountType.safeParse("Current").success).toBe(true);
  });

  it("still reads Overdraft in a response, as a backend from before the conversion sends it", () => {
    expect(StoredAccountType.safeParse("Overdraft").success).toBe(true);
    expect(StoredAccountType.safeParse("Overdrafts").success).toBe(false);
  });

  it("takes an import row of type Overdraft, which the import stages as a current account", () => {
    expect(importRow("Overdraft").success).toBe(true);
    expect(importRow("Overdrafts").success).toBe(false);
  });
});

describe("PortfolioHistoryPointDto", () => {
  const point = {
    year: 2026,
    month: 1,
    label: "Jan 2026",
    netWorth: 12_000,
    totalAssets: 20_000,
    totalLiabilities: -8000,
  };

  it("accepts a point for any calendar month, January to December", () => {
    expect(PortfolioHistoryPointDto.safeParse(point).success).toBe(true);
    expect(
      PortfolioHistoryPointDto.safeParse({ ...point, month: 12, label: "Dec 2026" }).success,
    ).toBe(true);
  });

  it("refuses a month outside the calendar", () => {
    expect(PortfolioHistoryPointDto.safeParse({ ...point, month: 0 }).success).toBe(false);
    expect(PortfolioHistoryPointDto.safeParse({ ...point, month: 13 }).success).toBe(false);
  });
});
