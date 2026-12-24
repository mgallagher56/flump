// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { selectSelfAssessmentPage } from "./self-assessment-page.js";
import type { SelfAssessmentEstimates } from "./self-assessment-page.js";
import { calculateUKTax } from "./tax-calculator.js";
import type { TaxRecordFields } from "./tax-calculator.js";
import { canBeTaxPot, estimateShareNotice, selectTaxPot } from "./tax-pot.js";
import type { TaxPotAccount, TaxPotInput, TaxPotPayment } from "./tax-pot.js";

/**
 * By-hand values, most of them the vectors `fable-decider` set on 22 December 2026 before the build.
 * The estimate itself is tested in tax-calculator.test.ts, so a bill is given here as it stands.
 */
const estimate = (taxYear: string, bill: number, payeTaxDue = 0) => ({
  ...calculateUKTax(taxYear, [], 0, 100),
  netAdditionalTaxToPay: bill,
  payeTaxDue,
});

const estimatesOf = (bills: Record<string, number>, paye = 0): SelfAssessmentEstimates => ({
  results: Object.fromEntries(
    Object.entries(bills).map(([year, bill]) => [year, estimate(year, bill, paye)]),
  ),
  missing: {},
  refused: {},
});

const saver = (over: Partial<TaxPotAccount> = {}): TaxPotAccount => ({
  id: "pot",
  name: "Savings pot",
  type: "Saving",
  accountSubtype: "easy_access",
  balance: 0,
  currency: "GBP",
  ownership: "sole",
  sharePercent: null,
  ...over,
});

const TWO_BILLS = { "2025/26": 3000, "2026/27": 2600 };

const pot = (over: Partial<TaxPotInput> = {}, balance: number | string | null = 0) =>
  selectTaxPot({
    years: ["2025/26", "2026/27"],
    estimates: estimatesOf(TWO_BILLS),
    currentTaxYear: "2026/27",
    today: "2026-12-22",
    accounts: [saver({ balance })],
    accountId: "pot",
    ...over,
  });

