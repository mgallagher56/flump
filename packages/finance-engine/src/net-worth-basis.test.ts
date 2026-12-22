import { describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_NET_WORTH_BASIS,
  joinNetWorthLeftOut,
  netWorthBasisFromProfile,
  netWorthChoicesAvailable,
  resolveNetWorthScope,
} from "./net-worth-basis.js";
import type { NetWorthBasis } from "./net-worth-basis.js";
import { PERSONAS } from "./picture/__fixtures__/index.js";
import type { PersonaName } from "./picture/__fixtures__/index.js";
import { buildFinancialPicture, financialPictureInputFromRows } from "./picture/build.js";
import { selectNetWorth } from "./picture/selectors/portfolio-totals.js";
import { PortfolioSnapshot } from "./portfolio.js";
import type { RawAccount, RawAccountDetail } from "./portfolio.js";
import { selectNetWorthSeries } from "./snapshots.js";

const basis = (countProperty: boolean, countStudentLoan: boolean): NetWorthBasis => ({
  countProperty,
  countStudentLoan,
  countPension: true,
});

// The spec's worked example: home 300k, mortgage 186k, student loan 25k, savings 20k.
const example: Array<RawAccount> = [
  { id: "home", name: "Home", type: "Property", balance: 300_000 },
  { id: "mort", name: "Residential Mortgage", type: "Mortgage", balance: 186_000 },
  { id: "sl", name: "Student loan", type: "Student Loan", balance: 25_000 },
  { id: "sav", name: "Savings", type: "Saving", balance: 20_000 },
];

const totals = (
  accounts: Array<RawAccount>,
  b: NetWorthBasis,
  details: Array<RawAccountDetail> = [],
) => selectNetWorth(new PortfolioSnapshot(accounts, details), b);

describe("netWorthBasisFromProfile", () => {
  it("is today's behaviour when the profile or a field is missing", () => {
    expect(netWorthBasisFromProfile(null)).toEqual(DEFAULT_NET_WORTH_BASIS);
    expect(netWorthBasisFromProfile(undefined)).toEqual(DEFAULT_NET_WORTH_BASIS);
    // The defaults, written out: property counts, student loans and pensions do not.
    expect(netWorthBasisFromProfile({})).toEqual({
      countProperty: true,
      countStudentLoan: false,
      countPension: false,
    });
    expect(netWorthBasisFromProfile({ netWorthCountsStudentLoan: true })).toEqual({
      countProperty: true,
      countStudentLoan: true,
      countPension: false,
    });
    expect(netWorthBasisFromProfile({ netWorthCountsProperty: false })).toEqual({
      countProperty: false,
      countStudentLoan: false,
      countPension: false,
    });
    expect(netWorthBasisFromProfile({ netWorthCountsPension: true })).toEqual({
      countProperty: true,
      countStudentLoan: false,
      countPension: true,
    });
    // A null column (never saved) is the default, not "off".
    expect(netWorthBasisFromProfile({ netWorthCountsPension: null }).countPension).toBe(false);
  });

  it("feeds the picture input from saved rows", () => {
    const input = financialPictureInputFromRows({
      profile: { netWorthCountsProperty: false, netWorthCountsStudentLoan: true },
      accounts: example,
    });
    expect(input.netWorthBasis).toEqual({
      countProperty: false,
      countStudentLoan: true,
      countPension: false,
    });
    expect(buildFinancialPicture(input).netWorth.netWorth).toBe(-5000);
  });
});

describe("the four combinations (worked example)", () => {
  it.each([
    [true, false, 134_000, 320_000, 186_000, ["studentLoan"]],
    [true, true, 109_000, 320_000, 211_000, []],
    [false, false, 20_000, 20_000, 0, ["property", "mortgage", "studentLoan"]],
    [false, true, -5000, 20_000, 25_000, ["property", "mortgage"]],
  ] as const)(
    "property %s, student loan %s: net worth %d",
    (p, s, netWorth, assets, liabilities, leftOut) => {
      const nw = totals(example, basis(p, s));
      expect(nw.netWorth).toBe(netWorth);
      expect(nw.totalAssets).toBe(assets);
      expect(nw.totalLiabilities).toBe(liabilities);
      expect(nw.totalAssets - nw.totalLiabilities).toBe(nw.netWorth);
      expect(nw.leftOut).toEqual(leftOut);
      expect(nw.basis).toEqual(basis(p, s));
      // The category parts are the saved amounts whatever the basis.
      expect(nw.property).toBe(300_000);
      expect(nw.studentLoans).toBe(25_000);
    },
  );

  it("never puts a student loan in consumer debt or the payoff set", () => {
    const snap = new PortfolioSnapshot(example);
    expect(snap.getTotalConsumerDebt()).toBe(0);
    expect(snap.toDebtItems()).toEqual([]);
  });

  it("joins the leave-out items in fixed order with commas and 'or'", () => {
    expect(joinNetWorthLeftOut(["property", "mortgage", "studentLoan"])).toBe(
      "property, mortgage or student loan",
    );
    expect(joinNetWorthLeftOut(["property", "mortgage"])).toBe("property or mortgage");
    expect(joinNetWorthLeftOut(["studentLoan"])).toBe("student loan");
    expect(joinNetWorthLeftOut(["homeValueMissing"])).toBe("");
    expect(joinNetWorthLeftOut([])).toBe("");
  });
});

