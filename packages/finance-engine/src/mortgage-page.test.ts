// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { selectMortgagePageFromRows } from "./mortgage-page-rows.js";
import type { MortgageChoice, MortgagePageRows } from "./mortgage-page-rows.js";
import {
  btlAccountTerm,
  firstResidentialFigures,
  fixedRateEndSentence,
  formatDuration,
  formatIsoMonthYear,
  formatRate,
  isJointAccount,
  ltvFractionDigits,
  monthlyMortgagePayment,
  mortgageAccountFigures,
  mortgageLastUpdated,
  propertyForMortgage,
  rateChangeTermMonths,
  roundRateChange,
  savedMortgageFigures,
  selectMortgagePage,
  selectRateChange,
  storedMonthlyPayment,
} from "./mortgage-page.js";
import type { MortgagePageInput, MortgagePageRow, RateChange } from "./mortgage-page.js";

/**
 * The Mortgage page's sums and rules (E12 S11). Every expected value is worked out by hand beside
 * it; interest-only and 0% cases keep the payment arithmetic plain.
 */

describe("formats", () => {
  it("formatIsoMonthYear: short month in UTC, Sep not Sept, a month key without a day", () => {
    expect(formatIsoMonthYear("2027-09-01")).toBe("Sep 2027");
    expect(formatIsoMonthYear("2045-01")).toBe("Jan 2045");
    // Only the date part is read, so a late-evening time never moves the month.
    expect(formatIsoMonthYear("2027-04-30T23:30:00-05:00")).toBe("Apr 2027");
    expect(formatIsoMonthYear("2028-12-31")).toBe("Dec 2028");
    // As the chart ticks read a key: a month past 12 rolls into the next year, where the
    // plain date parser would give up.
    expect(formatIsoMonthYear("2045-13")).toBe("Jan 2046");
    expect(formatIsoMonthYear("2045-13-01")).toBe("Jan 2046");
    // Only a whole key is read as one; anything else goes to the date parser, which refuses these.
    expect(formatIsoMonthYear("x2027-09")).toBeNull();
    expect(formatIsoMonthYear("2027-09-1x")).toBeNull();
    expect(formatIsoMonthYear("someday")).toBeNull();
    expect(formatIsoMonthYear("")).toBeNull();
  });

  it("formatRate rounds to 2 places", () => {
    expect(formatRate(4.256)).toBe("4.26%");
  });

  it("formatDuration: years and months, a zero part dropped, rounding to the month", () => {
    expect(formatDuration(0.4)).toBe("0 months");
    expect(formatDuration(0.6)).toBe("1 month");
    expect(formatDuration(24)).toBe("2 years");
    expect(formatDuration(25)).toBe("2 years 1 month");
    expect(formatDuration(14)).toBe("1 year 2 months");
  });

  it.each([
    [60, 0],
    [37.5, 1],
    [38.74, 1],
    // 59.96 rounds to 60.0 at one place: no decimal shown.
    [59.96, 0],
    [33.333, 1],
  ])("ltvFractionDigits(%s) is %s", (ltv, digits) => {
    expect(ltvFractionDigits(ltv)).toBe(digits);
  });

  it("fixedRateEndSentence: months to go, one month, less than a month, ended", () => {
    expect(fixedRateEndSentence({ diffMonths: 2, date: "x" })).toBe(
      "Your fixed rate ends in 2 months.",
    );
    expect(fixedRateEndSentence({ diffMonths: 1, date: "x", ended: false })).toBe(
      "Your fixed rate ends in 1 month.",
    );
    expect(fixedRateEndSentence({ diffMonths: 0, date: "x", ended: false })).toBe(
      "Your fixed rate ends in less than a month.",
    );
    expect(fixedRateEndSentence({ diffMonths: -1, date: "x" })).toBe("Your fixed rate has ended.");
    // No ended flag: 0 months to go reads as ended.
    expect(fixedRateEndSentence({ diffMonths: 0, date: "x" })).toBe("Your fixed rate has ended.");
    expect(fixedRateEndSentence({ diffMonths: 5, date: "x", ended: true })).toBe(
      "Your fixed rate has ended.",
    );
  });
});

describe("monthlyMortgagePayment", () => {
  it("a rate of 0 is not entered: 0, even interest-only", () => {
    expect(monthlyMortgagePayment(120_000, 0, 10, "interest-only")).toBe(0);
    expect(monthlyMortgagePayment(120_000, 0, 10)).toBe(0);
  });

  it("interest-only: 120,000 x 5% / 12 = 500; repayment: 200,000 at 4% over 20 years = 1,211.96", () => {
    expect(monthlyMortgagePayment(120_000, 5, 10, "interest-only")).toBe(500);
    expect(monthlyMortgagePayment(200_000, 4, 20)).toBeCloseTo(1211.96, 2);
  });
});

describe("isJointAccount", () => {
  it("joint only when saved joint; nothing is never joint", () => {
    expect(isJointAccount(null)).toBe(false);
    expect(isJointAccount(undefined)).toBe(false);
    expect(isJointAccount({ type: "Mortgage", ownership: "joint", sharePercent: 50 })).toBe(true);
    expect(isJointAccount({ type: "Mortgage", ownership: "sole" })).toBe(false);
  });
});

