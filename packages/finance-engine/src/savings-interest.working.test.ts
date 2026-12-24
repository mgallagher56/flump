// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  estimateSavingsInterestNext12Months,
  totalMonthlySavingWithWorking,
} from "./savings-interest.js";
import type { SavingsInterestAccount } from "./savings-interest.js";

// An AER already includes compounding, so a year's interest with nothing paid in is balance x AER:
// 1,000 x 12% = 120 and 2,000 x 6% = 120.
const isa: SavingsInterestAccount = {
  type: "Saving",
  name: "Cash ISA",
  accountSubtype: "cash_isa",
  balance: 1000,
  interestRate: 12,
};
const easyAccess: SavingsInterestAccount = {
  type: "Saving",
  name: "Easy access",
  balance: 2000,
  interestRate: 6,
};
const noRate: SavingsInterestAccount = { type: "Saving", name: "Old pot", balance: 500 };

const workingOf = (accounts: Array<SavingsInterestAccount>, options?: { ukRules?: boolean }) =>
  estimateSavingsInterestNext12Months(accounts, options)?.working;
const notesOf = (accounts: Array<SavingsInterestAccount>, options?: { ukRules?: boolean }) =>
  (workingOf(accounts, options)?.notes ?? []).join(" ");

describe("the working for a year's savings interest", () => {
  it("writes one account as a sentence with its facts laid out", () => {
    const working = workingOf([noRate, easyAccess]);
    expect(working).toMatchObject({
      kind: "formula",
      sentence: "6% AER on £2,000 in Easy access = £120 over 12 months.",
      lines: [
        { label: "Easy access", amount: "£2,000" },
        { label: "Interest rate (AER)", amount: "6%" },
      ],
      result: { amount: "£120" },
    });
    expect(working?.kind === "formula" && working.lines).toHaveLength(2);
  });

  it("adds what is paid in each month when there is any", () => {
    // 0 at 12% AER with 100 a month: 100 x 0.12 / (1.12^(1/12) - 1) = 1,264.65, less the 1,200
    // paid in = 64.65, shown as £65.
    const working = workingOf([{ ...isa, balance: 0, monthlyContribution: 100 }]);
    expect(working).toMatchObject({
      kind: "formula",
      sentence: "12% AER on £0 in Cash ISA with £100 a month = £65 over 12 months.",
      lines: [
        { label: "Cash ISA", amount: "£0" },
        { label: "Paid in each month", amount: "£100" },
        { label: "Interest rate (AER)", amount: "12%" },
      ],
    });
  });

  it("adds up several accounts, each its own part", () => {
    const working = workingOf([isa, noRate, { ...easyAccess, name: "" }]);
    expect(working).toMatchObject({
      kind: "sum",
      parts: [
        { labelKey: "acc_0", label: "Cash ISA", sign: "+" },
        { labelKey: "acc_2", label: "Savings account", sign: "+" },
      ],
    });
    const amounts = working?.kind === "sum" ? working.parts.map((p) => p.amount) : [];
    expect(amounts).toEqual([expect.closeTo(120, 6), expect.closeTo(120, 6)]);
    expect(working?.kind === "sum" && working.total).toBeCloseTo(240, 6);
  });

  it("says which interest is tax-free, only where some is", () => {
    expect(notesOf([isa, easyAccess])).toMatch(/£120 is tax-free ISA interest and £120 is outside/);
    expect(notesOf([isa])).toMatch(/ISA is tax-free/);
    expect(notesOf([isa])).not.toMatch(/£0|other income/);
    expect(notesOf([easyAccess])).toMatch(/before tax.*other income/);
    expect(notesOf([easyAccess])).not.toMatch(/tax-free|£0/);
    expect(notesOf([isa, easyAccess], { ukRules: false })).not.toMatch(/tax-free|ISA/);
  });

  it("says accounts were left out only when some have no rate", () => {
    expect(notesOf([isa, noRate])).toMatch(/without an interest rate/);
    expect(notesOf([isa])).not.toMatch(/without an interest rate/);
  });
});

describe("the working for what is saved each month", () => {
  it("names each part by its account, with the person's share of a joint one", () => {
    // 200 in full and half of 300: 200 + 150 = 350.
    const { total, working } = totalMonthlySavingWithWorking([
      { ...isa, id: "a1", monthlyContribution: 200 },
      {
        ...easyAccess,
        name: "",
        monthlyContribution: 300,
        ownership: "joint",
        sharePercent: 50,
      },
      noRate,
    ]);
    expect(total).toBe(350);
    expect(working).toMatchObject({
      kind: "sum",
      total: 350,
      parts: [
        { labelKey: "a1", label: "Cash ISA", sign: "+", amount: 200 },
        { labelKey: "acc_1", label: "Savings account", sign: "+", amount: 150 },
      ],
      notes: [expect.stringMatching(/your share/), expect.stringMatching(/not counted/)],
    });
  });

  it("has no notes when every account is the person's own and has a saving set", () => {
    const { working } = totalMonthlySavingWithWorking([{ ...isa, monthlyContribution: 200 }]);
    expect(working?.notes).toBeUndefined();
  });
});