describe("selectTaxPot: the sums", () => {
  it("counts the pot towards the earliest bill first and spreads the rest over the months left", () => {
    // 3,650 pot: 3,000 to 2025/26, 650 to 2026/27. 2,600 - 650 = 1,950 over the 13 months from
    // December 2026 to January 2028 = 150.
    const result = pot({}, 3650);
    expect(result.monthly).toBe(150);
    expect(result.bills).toMatchObject([
      {
        taxYear: "2025/26",
        bill: 3000,
        dueDate: "2027-01-31",
        counted: 3000,
        remaining: 0,
        months: 1,
        monthly: 0,
      },
      {
        taxYear: "2026/27",
        bill: 2600,
        dueDate: "2028-01-31",
        counted: 650,
        remaining: 1950,
        months: 13,
        monthly: 150,
      },
    ]);
    expect(result.steps).toEqual([{ monthly: 150, until: "2028-01-31" }]);
    expect(result.covered).toBe(false);
    expect(result.account).toEqual({ id: "pot", name: "Savings pot", counted: 3650 });
  });

  it("states payments on account and never adds them to a bill or the monthly amount", () => {
    // Half of 3,000 is 1,500, twice, towards 2026/27. With no pot: 3,000 over 1 month, not 4,500.
    const result = pot({ estimates: estimatesOf({ "2025/26": 3000 }), accountId: null });
    expect(result.bills[0]?.paymentsOnAccount).toEqual({
      towards: "2026/27",
      amount: 1500,
      january: "2027-01-31",
      july: "2027-07-31",
    });
    expect(result.monthly).toBe(3000);
    expect(result.account).toBeNull();
    expect(result.withoutEstimate).toEqual([{ taxYear: "2026/27", notice: null }]);
  });

  it("gives a payment on account of an odd bill to the nearest pound", () => {
    // Half of 3,001 is 1,500.50.
    const result = pot({ estimates: estimatesOf({ "2025/26": 3001 }) });
    expect(result.bills[0]?.paymentsOnAccount?.amount).toBe(1501);
  });

  it("states none when PAYE took more than 80% of the year's tax", () => {
    // 3,000 bill, 12,001 through PAYE: 12,001 of 15,001 is 80.001%.
    const result = pot({ estimates: estimatesOf(TWO_BILLS, 12_001) });
    expect(result.bills[0]?.paymentsOnAccount).toBeNull();
  });

  it("shows the whole remainder on the due day, and drops the bill the day after", () => {
    // 31 January 2027, pot 1,800: 1,200 left over 1 month; 2,600 over 12 = 216.67, up to 217.
    const dueDay = pot({ today: "2027-01-31" }, 1800);
    expect(dueDay.monthly).toBe(1417);
    expect(dueDay.steps).toEqual([
      { monthly: 1417, until: "2027-01-31" },
      { monthly: 217, until: "2028-01-31" },
    ]);
    // 1 February: 2,600 - 1,800 = 800 over 11 months = 72.73, up to 73.
    const dayAfter = pot({ today: "2027-02-01" }, 1800);
    expect(dayAfter.monthly).toBe(73);
    expect(dayAfter.bills.map((b) => [b.taxYear, b.months])).toEqual([["2026/27", 11]]);
  });

  it("is covered at the bills' total, and not a penny under", () => {
    // 3,000 + 2,600 = 5,600.
    const at = pot({}, 5600);
    expect([at.monthly, at.covered, at.steps]).toEqual([0, true, []]);
    // 5,599.99 counts as 5,599, so 1 is left, and 1 over 13 months rounds up to a pound a month.
    const under = pot({}, 5599.99);
    expect([under.monthly, under.covered]).toEqual([1, false]);
    expect(under.bills[1]?.remaining).toBe(1);
  });

  it("counts a joint account at the person's share, and lists a £0 bill", () => {
    // Half of 500.50 = 250.25, counted as 250. 999 - 250 = 749 over 7 months (June to January) = 107.
    const result = pot({
      today: "2026-06-10",
      estimates: estimatesOf({ "2025/26": 999, "2026/27": 0 }),
      accounts: [saver({ balance: 500.5, ownership: "joint", sharePercent: 50 })],
    });
    expect(result.monthly).toBe(107);
    expect(result.account?.counted).toBe(250);
    // Under 1,000, so no payments on account; the £0 bill is a row with nothing to reach.
    expect(result.bills[0]?.paymentsOnAccount).toBeNull();
    expect(result.bills[1]).toMatchObject({ bill: 0, remaining: 0, monthly: 0 });
    expect(result.steps).toEqual([{ monthly: 107, until: "2027-01-31" }]);
  });

  it("counts an overdrawn account as nothing, never as more to reach", () => {
    // 999 over 7 months = 142.71, up to 143.
    const result = pot(
      { today: "2026-06-10", estimates: estimatesOf({ "2025/26": 999, "2026/27": 0 }) },
      -200,
    );
    expect(result.monthly).toBe(143);
    expect(result.account?.counted).toBe(0);
  });

  it("leaves out a year whose bill is past due, and a year after the current one", () => {
    // 15 March 2027: 2025/26 was due in January. 2,600 - 600 = 2,000 over 10 months = 200.
    const result = pot(
      {
        today: "2027-03-15",
        years: ["2027/28", "2026/27", "2025/26"],
        estimates: estimatesOf({ ...TWO_BILLS, "2027/28": 9000 }),
      },
      "600",
    );
    expect(result.bills.map((b) => b.taxYear)).toEqual(["2026/27"]);
    expect(result.monthly).toBe(200);
  });

  it("sorts the bills by due date whatever order the years come in", () => {
    const result = pot({ years: ["2026/27", "2025/26"] }, 3000);
    expect(result.bills.map((b) => b.counted)).toEqual([3000, 0]);
  });
});