describe("storedMonthlyPayment", () => {
  const rows = [
    { id: "a", monthlyContribution: 1250 },
    { id: "b", monthlyContribution: "980.5" },
    { id: "c", monthlyContribution: 0 },
    { id: "d", monthlyContribution: "none" },
    { id: "e", monthlyContribution: -5 },
    { id: "f" },
  ];
  it.each([
    ["a", 1250],
    ["b", 980.5],
    ["c", 0],
    ["d", 0],
    ["e", 0],
    ["f", 0],
    ["missing", 0],
  ])("%s reads %s", (id, payment) => {
    expect(storedMonthlyPayment(rows, id)).toBe(payment);
  });
  it("no account chosen: 0, even beside a row saved with no id", () => {
    expect(storedMonthlyPayment(rows, null)).toBe(0);
    const savedWithNoId = [{ id: null as never, monthlyContribution: 500 }];
    expect(storedMonthlyPayment(savedWithNoId, null)).toBe(0);
  });
});

const mortgage = (over: Partial<MortgagePageRow>): MortgagePageRow => ({
  id: "m1",
  name: "Mortgage",
  type: "Mortgage",
  balance: -100_000,
  ...over,
});
const property = (over: Partial<MortgagePageRow>): MortgagePageRow => ({
  id: "h1",
  name: "Home",
  type: "Property",
  balance: 300_000,
  ...over,
});

describe("propertyForMortgage", () => {
  it("residential: the linked property", () => {
    const m = mortgage({ linkedAccountId: "h2" });
    const rows = [m, property({}), property({ id: "h2", name: "Flat" })];
    expect(propertyForMortgage(rows, m, "residential")).toEqual({
      status: "one",
      account: rows[2],
    });
  });

  it("residential: a linked rental is never the home; the home is found instead", () => {
    const m = mortgage({ linkedAccountId: "r1" });
    const home = property({ accountSubtype: "home" });
    const rows = [m, home, property({ id: "r1", name: "Let", accountSubtype: "rental" })];
    expect(propertyForMortgage(rows, m, "residential")).toEqual({ status: "one", account: home });
  });

  it("residential: a link to something that is not a property is ignored", () => {
    const m = mortgage({ linkedAccountId: "cur" });
    const home = property({});
    const rows = [m, home, { id: "cur", name: "Current", type: "Current", balance: 10 }];
    expect(propertyForMortgage(rows, m, "residential")).toEqual({ status: "one", account: home });
  });

  it("residential: two possible homes are ambiguous; rows without an id are left out", () => {
    const rows = [mortgage({}), property({}), property({ id: "h2" }), property({ id: undefined })];
    expect(propertyForMortgage(rows, rows[0] as MortgagePageRow, "residential").status).toBe(
      "ambiguous",
    );
    expect(propertyForMortgage([mortgage({})], null, "residential")).toEqual({ status: "none" });
    // One home with an id and one property row without: the one home.
    const home = property({});
    expect(
      propertyForMortgage([mortgage({}), home, property({ id: undefined })], null, "residential"),
    ).toEqual({ status: "one", account: home });
  });

  it("residential: another mortgage's link does not decide this one, and its home is not offered", () => {
    const m1 = mortgage({ id: "m1", linkedAccountId: "h1" });
    const m2 = mortgage({ id: "m2" });
    const first = property({ id: "h1" });
    const other = property({ id: "h2" });
    expect(propertyForMortgage([m1, m2, first, other], m2, "residential")).toEqual({
      status: "ambiguous",
      accounts: [other],
    });
  });

  it("residential: a mortgage saved on a rental is not given another mortgage's home", () => {
    const m1 = mortgage({ id: "m1", linkedAccountId: "h1" });
    const m2 = mortgage({ id: "m2", linkedAccountId: "r1" });
    const other = property({ id: "h2" });
    const rows = [
      m1,
      m2,
      property({ id: "h1" }),
      other,
      property({ id: "r1", accountSubtype: "rental" }),
    ];
    expect(propertyForMortgage(rows, m2, "residential")).toEqual({
      status: "ambiguous",
      accounts: [other],
    });
  });

  it("buy to let: the linked property, else the one rental no other mortgage is on", () => {
    const linked = property({ id: "any", name: "Plain" });
    const b = mortgage({ id: "b1", accountSubtype: "btl_mortgage", linkedAccountId: "any" });
    expect(propertyForMortgage([b, linked], b, "btl")).toEqual({ status: "one", account: linked });

    const free = property({ id: "r1", accountSubtype: "rental" });
    const taken = property({ id: "r2", accountSubtype: "rental" });
    const other = mortgage({ id: "b2", accountSubtype: "btl_mortgage", linkedAccountId: "r2" });
    const b1 = mortgage({ id: "b1", accountSubtype: "btl_mortgage" });
    expect(propertyForMortgage([b1, other, free, taken, property({})], b1, "btl")).toEqual({
      status: "one",
      account: free,
    });
  });

  it("buy to let: its own stale link to a missing row does not take a rental from it", () => {
    const own = mortgage({ id: "b1", accountSubtype: "btl_mortgage", linkedAccountId: "gone" });
    const free = property({ id: "r1", accountSubtype: "rental" });
    expect(propertyForMortgage([own, free], own, "btl")).toEqual({ status: "one", account: free });
  });

  it("buy to let: no rental, or two free rentals", () => {
    const b = mortgage({ id: "b1", accountSubtype: "btl_mortgage" });
    expect(propertyForMortgage([b, property({})], b, "btl")).toEqual({ status: "none" });
    const r1 = property({ id: "r1", accountSubtype: "rental" });
    const r2 = property({ id: "r2", accountSubtype: "rental" });
    expect(propertyForMortgage([b, r1, r2], b, "btl")).toEqual({
      status: "ambiguous",
      accounts: [r1, r2],
    });
    expect(propertyForMortgage([r1], null, "btl")).toEqual({ status: "one", account: r1 });
  });
});