describe("edge cases", () => {
  it("a mortgage with no home value still counts, and reports homeValueMissing", () => {
    const accounts: Array<RawAccount> = [
      { id: "mort", name: "Mortgage", type: "Mortgage", balance: 186_000 },
      { id: "sav", name: "Savings", type: "Saving", balance: 20_000 },
    ];
    const on = totals(accounts, DEFAULT_NET_WORTH_BASIS);
    expect(on.netWorth).toBe(-166_000);
    expect(on.leftOut).toEqual(["homeValueMissing"]);
    // Property off: neither side counts, and there is no home value to ask for.
    const off = totals(accounts, basis(false, false));
    expect(off.netWorth).toBe(20_000);
    expect(off.leftOut).toEqual(["mortgage"]);
  });

  it("a Property account at £0 counts as a missing home value", () => {
    const accounts: Array<RawAccount> = [
      { id: "home", name: "Home", type: "Property", balance: 0 },
      { id: "mort", name: "Mortgage", type: "Mortgage", balance: 100_000 },
    ];
    expect(totals(accounts, DEFAULT_NET_WORTH_BASIS).leftOut).toEqual(["homeValueMissing"]);
  });

  it("a paid-off mortgage with no home value does not ask for one", () => {
    const accounts: Array<RawAccount> = [
      { id: "mort", name: "Mortgage", type: "Mortgage", balance: 0 },
    ];
    expect(totals(accounts, DEFAULT_NET_WORTH_BASIS).leftOut).toEqual([]);
  });

  it("two properties follow one choice together", () => {
    const accounts: Array<RawAccount> = [
      { id: "h1", name: "Home", type: "Property", balance: 300_000 },
      { id: "h2", name: "Cottage", type: "Property", balance: 150_000 },
      { id: "m1", name: "Mortgage", type: "Mortgage", balance: 100_000 },
    ];
    expect(totals(accounts, DEFAULT_NET_WORTH_BASIS).netWorth).toBe(350_000);
    expect(totals(accounts, basis(false, false)).netWorth).toBe(0);
    expect(totals(accounts, DEFAULT_NET_WORTH_BASIS).leftOut).toEqual([]);
  });

  it("buy-to-let follows the same choice and is its own group for the missing value", () => {
    const accounts: Array<RawAccount> = [
      { id: "home", name: "Home", type: "Property", balance: 300_000 },
      { id: "m1", name: "Residential Mortgage", type: "Mortgage", balance: 100_000 },
      { id: "btlm", name: "Buy-to-let mortgage", type: "Mortgage", balance: 120_000 },
    ];
    const on = totals(accounts, DEFAULT_NET_WORTH_BASIS);
    expect(on.netWorth).toBe(80_000);
    // The home's value does not cover the buy-to-let mortgage's missing property value.
    expect(on.leftOut).toEqual(["homeValueMissing"]);
    const withBtl = [
      ...accounts,
      { id: "btl", name: "BTL flat", type: "Property", balance: 200_000 },
    ] satisfies Array<RawAccount>;
    expect(totals(withBtl, DEFAULT_NET_WORTH_BASIS).leftOut).toEqual([]);
    expect(totals(withBtl, basis(false, false)).netWorth).toBe(0);
  });

  it("asks for no value while a property with no kind saved may be the one a buy-to-let mortgage is on", () => {
    // "Flat in Leeds" has no kind saved and no home mortgage needs it, so it may well be the
    // rental: saying a property is not counted would be a guess, and here a wrong one.
    const accounts: Array<RawAccount> = [
      { id: "flat", name: "Flat in Leeds", type: "Property", balance: 200_000 },
      { id: "btlm", name: "Buy-to-let mortgage", type: "Mortgage", balance: 120_000 },
    ];
    const on = totals(accounts, DEFAULT_NET_WORTH_BASIS);
    expect(on.netWorth).toBe(80_000);
    expect(on.leftOut).toEqual([]);
  });

  it("a home and a plainly named flat cover a home mortgage and a buy-to-let mortgage", () => {
    // Two unsorted properties, two mortgages: one property each, so nothing is missing.
    const accounts: Array<RawAccount> = [
      { id: "home", name: "Home", type: "Property", balance: 310_000 },
      { id: "flat", name: "Rental flat", type: "Property", balance: 200_000 },
      { id: "m1", name: "Residential mortgage", type: "Mortgage", balance: 186_000 },
      { id: "btlm", name: "Buy-to-let mortgage", type: "Mortgage", balance: 120_000 },
    ];
    expect(totals(accounts, DEFAULT_NET_WORTH_BASIS).leftOut).toEqual([]);
  });

  it("a property saved as the home never stands in for a buy-to-let mortgage's property", () => {
    const btl = { id: "btlm", name: "Buy-to-let mortgage", type: "Mortgage", balance: 120_000 };
    const home = { id: "p", name: "Flat in Leeds", type: "Property", balance: 200_000 };
    const saved = (accountSubtype: string) =>
      resolveNetWorthScope([{ ...home, accountSubtype }, btl], DEFAULT_NET_WORTH_BASIS).leftOut;
    expect(saved("home")).toEqual(["homeValueMissing"]);
    // The same property saved as a rental is the mortgage's own, whatever its name.
    expect(saved("rental")).toEqual([]);
  });

  it("a property with no value saved stands in for nothing", () => {
    // Two unsorted properties, but the flat is at £0, so the buy-to-let mortgage has none.
    const accounts: Array<RawAccount> = [
      { id: "home", name: "Home", type: "Property", balance: 310_000 },
      { id: "flat", name: "Flat", type: "Property", balance: 0 },
      { id: "m1", name: "Residential mortgage", type: "Mortgage", balance: 186_000 },
      { id: "btlm", name: "Buy-to-let mortgage", type: "Mortgage", balance: 120_000 },
    ];
    expect(totals(accounts, DEFAULT_NET_WORTH_BASIS).leftOut).toEqual(["homeValueMissing"]);
  });

  it("a saved home leaves an unsorted property free for the buy-to-let mortgage", () => {
    const accounts = [
      { id: "h", name: "Home", type: "Property", balance: 310_000, accountSubtype: "home" },
      { id: "f", name: "Flat", type: "Property", balance: 200_000 },
      { id: "m1", name: "Mortgage", type: "Mortgage", balance: 186_000 },
      { id: "btlm", name: "Buy-to-let mortgage", type: "Mortgage", balance: 120_000 },
    ];
    expect(resolveNetWorthScope(accounts, DEFAULT_NET_WORTH_BASIS).leftOut).toEqual([]);
  });

  it("the snapshot's scope reads the saved kind, not only the name", () => {
    const accounts: Array<RawAccount> = [
      { id: "p", name: "Flat", type: "Property", balance: 200_000, accountSubtype: "home" },
      {
        id: "m",
        name: "Lloyds",
        type: "Mortgage",
        balance: 120_000,
        accountSubtype: "btl_mortgage",
      },
    ];
    expect(totals(accounts, DEFAULT_NET_WORTH_BASIS).leftOut).toEqual(["homeValueMissing"]);
  });

  it("other loans, including secured ones, always count", () => {
    const accounts: Array<RawAccount> = [
      { id: "sec", name: "Secured loan on the house", type: "Loan", balance: 15_000 },
      { id: "sav", name: "Savings", type: "Saving", balance: 20_000 },
    ];
    for (const b of [
      basis(true, true),
      basis(true, false),
      basis(false, true),
      basis(false, false),
    ]) {
      expect(totals(accounts, b).netWorth).toBe(5000);
      expect(totals(accounts, b).totalLiabilities).toBe(15_000);
    }
  });

  it("an overdrawn current account counts as a liability under every basis", () => {
    const accounts: Array<RawAccount> = [
      { id: "cur", name: "Current", type: "Current", balance: -300 },
    ];
    for (const b of [basis(true, true), basis(false, false)]) {
      expect(totals(accounts, b)).toMatchObject({ netWorth: -300, totalLiabilities: 300 });
    }
  });

  it("only lists kinds the user has accounts for", () => {
    const accounts: Array<RawAccount> = [
      { id: "sav", name: "Savings", type: "Saving", balance: 1 },
    ];
    expect(totals(accounts, basis(false, false)).leftOut).toEqual([]);
    expect(resolveNetWorthScope([], basis(false, false)).leftOut).toEqual([]);
  });

  it("scope ids default to acc_<index>, as PortfolioSnapshot does", () => {
    const scope = resolveNetWorthScope(
      [{ type: "Saving" }, { type: "Student Loan" }],
      DEFAULT_NET_WORTH_BASIS,
    );
    expect(scope.counts("acc_0")).toBe(true);
    expect(scope.counts("acc_1")).toBe(false);
    expect(scope.counts("missing")).toBe(false);
  });
});