/** The hand-worked vectors `fable-decider` set on 24 December 2026, before the build. */
describe("selectTaxPot: with payments on account included", () => {
  const withPayments = (
    today: string,
    bills: Record<string, number>,
    balance: number | null,
    { paye = 0, ...over }: Partial<TaxPotInput> & { paye?: number } = {},
  ) =>
    pot(
      {
        today,
        estimates: estimatesOf(bills, paye),
        paymentsOnAccount: true,
        accountId: balance === null ? null : "pot",
        ...over,
      },
      balance,
    );
  const row = (p: TaxPotPayment) => [p.dueDate, p.amount, p.counted, p.months, p.monthly];
  const rows = (result: ReturnType<typeof pot>) => result.payments?.list.map(row);

  it("adds half the bill to January and half to July, when the bill is the first", () => {
    // Half of 3,492 is 1,746. January: 3,492 + 1,746 = 5,238, less 892 = 4,346 over 13 = 334.3, up
    // to 335. July: 1,746 over 19 = 91.9, up to 92.
    const result = withPayments("2026-12-24", { "2026/27": 3492 }, 892);
    expect(rows(result)).toEqual([
      ["2028-01-31", 5238, 892, 13, 335],
      ["2028-07-31", 1746, 0, 19, 92],
    ]);
    expect(result.payments).toMatchObject({
      list: [
        {
          bill: { taxYear: "2026/27", amount: 3492, takenOff: 0 },
          onAccount: { towards: "2027/28", amount: 1746, part: "first" },
        },
        { bill: null, onAccount: { towards: "2027/28", amount: 1746, part: "second" } },
      ],
      nothingTakenOff: ["2026/27"],
      notExpected: [],
      over: [],
      ahead: ["2027/28"],
      threshold: 1000,
    });
    expect(result.monthly).toBe(427);
    expect(result.steps).toEqual([
      { monthly: 427, until: "2028-01-31" },
      { monthly: 92, until: "2028-07-31" },
    ]);
    expect([result.bills, result.covered]).toEqual([[], false]);
    expect(result.estimateYears).toEqual(["2026/27"]);
    // Off, the same person: 3,492 - 892 = 2,600 over 13 = 200.
    const off = pot({ today: "2026-12-24", estimates: estimatesOf({ "2026/27": 3492 }) }, 892);
    expect([off.monthly, off.payments, off.bills.length]).toEqual([200, null, 1]);
  });

  it("takes what was paid on account off the next bill, and states what is over", () => {
    // 1,500 twice covers the 2,600 bill with 400 over. 4,500 - 3,650 = 850 over 1; 1,500 over 7 =
    // 214.3; 0 + 1,300 over 13 = 100; 1,300 over 19 = 68.4.
    const result = withPayments("2026-12-22", TWO_BILLS, 3650);
    expect(rows(result)).toEqual([
      ["2027-01-31", 4500, 3650, 1, 850],
      ["2027-07-31", 1500, 0, 7, 215],
      ["2028-01-31", 1300, 0, 13, 100],
      ["2028-07-31", 1300, 0, 19, 69],
    ]);
    expect(result.payments?.list[2]?.bill).toEqual({
      taxYear: "2026/27",
      amount: 2600,
      takenOff: 2600,
    });
    expect(result.payments?.over).toEqual([{ taxYear: "2026/27", amount: 400 }]);
    expect(result.payments?.nothingTakenOff).toEqual(["2025/26"]);
    expect(result.payments?.ahead).toEqual(["2027/28"]);
    expect(result.steps.map((s) => s.monthly)).toEqual([1234, 384, 169, 69]);
  });

  it("counts payments on account whose dates have passed as paid, even for a year with no records", () => {
    // 900 twice in 2026 off 3,000 = 1,200, + 1,500 = 2,700, less 892 = 1,808. 2026/27: 3,492 -
    // 3,000 = 492, + 1,746 = 2,238 over 13 = 172.2.
    const result = withPayments(
      "2026-12-24",
      { "2024/25": 1800, "2025/26": 3000, "2026/27": 3492 },
      892,
    );
    expect(rows(result)).toEqual([
      ["2027-01-31", 2700, 892, 1, 1808],
      ["2027-07-31", 1500, 0, 7, 215],
      ["2028-01-31", 2238, 0, 13, 173],
      ["2028-07-31", 1746, 0, 19, 92],
    ]);
    expect(result.monthly).toBe(2288);
    expect(result.payments?.nothingTakenOff).toEqual([]);
    // 2024/25 has no bill listed, but its estimate sets what is taken off.
    expect(result.estimateYears).toEqual(["2024/25", "2025/26", "2026/27"]);
  });

  it("rounds each half to the pound, and takes off exactly what it added", () => {
    // Half of 3,001 is 1,500.50, up to 1,501: 4,502, then 3,492 - 3,002 = 490, + 1,746 = 2,236.
    const result = withPayments("2026-12-24", { "2025/26": 3001, "2026/27": 3492 }, null);
    expect(rows(result)).toEqual([
      ["2027-01-31", 4502, 0, 1, 4502],
      ["2027-07-31", 1501, 0, 7, 215],
      ["2028-01-31", 2236, 0, 13, 172],
      ["2028-07-31", 1746, 0, 19, 92],
    ]);
  });

  it("lists July's payment after its January has passed", () => {
    // 1,500 - 600 = 900 over 4 = 225; 3,400 - 3,000 = 400, + 1,700 = 2,100 over 10 = 210; 1,700
    // over 16 = 106.3.
    const result = withPayments("2027-03-15", { "2025/26": 3000, "2026/27": 3400 }, 600);
    expect(rows(result)).toEqual([
      ["2027-07-31", 1500, 600, 4, 225],
      ["2028-01-31", 2100, 0, 10, 210],
      ["2028-07-31", 1700, 0, 16, 107],
    ]);
    expect(result.monthly).toBe(542);
  });

  it("shows the whole remainder on the due day, and drops the payment the day after", () => {
    // Pot 1,800. On the day: 4,500 - 1,800 = 2,700; 1,500 over 6; 1,300 over 12 and 18.
    const dueDay = withPayments("2027-01-31", TWO_BILLS, 1800);
    expect(dueDay.steps.map((s) => s.monthly)).toEqual([3132, 432, 182, 73]);
    // The day after: 1,500 counted in full, 300 towards 1,300: 1,000 over 11; 1,300 over 17.
    const dayAfter = withPayments("2027-02-01", TWO_BILLS, 1800);
    expect(rows(dayAfter)).toEqual([
      ["2027-07-31", 1500, 1500, 5, 0],
      ["2028-01-31", 1300, 300, 11, 91],
      ["2028-07-31", 1300, 0, 17, 77],
    ]);
    expect(dayAfter.steps).toEqual([
      { monthly: 168, until: "2028-01-31" },
      { monthly: 77, until: "2028-07-31" },
    ]);
  });

  it("keeps July's payment on 31 July and drops it the day after", () => {
    const bills = { "2025/26": 3000 };
    const over = { currentTaxYear: "2027/28" };
    expect(rows(withPayments("2027-07-31", bills, null, over))).toEqual([
      ["2027-07-31", 1500, 0, 1, 1500],
    ]);
    const after = withPayments("2027-08-01", bills, null, over);
    expect([after.monthly, rows(after)]).toEqual([null, []]);
  });

  it("is the bills alone when no estimate expects payments on account", () => {
    // 12,001 through PAYE is 80.001% of 15,001 and 82.2% of 14,601.
    const result = withPayments("2026-12-22", TWO_BILLS, 3650, { paye: 12_001 });
    expect(rows(result)).toEqual([
      ["2027-01-31", 3000, 3000, 1, 0],
      ["2028-01-31", 2600, 650, 13, 150],
    ]);
    expect(result.payments).toMatchObject({
      notExpected: ["2025/26", "2026/27"],
      ahead: [],
      over: [],
    });
    expect(result.payments?.list[0]?.onAccount).toBeNull();
    expect(result.monthly).toBe(150);
  });

  it("is covered at the payments' total, and not a penny under", () => {
    // 5,238 + 1,746 = 6,984.
    const at = withPayments("2026-12-24", { "2026/27": 3492 }, 6984);
    expect([at.monthly, at.covered, at.steps]).toEqual([0, true, []]);
    const under = withPayments("2026-12-24", { "2026/27": 3492 }, 6983.99);
    expect([under.monthly, under.covered]).toEqual([1, false]);
  });

  it("has an amount from July's payment alone, and none once nothing is listed", () => {
    // 1,500 over 5 months = 300. 2026/27 has no estimate.
    const result = withPayments("2027-02-01", { "2025/26": 3000 }, null);
    expect(result.steps).toEqual([{ monthly: 300, until: "2027-07-31" }]);
    expect(result.payments?.ahead).toEqual(["2026/27"]);
    expect(result.estimateYears).toEqual(["2025/26"]);
    expect(result.withoutEstimate).toEqual([{ taxYear: "2026/27", notice: null }]);
    const none = withPayments("2026-12-24", {}, 50);
    expect([none.monthly, none.covered, none.payments?.threshold]).toEqual([null, false, null]);
  });

  it("says nothing about a £0 bill, and is never covered by one", () => {
    const result = withPayments("2027-02-01", { "2026/27": 0 }, 50);
    expect(rows(result)).toEqual([["2028-01-31", 0, 0, 11, 0]]);
    expect(result.payments).toMatchObject({ nothingTakenOff: [], notExpected: [] });
    expect([result.monthly, result.covered]).toEqual([0, false]);
  });

  it("leaves out a year after the current one", () => {
    const result = withPayments("2026-12-24", { "2026/27": 900, "2027/28": 9000 }, null);
    expect(rows(result)).toEqual([["2028-01-31", 900, 0, 13, 70]]);
  });

  it("names in the share notice a year that only sets what is taken off", () => {
    const shown = withPayments("2026-12-24", { "2024/25": 1800, "2025/26": 3000 }, null);
    const page = { shareNotice: null, shareNotices: { "2024/25": "shares-differ" } } as const;
    expect(estimateShareNotice(page, shown)).toEqual({
      notice: "shares-differ",
      years: ["2024/25"],
    });
  });
});