describe("saved figures", () => {
  const rows = [
    mortgage({ interestRate: 4.5, termMonths: 222, ownership: "joint", sharePercent: 50 }),
    mortgage({ id: "m2", balance: 0, interestRate: 0, termMonths: 0 }),
    mortgage({ id: "m3", balance: 50, interestRate: "x", termMonths: "x" }),
  ];

  it("savedMortgageFigures: the whole loan, the rate and the term in years; null when unset", () => {
    // Joint at 50%, but the page reads the whole 100,000. 222 months = 18.5 years.
    expect(savedMortgageFigures(rows as never, [], "m1")).toEqual({
      balance: 100_000,
      rate: 4.5,
      termYears: 18.5,
    });
    expect(savedMortgageFigures(rows as never, [], "m2")).toEqual({
      balance: null,
      rate: null,
      termYears: null,
    });
    expect(savedMortgageFigures(rows as never, [], "m3")).toEqual({
      balance: 50,
      rate: null,
      termYears: null,
    });
    expect(savedMortgageFigures(rows as never, [], "none")).toEqual({
      balance: null,
      rate: null,
      termYears: null,
    });
  });

  it("mortgageAccountFigures: unset figures read 0", () => {
    expect(mortgageAccountFigures(rows as never, [], "m1")).toEqual({
      balance: 100_000,
      rate: 4.5,
      term: 18.5,
    });
    expect(mortgageAccountFigures(rows as never, [], "m3")).toEqual({
      balance: 50,
      rate: 0,
      term: 0,
    });
    expect(mortgageAccountFigures([mortgage({ interestRate: -2 })] as never, [], "m1").rate).toBe(
      0,
    );
    expect(mortgageAccountFigures(rows as never, [], "gone")).toEqual({
      balance: 0,
      rate: 0,
      term: 0,
    });
  });

  it("firstResidentialFigures skips buy to let and rows without an id", () => {
    expect(
      firstResidentialFigures(
        [
          mortgage({ id: undefined, balance: -1 }),
          mortgage({ id: "b", accountSubtype: "btl_mortgage", balance: -2 }),
          { id: "p", type: "Property", balance: 3 },
          mortgage({ id: "r", balance: -70_000, interestRate: 3, termMonths: 60 }),
        ] as never,
        [],
        9,
      ),
    ).toEqual({ accountId: "r", loanAmount: 70_000, interestRate: 3, remainingTerm: 5 });
  });

  it("btlAccountTerm: the one buy-to-let mortgage's term, else 0", () => {
    const btl = (over: { termMonths?: unknown }) => ({
      type: "Mortgage",
      accountSubtype: "btl_mortgage",
      ...over,
    });
    // 120 months = 10 years.
    expect(btlAccountTerm([btl({ termMonths: 120 }), { type: "Mortgage", termMonths: 60 }])).toBe(
      10,
    );
    expect(btlAccountTerm([btl({ termMonths: 120 }), btl({ termMonths: 60 })])).toBe(0);
    expect(btlAccountTerm([btl({})])).toBe(0);
    expect(btlAccountTerm([btl({ termMonths: -12 })])).toBe(0);
    expect(btlAccountTerm([{ type: "Property", accountSubtype: "rental", termMonths: 12 }])).toBe(
      0,
    );
  });
});

describe("mortgageLastUpdated", () => {
  const details = [
    { accountId: "m1", year: 2026, month: 10 },
    { accountId: "m1", year: 2026, month: 11 },
    { accountId: "m1", year: 2025, month: 12 },
    { accountId: "other", year: 2027, month: 1 },
  ];

  it("this session's save first", () => {
    expect(
      mortgageLastUpdated({
        savedAt: "2026-12-02T12:00:00Z",
        selectedAccountId: "m1",
        details,
        profileUpdatedAt: "2026-01-01T12:00:00Z",
      }),
    ).toEqual({ kind: "day", iso: "2026-12-02T12:00:00Z" });
  });

  it("else the newest recorded month for the chosen account", () => {
    // Nov 2026 (2026 x 12 + 11) is later than Oct 2026 and Dec 2025; another account's is not read.
    expect(
      mortgageLastUpdated({ savedAt: "not a date", selectedAccountId: "m1", details }),
    ).toEqual({ kind: "month", year: 2026, month: 11 });
    expect(
      mortgageLastUpdated({
        savedAt: null,
        selectedAccountId: "m1",
        details: [
          { accountId: "m1", year: 2026, month: 3 },
          { accountId: "m1", year: 2026, month: 3 },
        ],
      }),
    ).toEqual({ kind: "month", year: 2026, month: 3 });
  });

  it("else when the profile was last changed, else nothing", () => {
    expect(
      mortgageLastUpdated({
        savedAt: null,
        selectedAccountId: "m9",
        details,
        profileUpdatedAt: "2026-11-20T12:00:00Z",
      }),
    ).toEqual({ kind: "day", iso: "2026-11-20T12:00:00Z" });
    expect(
      mortgageLastUpdated({
        savedAt: null,
        selectedAccountId: null,
        details,
        profileUpdatedAt: "2026-11-20T12:00:00Z",
      }),
    ).toEqual({ kind: "day", iso: "2026-11-20T12:00:00Z" });
    expect(mortgageLastUpdated({ savedAt: null, selectedAccountId: null, details })).toBeNull();
    expect(
      mortgageLastUpdated({
        savedAt: "",
        selectedAccountId: null,
        details,
        profileUpdatedAt: "soon",
      }),
    ).toBeNull();
  });
});

