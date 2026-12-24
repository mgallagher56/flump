import { describe, expect, it } from "vite-plus/test";
import { heldSeedKeys, isHomeAccount } from "./onboarding-held.js";
import { buildOnboardingSeedJobs } from "./onboarding.js";

const jobs = buildOnboardingSeedJobs({
  cash: 5000,
  pensionPot: 20_000,
  mortgageBalance: 180_000,
  propertyValue: 300_000,
  unsecuredDebt: 900,
  monthlyTakeHome: 2500,
  housingStatus: "mortgage",
  monthlyHousing: 1100,
  otherOutgoings: 700,
});
const CASH = "account:Cash and emergency savings";
const MORTGAGE = "account:Residential Mortgage";
const INCOME = "entry:Monthly Take-Home Income";
const HOUSING = "entry:Mortgage Payment";
const LIVING = "entry:General living and outgoings";

const account = (type: string, name = "Imported", extra: object = {}) => ({ type, name, ...extra });
const entry = (category: string, name = "Imported", isIncome = false) => ({
  category,
  name,
  isIncome,
});

describe("isHomeAccount", () => {
  it("is any property but a buy-to-let one", () => {
    expect(isHomeAccount(account("Property", "Our house"))).toBe(true);
    expect(isHomeAccount(account("Property", "Flat", { accountSubtype: "rental" }))).toBe(false);
    expect(isHomeAccount(account("Saving", "House fund"))).toBe(false);
  });
});

describe("heldSeedKeys", () => {
  it("holds nothing back from an empty account", () => {
    expect(heldSeedKeys(jobs, [], [])).toEqual([]);
  });

  it("holds back the kind an imported account already covers, and no other", () => {
    expect(heldSeedKeys(jobs, [account("Saving")], [])).toEqual([CASH]);
    expect(heldSeedKeys(jobs, [account("Investments")], [])).toEqual([CASH]);
    expect(heldSeedKeys(jobs, [account("Pension"), account("Loan")], [])).toEqual([
      "account:Workplace and personal pension",
      "account:Cards and loans",
    ]);
    expect(heldSeedKeys(jobs, [account("Mortgage")], [])).toEqual([MORTGAGE]);
  });

  it("still adds what the account does not cover", () => {
    const others = [
      account("Current"),
      account("Saving", "Junior ISA", { childMoney: true }),
      account("Mortgage", "Flat", { accountSubtype: "btl_mortgage" }),
      account("Property", "Flat", { accountSubtype: "rental" }),
    ];
    expect(heldSeedKeys(jobs, others, [])).toEqual([]);
  });

  it("reads budget lines the same way", () => {
    expect(heldSeedKeys(jobs, [], [entry("income", "Pay", true)])).toEqual([INCOME]);
    expect(heldSeedKeys(jobs, [], [entry("housing")])).toEqual([HOUSING]);
    expect(heldSeedKeys(jobs, [], [entry("food")])).toEqual([LIVING]);
    expect(heldSeedKeys(jobs, [], [entry("savings")])).toEqual([]);
  });

  it("never takes a line that happens once for a regular one", () => {
    const holiday = { ...entry("expenses", "Holiday"), oneOff: true };
    const bonus = { ...entry("income", "Bonus", true), oneOff: true };
    const samename = { ...entry("housing", "Mortgage Payment"), oneOff: true };
    expect(heldSeedKeys(jobs, [], [holiday, bonus, samename])).toEqual([]);
  });

  it("after a Finish that saved part of the way, holds back only what it saved", () => {
    const saved = [entry("housing", "Mortgage Payment")];
    expect(heldSeedKeys(jobs, [account("Saving", "Cash and emergency savings")], saved)).toEqual([
      CASH,
      HOUSING,
    ]);
  });
});