describe("selectTaxPot: with something missing", () => {
  it("has no amount when no year has an estimate, and gives the engine's refusal line", () => {
    const result = pot({
      estimates: { results: {}, missing: {}, refused: { "2026/27": "No Scottish rates yet." } },
    });
    expect(result.monthly).toBeNull();
    expect(result.covered).toBe(false);
    expect(result.withoutEstimate).toEqual([
      { taxYear: "2025/26", notice: null },
      { taxYear: "2026/27", notice: "No Scottish rates yet." },
    ]);
  });

  it("does not list a past year with no estimate", () => {
    const result = pot({ today: "2027-02-01", estimates: estimatesOf({ "2026/27": 100 }) });
    expect(result.withoutEstimate).toEqual([]);
  });

  it("is never covered by bills of £0", () => {
    const result = pot({ estimates: estimatesOf({ "2025/26": 0, "2026/27": 0 }) }, 50);
    expect([result.monthly, result.covered]).toEqual([0, false]);
  });

  it("reads an account that is gone, or no longer a current or savings account, as none", () => {
    const gone = pot({ accountId: "other" }, 5600);
    expect([gone.account, gone.monthly]).toEqual([null, 3200]);
    const invested = pot({ accounts: [saver({ balance: 5600, type: "Investment" })] });
    expect([invested.account, invested.choices]).toEqual([null, []]);
  });

  it("reads the chosen account as none while it is closed, and as chosen once it is open again", () => {
    const closed = pot({ accounts: [saver({ closedOn: "2026-12-20" })] });
    expect([closed.account, closed.choices]).toEqual([null, []]);
    const reopened = pot({ accounts: [saver({ balance: 40, closedOn: null })] });
    expect(reopened.account).toEqual({ id: "pot", name: "Savings pot", counted: 40 });
  });
});