const input = (over: Partial<MortgagePageInput>): MortgagePageInput => ({
  accounts: [],
  details: [],
  profile: null,
  category: "residential",
  selectedAccountId: null,
  loanAmount: 0,
  interestRate: 0,
  remainingTerm: 0,
  fixedRateEnds: [],
  savedAt: null,
  ...over,
});

describe("selectMortgagePage", () => {
  const jointMortgage = mortgage({
    balance: -200_000,
    interestRate: 4,
    termMonths: 240,
    monthlyContribution: 1200,
    ownership: "joint",
    sharePercent: 50,
    linkedAccountId: "h1",
  });
  const jointHome = property({ balance: 400_000, ownership: "joint", sharePercent: 50 });
  const complete = input({
    accounts: [jointMortgage, jointHome],
    profile: { updatedAt: "2026-11-20T12:00:00Z" },
    selectedAccountId: "m1",
    loanAmount: 200_000,
    interestRate: 4,
    remainingTerm: 20,
    fixedRateEnds: [{ accountId: "m1", date: "2027-04-30", monthsRemaining: 4, ended: false }],
  });

  it("complete, joint, payment saved, fix ending in 4 months", () => {
    const page = selectMortgagePage(complete);
    expect(page).toMatchObject({
      isBtl: false,
      storedPayment: 1200,
      heroIsPayment: true,
      heroSubline: "Fixed until Apr 2027",
      refinanceWarning: { diffMonths: 4, ended: false, date: "2027-04-30" },
      // Whole loan over whole value: 200,000 / 400,000 = 50%.
      loanToValue: { percent: 50, fractionDigits: 0 },
      loanToValueGap: null,
      savedPropertyValue: 400_000,
      mortgageSharePercent: 50,
      homeSharePercent: 50,
      homeEquity: {
        homeValue: 400_000,
        homeSharePercent: 50,
        mortgageBalance: 200_000,
        mortgageSharePercent: 50,
      },
      jointBalance: true,
      mortgageType: "repayment",
      pagePayment: 1200,
      missingMortgageDetails: [],
      isComplete: true,
      hasResidential: true,
      hasBtl: false,
      showCategoryTabs: false,
      noAccount: false,
      assumesNoMortgage: false,
      lastUpdated: { kind: "day", iso: "2026-11-20T12:00:00Z" },
    });
    // 200,000 at 4% over 20 years: 1,211.96 worked out, 1,212 as a plain figure.
    expect(page.currentMonthlyPayment).toBeCloseTo(1211.96, 2);
    expect(page.knownMonthlyPayment).toBeCloseTo(1211.96, 2);
    expect(page.partialFigures).toEqual([
      { kind: "balance", value: 200_000 },
      { kind: "payment", value: 1212 },
    ]);
    expect(page.homeRow).toBe(jointHome);
    expect(page.selectedMortgageRow).toBe(jointMortgage);
    expect(page.selectedAccount).toBe(jointMortgage);
    expect(page.categoryAccounts).toEqual([jointMortgage]);
    expect(page.mortgageAccounts).toEqual([jointMortgage]);
    expect(page.btlMortgageAccounts).toEqual([]);
  });

  it("the fix-end line: 6 months away yes, 7 no, ended yes; the subline says ended", () => {
    const fix = (monthsRemaining: number, ended = false) =>
      selectMortgagePage({
        ...complete,
        fixedRateEnds: [{ accountId: "m1", date: "2027-06-30", monthsRemaining, ended }],
      });
    expect(fix(6).refinanceWarning).toEqual({ diffMonths: 6, ended: false, date: "2027-06-30" });
    expect(fix(7).refinanceWarning).toBeNull();
    expect(fix(7).heroSubline).toBe("Fixed until Jun 2027");
    expect(fix(0, true).refinanceWarning).toEqual({
      diffMonths: 0,
      ended: true,
      date: "2027-06-30",
    });
    expect(fix(0, true).heroSubline).toBe("Fixed rate has ended");
  });

  it("another account's fix end, or an unreadable date: the repayment type instead", () => {
    expect(
      selectMortgagePage({
        ...complete,
        fixedRateEnds: [{ accountId: "m2", date: "2027-04-30", monthsRemaining: 1, ended: false }],
      }),
    ).toMatchObject({
      heroSubline: "Repayment mortgage",
      refinanceWarning: null,
      selectedFixEnd: null,
    });
    expect(
      selectMortgagePage({
        ...complete,
        fixedRateEnds: [{ accountId: "m1", date: "bad", monthsRemaining: 9, ended: false }],
      }).heroSubline,
    ).toBe("Repayment mortgage");
  });

  it("no payment saved, sole, interest-only saved on the account: the balance is the hero", () => {
    // 150,000 x 4.8% / 12 = 600 a month, interest only.
    const page = selectMortgagePage(
      input({
        accounts: [
          mortgage({ balance: -150_000, repaymentType: "interest-only" }),
          property({ balance: 400_000 }),
        ],
        selectedAccountId: "m1",
        loanAmount: 150_000,
        interestRate: 4.8,
        remainingTerm: 15,
      }),
    );
    expect(page).toMatchObject({
      storedPayment: 0,
      heroIsPayment: false,
      heroSubline: "Interest-only mortgage",
      mortgageType: "interest-only",
      currentMonthlyPayment: 600,
      pagePayment: 600,
      jointBalance: false,
      mortgageSharePercent: null,
      homeSharePercent: null,
      // 150,000 / 400,000 = 37.5%.
      loanToValue: { percent: 37.5, fractionDigits: 1 },
    });
  });

  it("two residential mortgages: loan to value on the chosen one, to 1 place", () => {
    // 100,000 / 300,000 = 33.33...% -> 33.3%. With both mortgages it would be 120,000 (40%).
    const page = selectMortgagePage(
      input({
        accounts: [mortgage({}), mortgage({ id: "m2", balance: -20_000 }), property({})],
        selectedAccountId: "m1",
        loanAmount: 100_000,
        interestRate: 4,
        remainingTerm: 10,
      }),
    );
    expect(page.loanToValue).toEqual({ percent: 33.3, fractionDigits: 1 });
  });

  it("buy to let beside a home: its own loan over its rental, never the home's figure", () => {
    // Buy to let 150,000 / 250,000 = 60%; the home's would be 100,000 / 300,000 = 33.3%.
    const page = selectMortgagePage(
      input({
        accounts: [
          mortgage({}),
          property({}),
          mortgage({
            id: "b1",
            accountSubtype: "btl_mortgage",
            balance: -150_000,
            linkedAccountId: "r1",
          }),
          property({ id: "r1", accountSubtype: "rental", balance: 250_000 }),
        ],
        category: "btl",
        selectedAccountId: "b1",
        loanAmount: 150_000,
        interestRate: 5,
      }),
    );
    expect(page.loanToValue).toEqual({ percent: 60, fractionDigits: 0 });
  });

  it("buy to let with no balance held: no loan to value though the rental has a value", () => {
    const page = selectMortgagePage(
      input({
        accounts: [
          mortgage({ id: "b1", accountSubtype: "btl_mortgage", linkedAccountId: "r1" }),
          property({ id: "r1", accountSubtype: "rental", balance: 250_000 }),
        ],
        category: "btl",
        selectedAccountId: "b1",
        loanAmount: 0,
        interestRate: 5,
      }),
    );
    expect(page.loanToValue).toBeNull();
    expect(page.savedPropertyValue).toBe(250_000);
  });

  it("no home value: loan to value left out, the reason named; no equity row", () => {
    const page = selectMortgagePage(
      input({
        accounts: [mortgage({ ownership: "joint", sharePercent: 40 })],
        selectedAccountId: "m1",
        loanAmount: 100_000,
        interestRate: 4,
        remainingTerm: 10,
      }),
    );
    expect(page).toMatchObject({
      loanToValue: null,
      loanToValueGap: "no-home-value",
      homeEquity: null,
      savedPropertyValue: 0,
      // With no property, a typed value would be saved at the mortgage's share.
      homeSharePercent: 40,
    });
  });

  it("two possible homes: ambiguous, no equity row even with a value saved", () => {
    const page = selectMortgagePage(
      input({
        accounts: [mortgage({}), property({}), property({ id: "h2" })],
        selectedAccountId: "m1",
        loanAmount: 100_000,
        interestRate: 4,
        remainingTerm: 10,
      }),
    );
    expect(page).toMatchObject({
      homeAmbiguous: true,
      homeRow: null,
      loanToValue: null,
      loanToValueGap: "ambiguous-home",
      homeEquity: null,
    });
  });

  it("buy to let: no payment saved read, interest-only, loan to value over the rental", () => {
    const btl = mortgage({
      id: "b1",
      accountSubtype: "btl_mortgage",
      balance: -150_000,
      monthlyContribution: 700,
      linkedAccountId: "r1",
    });
    const rental = property({ id: "r1", accountSubtype: "rental", balance: 250_000 });
    const page = selectMortgagePage(
      input({
        accounts: [btl, rental, mortgage({ id: "m1" })],
        category: "btl",
        selectedAccountId: "b1",
        loanAmount: 150_000,
        interestRate: 5,
        remainingTerm: 0,
        fixedRateEnds: [{ accountId: "b1", date: "2027-01-31", monthsRemaining: 1, ended: false }],
      }),
    );
    expect(page).toMatchObject({
      isBtl: true,
      storedPayment: 0,
      mortgageType: "interest-only",
      // 150,000 x 5% / 12 = 625.
      currentMonthlyPayment: 625,
      // No years left asked for buy to let.
      missingMortgageDetails: [],
      isComplete: true,
      heroSubline: "Buy to let, interest-only",
      refinanceWarning: null,
      // 150,000 / 250,000 = 60%.
      loanToValue: { percent: 60, fractionDigits: 0 },
      hasResidential: true,
      hasBtl: true,
      showCategoryTabs: true,
    });
    expect(page.categoryAccounts).toEqual([btl]);
    expect(page.rentalProperties).toEqual([rental]);
    expect(page.partialFigures).toEqual([
      { kind: "balance", value: 150_000 },
      { kind: "payment", value: 625 },
    ]);
  });

  it("buy to let with repayment saved, and loan to value without a rental or with two", () => {
    const btl = mortgage({ id: "b1", accountSubtype: "btl_mortgage", repaymentType: "repayment" });
    const base = input({
      category: "btl",
      selectedAccountId: "b1",
      loanAmount: 100_000,
      interestRate: 5,
    });
    expect(selectMortgagePage({ ...base, accounts: [btl] })).toMatchObject({
      heroSubline: "Buy to let, repayment",
      loanToValueGap: "no-property-value",
    });
    expect(
      selectMortgagePage({
        ...base,
        accounts: [
          btl,
          property({ id: "r1", accountSubtype: "rental" }),
          property({ id: "r2", accountSubtype: "rental" }),
        ],
      }).loanToValueGap,
    ).toBe("ambiguous-rental");
  });

  it("a buy to let page whose chosen id is a residential mortgage: not its selected account", () => {
    const page = selectMortgagePage(
      input({
        accounts: [mortgage({ ownership: "joint", sharePercent: 50 })],
        category: "btl",
        selectedAccountId: "m1",
      }),
    );
    expect(page.selectedAccount).toBeNull();
    expect(page.jointBalance).toBe(false);
    expect(page.selectedMortgageRow?.id).toBe("m1");
  });

  it("partial: what is missing, in order, and at most two plain figures in order", () => {
    expect(
      selectMortgagePage(input({ accounts: [mortgage({})], selectedAccountId: "m1" })),
    ).toMatchObject({
      missingMortgageDetails: ["balance", "interest rate", "years left"],
      isComplete: false,
      partialFigures: [],
      currentMonthlyPayment: 0,
      knownMonthlyPayment: null,
      pagePayment: null,
    });
    // Rate and term only: rate, then years left.
    expect(
      selectMortgagePage(
        input({
          accounts: [mortgage({})],
          selectedAccountId: "m1",
          interestRate: 4,
          remainingTerm: 25,
        }),
      ).partialFigures,
    ).toEqual([
      { kind: "rate", value: 4 },
      { kind: "yearsLeft", value: 25 },
    ]);
    // Balance and term, no rate: no payment can be worked out.
    expect(
      selectMortgagePage(
        input({
          accounts: [mortgage({})],
          selectedAccountId: "m1",
          loanAmount: 9,
          remainingTerm: 2,
        }),
      ),
    ).toMatchObject({
      missingMortgageDetails: ["interest rate"],
      partialFigures: [
        { kind: "balance", value: 9 },
        { kind: "yearsLeft", value: 2 },
      ],
    });
  });

  it("no mortgage account: assumes nothing unless the profile says there is one", () => {
    expect(selectMortgagePage(input({}))).toMatchObject({
      noAccount: true,
      assumesNoMortgage: true,
      hasResidential: false,
      hasBtl: false,
      storedPayment: 0,
    });
    expect(selectMortgagePage(input({ profile: { hasMortgage: true } }))).toMatchObject({
      assumesNoMortgage: false,
      hasResidential: true,
    });
    expect(selectMortgagePage(input({ profile: { housingStatus: "mortgage" } }))).toMatchObject({
      assumesNoMortgage: true,
      hasResidential: true,
    });
    expect(
      selectMortgagePage(input({ profile: { housingStatus: "renting" } })).hasResidential,
    ).toBe(false);
  });

  it("a rental property alone counts as buy to let; the tabs need both kinds", () => {
    const page = selectMortgagePage(
      input({ accounts: [property({ id: "r1", accountSubtype: "rental" })] }),
    );
    expect(page).toMatchObject({ hasBtl: true, hasResidential: false, showCategoryTabs: false });
  });

  it("this session's save is the last updated date", () => {
    expect(
      selectMortgagePage({ ...complete, savedAt: "2026-12-02T12:00:00Z" }).lastUpdated,
    ).toEqual({
      kind: "day",
      iso: "2026-12-02T12:00:00Z",
    });
  });
});