describe("history under the basis", () => {
  const details: Array<RawAccountDetail> = [
    { accountId: "home", year: 2026, month: 1, value: 290_000 },
    { accountId: "mort", year: 2026, month: 1, value: 188_000 },
    { accountId: "sl", year: 2026, month: 1, value: 26_000 },
    { accountId: "sav", year: 2026, month: 1, value: 18_000 },
    { accountId: "sav", year: 2026, month: 2, value: 20_000 },
  ];
  const rows = details.map((d) => ({
    accountId: String(d.accountId),
    year: d.year,
    month: d.month,
    value: d.value,
  }));

  it.each([
    [true, false, [120_000, 122_000]],
    [true, true, [94_000, 96_000]],
    [false, false, [18_000, 20_000]],
    [false, true, [-8000, -6000]],
  ] as const)("property %s, student loan %s: every month", (p, s, expected) => {
    const b = basis(p, s);
    const series = selectNetWorthSeries(example, rows, b);
    expect(series.map((h) => h.netWorth)).toEqual(expected);
    for (const h of series) {
      expect(h.totalAssets - h.totalLiabilities).toBe(h.netWorth);
    }
  });

  it("a counted student loan is an amount owed in the series", () => {
    const point = selectNetWorthSeries(example, rows, basis(true, true))[0];
    expect(point?.accounts.find((a) => a.accountId === "sl")).toEqual({
      accountId: "sl",
      value: 26_000,
      isLiability: true,
      carried: false,
    });
  });
});