describe("estimateShareNotice", () => {
  const shareNotices = { "2024/25": "shares-differ", "2025/26": "shares-differ" } as const;

  it("is the shown year's own notice, naming no year", () => {
    const page = { shareNotice: "no-rental-property", shareNotices } as const;
    expect(estimateShareNotice(page, pot())).toEqual({ notice: "no-rental-property", years: [] });
    expect(estimateShareNotice(page, null)).toEqual({ notice: "no-rental-property", years: [] });
  });

  it("names each listed bill's year that has one, and no year without a bill", () => {
    const one = { shareNotice: null, shareNotices };
    expect(estimateShareNotice(one, pot())).toEqual({
      notice: "shares-differ",
      years: ["2025/26"],
    });
    const both = { "2025/26": "no-rental-property", "2026/27": "no-rental-property" } as const;
    expect(estimateShareNotice({ shareNotice: null, shareNotices: both }, pot())).toEqual({
      notice: "no-rental-property",
      years: ["2025/26", "2026/27"],
    });
  });

  it("is none without a tax pot, or with no listed year that has one", () => {
    expect(estimateShareNotice({ shareNotice: null, shareNotices }, null)).toBeNull();
    expect(estimateShareNotice({ shareNotice: null, shareNotices: {} }, pot())).toBeNull();
  });
});