const shown = (
  accounts: MortgagePageRows["accounts"],
  choice: MortgageChoice | null,
  rest: Partial<MortgagePageRows> = {},
) => {
  const page = selectMortgagePageFromRows({
    accounts,
    choice,
    today: new Date("2026-12-02T12:00:00Z"),
    ...rest,
  });
  return [page.category, page.selectedAccountId, page.loanAmount, page.interestRate];
};

describe("selectMortgagePageFromRows", () => {
  const today = new Date("2026-12-02T12:00:00Z");

  it("residential first: the first mortgage's saved figures and its fix end from today", () => {
    // 2027-04-30 from 2 Dec 2026: 4 whole months.
    const page = selectMortgagePageFromRows({
      accounts: [
        {
          id: "m1",
          name: "Mortgage",
          type: "Mortgage",
          balance: -186_000,
          interestRate: 4.5,
          termMonths: 218,
          monthlyContribution: 1250,
          fixedRateEndDate: "2027-04-30",
        },
        { id: "h1", name: "Home", type: "Property", balance: 310_000 },
      ],
      details: [{ accountId: "m1", year: 2026, month: 11, value: -186_000 }],
      profile: { hasMortgage: true },
      today,
    });
    expect(page).toMatchObject({
      category: "residential",
      selectedAccountId: "m1",
      loanAmount: 186_000,
      interestRate: 4.5,
      remainingTerm: 218 / 12,
      heroIsPayment: true,
      storedPayment: 1250,
      heroSubline: "Fixed until Apr 2027",
      refinanceWarning: { diffMonths: 4, ended: false, date: "2027-04-30" },
      // 186,000 / 310,000 = 60%.
      loanToValue: { percent: 60, fractionDigits: 0 },
      lastUpdated: { kind: "month", year: 2026, month: 11 },
    });
  });

  it("no balance saved: the profile's mortgage balance stands in", () => {
    const page = selectMortgagePageFromRows({
      accounts: [{ id: "m1", name: "Mortgage", type: "Mortgage", balance: 0 }],
      profile: { mortgageBalance: 90_000 },
      today,
    });
    expect(page.loanAmount).toBe(90_000);
    expect(page.missingMortgageDetails).toEqual(["interest rate", "years left"]);
  });

  it("buy to let only: lands on the first buy-to-let mortgage", () => {
    const page = selectMortgagePageFromRows({
      accounts: [
        {
          id: "b1",
          name: "Flat",
          type: "Mortgage",
          accountSubtype: "btl_mortgage",
          balance: -150_000,
          interestRate: 5,
          termMonths: 120,
        },
        { id: "b2", name: "Flat 2", type: "Mortgage", accountSubtype: "btl_mortgage", balance: -1 },
      ],
      today,
    });
    expect(page).toMatchObject({
      category: "btl",
      selectedAccountId: "b1",
      loanAmount: 150_000,
      interestRate: 5,
      remainingTerm: 10,
      isBtl: true,
      currentMonthlyPayment: 625,
    });
  });

  it("a rental property alone: the buy to let view with nothing chosen", () => {
    const page = selectMortgagePageFromRows({
      accounts: [{ id: "r1", name: "Let", type: "Property", accountSubtype: "rental", balance: 1 }],
      today,
    });
    expect(page).toMatchObject({
      category: "btl",
      selectedAccountId: null,
      loanAmount: 0,
      interestRate: 0,
      remainingTerm: 0,
      noAccount: true,
    });
  });

  it("opens on buy to let when the only mortgage account is one, whatever the profile says", () => {
    const flat = {
      id: "b1",
      name: "Flat",
      type: "Mortgage",
      accountSubtype: "btl_mortgage",
      balance: -150_000,
      interestRate: 5,
    };
    const profile = { hasMortgage: true, housingStatus: "mortgage", mortgageBalance: 150_000 };
    expect(shown([flat], null, { profile })).toEqual(["btl", "b1", 150_000, 5]);
    expect(shown([flat], { category: "residential", accountId: null }, { profile })[0]).toBe(
      "residential",
    );
    const home = { id: "m1", name: "Home", type: "Mortgage", balance: -1000, interestRate: 4 };
    expect(shown([flat, home], null, { profile })).toEqual(["residential", "m1", 1000, 4]);
  });

  describe("the person's choice", () => {
    const home = {
      id: "m1",
      type: "Mortgage",
      balance: -100_000,
      interestRate: 4,
      termMonths: 240,
    };
    const second = {
      id: "m2",
      type: "Mortgage",
      balance: -20_000,
      interestRate: 3,
      termMonths: 60,
    };
    const flat = {
      id: "b1",
      type: "Mortgage",
      accountSubtype: "btl_mortgage",
      balance: -150_000,
      interestRate: 5,
    };

    it("shows the mortgage picked, by kind and id", () => {
      const rows = [home, second, flat];
      expect(shown(rows, { category: "residential", accountId: "m2" })).toEqual([
        "residential",
        "m2",
        20_000,
        3,
      ]);
      expect(shown(rows, { category: "btl", accountId: null })).toEqual(["btl", "b1", 150_000, 5]);
    });

    it("a picked mortgage no longer in the rows gives way to the first of its kind", () => {
      const picked = { category: "residential", accountId: "m1" } as const;
      expect(shown([second, flat], picked)).toEqual(["residential", "m2", 20_000, 3]);
      // Changed to the other kind counts as gone too.
      expect(shown([{ ...home, accountSubtype: "btl_mortgage" }, second], picked)).toEqual([
        "residential",
        "m2",
        20_000,
        3,
      ]);
    });

    it("the last mortgage of the picked kind gone: the other kind is shown", () => {
      expect(shown([home], { category: "btl", accountId: "b1" })).toEqual([
        "residential",
        "m1",
        100_000,
        4,
      ]);
      expect(shown([flat], { category: "residential", accountId: "m1" })).toEqual([
        "btl",
        "b1",
        150_000,
        5,
      ]);
    });

    it("the profile's balance stands in for the first residential mortgage only", () => {
      const rows = [
        { ...home, balance: 0 },
        { ...second, balance: 0 },
      ];
      const profile = { profile: { mortgageBalance: 90_000 } };
      expect(shown(rows, { category: "residential", accountId: "m1" }, profile)[2]).toBe(90_000);
      expect(shown(rows, { category: "residential", accountId: "m2" }, profile)[2]).toBe(0);
    });

    it("dates the page from the last save only while that mortgage is shown", () => {
      const at = "2026-12-02T12:00:00Z";
      const rows = { accounts: [home, second], today, lastSave: { accountId: "m1", at } };
      expect(selectMortgagePageFromRows(rows).lastUpdated).toEqual({ kind: "day", iso: at });
      expect(
        selectMortgagePageFromRows({
          ...rows,
          choice: { category: "residential", accountId: "m2" },
        }).lastUpdated,
      ).toBeNull();
    });
  });

  it("a renter: the residential empty state, assuming nothing", () => {
    const page = selectMortgagePageFromRows({
      accounts: null,
      details: null,
      profile: null,
      today,
    });
    expect(page).toMatchObject({
      category: "residential",
      selectedAccountId: null,
      noAccount: true,
      assumesNoMortgage: true,
    });
  });
});