describe("personas under their saved basis", () => {
  const names = Object.keys(PERSONAS) as Array<PersonaName>;

  it.each(names)("%s: saved rows with the pension choice on give the persona's figure", (name) => {
    const { fixture } = PERSONAS[name];
    expect(fixture.netWorthBasis).toEqual({ ...DEFAULT_NET_WORTH_BASIS, countPension: true });
    const fromRows = financialPictureInputFromRows({
      profile: { netWorthCountsPension: true },
      accounts: fixture.accounts,
      accountDetails: fixture.details,
    });
    const snap = new PortfolioSnapshot(fixture.accounts, fixture.details);
    expect(selectNetWorth(snap, fromRows.netWorthBasis).netWorth).toBe(
      selectNetWorth(snap, fixture.netWorthBasis).netWorth,
    );
  });

  it("the homeowner's net worth is unchanged and nothing is left out", () => {
    const { fixture, expected } = PERSONAS.homeowner;
    const nw = selectNetWorth(
      new PortfolioSnapshot(fixture.accounts, fixture.details),
      fixture.netWorthBasis,
    );
    expect(nw.netWorth).toBe(expected.portfolio.netWorth);
    expect(nw.leftOut).toEqual([]);
  });

  it("the homeowner under the defaults leaves the 96,000 pension out", () => {
    const { fixture } = PERSONAS.homeowner;
    const nw = selectNetWorth(
      new PortfolioSnapshot(fixture.accounts, fixture.details),
      DEFAULT_NET_WORTH_BASIS,
    );
    // 310,000 home + 21,000 cash - 186,000 mortgage - 9,000 debts = 136,000 (pension left out).
    expect(nw.netWorth).toBe(136_000);
    expect(nw.leftOut).toEqual(["pension"]);
  });
});