describe("the accounts on offer", () => {
  it("offers each account that can be a pot, by id and name", () => {
    const result = pot({
      accounts: [
        saver({ id: "a", name: " Main ", type: "Current", accountSubtype: null }),
        saver({ id: "b", name: "Pension", type: "Pension", accountSubtype: null }),
        saver({ id: "c", name: "" }),
        saver({ id: "d", name: null }),
        saver({ id: null }),
      ],
    });
    expect(result.choices).toEqual([
      { id: "a", name: "Main" },
      { id: "c", name: "Account" },
      { id: "d", name: "Account" },
    ]);
  });

  it.each<[string, Partial<TaxPotAccount>, boolean]>([
    ["a savings account", {}, true],
    ["a current account", { type: "Current", accountSubtype: null }, true],
    ["a cash ISA", { accountSubtype: "cash_isa" }, true],
    ["an account with no currency saved", { currency: null }, true],
    ["a saver named after a person", { accountSubtype: null, name: "Lisa savings" }, true],
    ["a euro account", { currency: "EUR" }, false],
    ["a child's money", { childMoney: true }, false],
    ["a Junior ISA", { accountSubtype: "junior_isa" }, false],
    ["a Lifetime ISA", { accountSubtype: "lifetime_isa" }, false],
    ["a Lifetime ISA by name", { accountSubtype: null, name: "Lifetime ISA" }, false],
    ["a LISA by name", { accountSubtype: null, name: "My LISA" }, false],
    ["a Junior ISA by name", { accountSubtype: null, name: "Sam's junior isa" }, false],
    ["a JISA by name", { accountSubtype: null, name: "JISA" }, false],
    ["an investment", { type: "Investment", accountSubtype: null }, false],
    ["a credit card", { type: "Credit Card", accountSubtype: null }, false],
    ["a closed account", { closedOn: "2026-12-20" }, false],
    ["an account opened again", { closedOn: null }, true],
    ["an account with no name", { accountSubtype: null, name: null }, true],
  ])("%s: %j is %s", (_label, over, expected) => {
    expect(canBeTaxPot(saver(over))).toBe(expected);
  });
});

describe("the tax pot and a monthly record that runs on", () => {
  it("has the bill of the year between the one it started in and this one", () => {
    // Self-employed income of 2,000 a month from 10 February 2025, no salary, England.
    // 2024/25: February and March = 4,000. 2025/26 and 2026/27: 12 x 2,000 = 24,000 each.
    const records: Array<TaxRecordFields> = [
      {
        id: "clients",
        name: "Clients",
        source: "self-employed",
        type: "income",
        category: "self_employed_income",
        amount: 2000,
        frequency: "monthly",
        date: "2025-02-10",
        endDate: null,
        notes: null,
      },
    ];
    const page = selectSelfAssessmentPage({
      records,
      accounts: [],
      facts: { employmentType: "self-employed", annualSalary: 0, taxRegion: "ENGLAND" },
      chosenYear: null,
      currentTaxYear: "2026/27",
    });
    expect(page.recordYears).toEqual(["2024/25", "2025/26", "2026/27"]);
    // 24,000 less the 1,000 trading allowance and the 12,570 personal allowance = 10,430.
    // Income Tax at 20% = 2,086.00 and Class 4 at 6% = 625.80: 2,711.80, shown as 2,712.
    const result = pot({ years: page.recordYears, estimates: page.estimates });
    expect(result.bills).toMatchObject([
      { taxYear: "2025/26", bill: 2712, dueDate: "2027-01-31" },
      { taxYear: "2026/27", bill: 2712, dueDate: "2028-01-31" },
    ]);
    expect(result.withoutEstimate).toEqual([]);
  });
});