/** The comparison, failing the test when there is none. */
const known = (change: RateChange | null): RateChange => {
  if (!change) {
    throw new Error("expected a rate change");
  }
  return change;
};

describe("the rate change tool", () => {
  it("rateChangeTermMonths: whole months; interest-only with no term reads 12", () => {
    expect(rateChangeTermMonths(18.2, "repayment")).toBe(218);
    expect(rateChangeTermMonths(null, "interest-only")).toBe(12);
    expect(rateChangeTermMonths(0, "interest-only")).toBe(12);
    expect(rateChangeTermMonths(null, "repayment")).toBe(0);
    expect(rateChangeTermMonths(-1, "repayment")).toBe(0);
  });

  const base = {
    loanGbp: 120_000,
    annualRatePct: 5,
    termYears: 10,
    deltaPct: 1,
    mortgageType: "interest-only" as const,
    fixEnd: null,
    currentMonthlyPaymentGbp: null,
  };

  it("1 point either way from today: 500, 600 (+100) and 400 (-100) interest-only", () => {
    const change = selectRateChange(base);
    expect(change?.balanceAtFixEndGbp).toBeNull();
    expect(change?.fixEndDate).toBeNull();
    expect(change?.rates).toMatchObject({
      baseRatePct: 5,
      higherRatePct: 6,
      lowerRatePct: 4,
      baseMonthlyPaymentGbp: 500,
      higherMonthlyPaymentGbp: 600,
      lowerMonthlyPaymentGbp: 400,
    });
    expect(roundRateChange(known(change).rates)).toEqual({
      base: 500,
      higher: 600,
      higherChange: 100,
      lower: 400,
      lowerChange: 100,
      lowerSame: false,
    });
  });

  it("a future fix end inside the term: compared from the balance then", () => {
    // Interest-only, so the balance at the fix end is still 120,000.
    const change = selectRateChange({
      ...base,
      fixEnd: { date: "2027-11-30", monthsRemaining: 11, ended: false },
    });
    expect(change?.balanceAtFixEndGbp).toBe(120_000);
    expect(change?.fixEndDate).toBe("2027-11-30");
  });

  it.each([
    ["the fix has ended", { date: "2026-10-31", monthsRemaining: 0, ended: true }],
    ["the fix ends this month", { date: "2026-12-20", monthsRemaining: 0, ended: false }],
    // Term 12 months, fix 12 months away: the term is not longer than the fix.
    ["the fix outlasts the term", { date: "2027-12-02", monthsRemaining: 12, ended: false }],
  ])("compared from today when %s", (_name, fixEnd) => {
    const change = selectRateChange({ ...base, termYears: 1, fixEnd });
    expect(change?.balanceAtFixEndGbp).toBeNull();
    expect(change?.fixEndDate).toBeNull();
  });

  it("not until loan, rate and (repayment) term are known; a rate of 0 is allowed here", () => {
    expect(selectRateChange({ ...base, loanGbp: null })).toBeNull();
    expect(selectRateChange({ ...base, loanGbp: 0 })).toBeNull();
    expect(selectRateChange({ ...base, annualRatePct: null })).toBeNull();
    expect(selectRateChange({ ...base, annualRatePct: -0.5 })).toBeNull();
    expect(selectRateChange({ ...base, mortgageType: "repayment", termYears: null })).toBeNull();
    expect(selectRateChange({ ...base, mortgageType: "repayment", termYears: 0 })).toBeNull();
    // Interest-only needs no term.
    expect(selectRateChange({ ...base, termYears: null })).not.toBeNull();
    // 120,000 over 10 years at 0% is 1,000 a month; 1 point lower is floored at 0%, the same.
    const zero = selectRateChange({ ...base, annualRatePct: 0, mortgageType: "repayment" });
    expect(roundRateChange(known(zero).rates)).toMatchObject({
      base: 1000,
      lowerSame: true,
      lowerChange: 0,
    });
  });

  it("roundRateChange rounds each figure to the pound; a fall under 50p is not the same", () => {
    expect(
      roundRateChange({
        baseRatePct: 4,
        higherRatePct: 5,
        lowerRatePct: 3,
        deltaPct: 1,
        baseMonthlyPaymentGbp: 1250.5,
        higherMonthlyPaymentGbp: 1342.49,
        lowerMonthlyPaymentGbp: 1162.51,
        higherDeltaMonthlyGbp: 91.99,
        lowerDeltaMonthlyGbp: -0.3,
      }),
    ).toEqual({
      base: 1251,
      higher: 1342,
      higherChange: 92,
      lower: 1163,
      lowerChange: 0,
      lowerSame: false,
    });
  });
});