describe("the pension choice", () => {
  const withPension: Array<RawAccount> = [
    { id: "pen", name: "Workplace pension", type: "Pension", balance: 40_000 },
    { id: "sipp", name: "SIPP", type: "SIPP", balance: 10_000 },
    { id: "sav", name: "Savings", type: "Saving", balance: 20_000 },
    { id: "cc", name: "Card", type: "Credit Card", balance: 2000 },
  ];

  it("leaves every pension out by default and names it", () => {
    const nw = totals(withPension, DEFAULT_NET_WORTH_BASIS);
    // 20,000 savings - 2,000 card = 18,000; both pensions left out.
    expect(nw.netWorth).toBe(18_000);
    expect(nw.totalAssets).toBe(20_000);
    expect(nw.totalLiabilities).toBe(2000);
    expect(nw.leftOut).toEqual(["pension"]);
    // The pension part is the saved amount whatever the basis.
    expect(nw.pensions).toBe(50_000);
  });

  it("counts every pension when on", () => {
    const nw = totals(withPension, { ...DEFAULT_NET_WORTH_BASIS, countPension: true });
    // 40,000 + 10,000 pensions + 20,000 savings - 2,000 card = 68,000.
    expect(nw.netWorth).toBe(68_000);
    expect(nw.totalAssets).toBe(70_000);
    expect(nw.leftOut).toEqual([]);
  });

  it("does not touch the scope of other accounts", () => {
    const scope = resolveNetWorthScope(withPension, DEFAULT_NET_WORTH_BASIS);
    expect(scope.counts("pen")).toBe(false);
    expect(scope.counts("sipp")).toBe(false);
    expect(scope.counts("sav")).toBe(true);
    expect(scope.counts("cc")).toBe(true);
  });

  it("follows the history series month by month", () => {
    const rows = [
      { accountId: "pen", year: 2026, month: 1, value: 39_000 },
      { accountId: "sav", year: 2026, month: 1, value: 19_000 },
    ];
    const accounts = withPension.slice(0, 1).concat(withPension.slice(2, 3));
    // Off: 19,000 savings. On: 19,000 + 39,000 = 58,000.
    expect(
      selectNetWorthSeries(accounts, rows, DEFAULT_NET_WORTH_BASIS).map((h) => h.netWorth),
    ).toEqual([19_000]);
    expect(
      selectNetWorthSeries(accounts, rows, { ...DEFAULT_NET_WORTH_BASIS, countPension: true }).map(
        (h) => h.netWorth,
      ),
    ).toEqual([58_000]);
  });

  it("is named last among the items in the joined words", () => {
    expect(joinNetWorthLeftOut(["property", "mortgage", "studentLoan", "pension"])).toBe(
      "property, mortgage, student loan or pension",
    );
    expect(joinNetWorthLeftOut(["pension", "homeValueMissing"])).toBe("pension");
  });
});

describe("netWorthChoicesAvailable", () => {
  it("offers neither choice with no property, mortgage or student loan account", () => {
    expect(netWorthChoicesAvailable([])).toEqual({
      property: false,
      studentLoan: false,
      pension: false,
    });
    expect(
      netWorthChoicesAvailable([{ type: "Saving" }, { type: "Credit Card" }, { type: null }, {}]),
    ).toEqual({ property: false, studentLoan: false, pension: false });
  });

  it("offers the property choice for a property account or a mortgage account alone", () => {
    expect(netWorthChoicesAvailable([{ type: "Property" }])).toEqual({
      property: true,
      studentLoan: false,
      pension: false,
    });
    expect(netWorthChoicesAvailable([{ type: "Mortgage" }])).toEqual({
      property: true,
      studentLoan: false,
      pension: false,
    });
  });

  it("offers the student loan choice only with a student loan account", () => {
    expect(netWorthChoicesAvailable([{ type: "Student Loan" }, { type: "Loan" }])).toEqual({
      property: false,
      studentLoan: true,
      pension: false,
    });
    // A personal loan is not a student loan.
    expect(netWorthChoicesAvailable([{ type: "Loan" }]).studentLoan).toBe(false);
  });

  it("offers both for the worked example", () => {
    expect(netWorthChoicesAvailable(example)).toEqual({
      property: true,
      studentLoan: true,
      pension: false,
    });
  });

  it("offers the pension choice with a pension or SIPP account, and only then", () => {
    expect(netWorthChoicesAvailable([{ type: "Pension" }]).pension).toBe(true);
    expect(netWorthChoicesAvailable([{ type: "SIPP" }]).pension).toBe(true);
    // An ISA is an investment, not a pension.
    expect(netWorthChoicesAvailable([{ type: "ISA" }]).pension).toBe(false);
  });
});
