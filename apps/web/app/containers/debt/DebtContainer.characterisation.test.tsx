import { formatPayoffDuration, interestInFirstYear } from "@flump/finance-engine";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { buildDebtInputs } from "~/features/debt/utils/debtInputs";
import type { BudgetEntry } from "~/types/budget";
import { buildWorkspacePicture } from "~/utils/financialPicture";
import DebtContainer from "./DebtContainer";

/**
 * The Debt page's figures and rules as web works them out today, pinned before they move into the
 * engine (E12 S11, the S5 method). Written and run against web's own code first; after the move
 * only the import lines may change, never an expected value. The page is driven from saved rows
 * through web's loader path (`buildDebtInputs`, the picture's `consumerDebtTotal`), so what is
 * pinned is what the page shows. Sums and counts are worked out by hand beside each case; the
 * payoff months and dates come from the engine's schedule (`calculateDebtSchedule`), which this
 * slice does not change, with a rough check by hand beside them.
 */

const loader = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));

vi.mock("react-router", () => ({
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
  useLoaderData: () => loader.value,
  useFetcher: () => ({ state: "idle", data: undefined, submit: vi.fn() }),
  useNavigate: () => vi.fn(),
  Link: ({ children, to, className }: { children: unknown; to: string; className?: string }) => (
    <a className={className} href={to}>
      {children as never}
    </a>
  ),
}));

vi.mock("~/hooks/useUserProfile", async (importOriginal) => {
  const actual = await importOriginal<typeof import("~/hooks/useUserProfile")>();
  return {
    ...actual,
    useUserProfile: () => ({ profile: { partnerMode: false }, updateProfile: vi.fn() }),
  };
});

type Row = Record<string, unknown>;

let seq = 0;
const budgetRow = (overrides: Partial<BudgetEntry>): BudgetEntry => {
  seq += 1;
  return {
    id: `b${seq}`,
    userId: "u1",
    category: "expenses",
    name: "Entry",
    amount: 100,
    frequency: "monthly",
    isEssential: false,
    isIncome: false,
    isPrimaryIncome: false,
    isDefault: false,
    notes: null,
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
    ...overrides,
  };
};

/** The renter of `apps/e2e/support/personas.ts`, as the API sends it (debts stored negative). */
const RENTER = {
  profile: {
    employmentType: "employed",
    annualSalary: 32_000,
    monthlyTakeHome: 2085,
    taxRegion: "ENGLAND",
    studentLoanPlans: ["PLAN_2"],
    housingStatus: "renting",
    monthlyHousingCost: 950,
    pensionPercent: 5,
    isSalarySacrifice: false,
  },
  accounts: [
    { id: "r-current", name: "Current account", type: "Current", balance: 1300 },
    {
      id: "r-saver",
      name: "Easy access savings",
      type: "Saving",
      balance: 3200,
      interestRate: 4,
      monthlyContribution: 150,
    },
    { id: "r-pension", name: "Workplace pension", type: "Pension", balance: 9000 },
    {
      id: "r-card",
      name: "Credit card",
      type: "Credit Card",
      balance: -1800,
      interestRate: 24.9,
      monthlyContribution: 60,
    },
    {
      id: "r-student",
      name: "Student loan",
      type: "Student Loan",
      balance: -38_500,
      interestRate: 6.2,
      studentLoanPlan: "PLAN_2",
    },
  ] as Array<Row>,
  budget: [
    budgetRow({ name: "Salary after tax", category: "income", amount: 2085, isIncome: true }),
    budgetRow({ name: "Rent", category: "housing", amount: 950, isEssential: true }),
    budgetRow({ name: "Council tax", category: "bills", amount: 115, isEssential: true }),
    budgetRow({ name: "Energy", category: "bills", amount: 80, isEssential: true }),
    budgetRow({ name: "Phone and broadband", category: "bills", amount: 40, isEssential: true }),
    budgetRow({ name: "Groceries", category: "expenses", amount: 250, isEssential: true }),
    budgetRow({ name: "Travel", category: "expenses", amount: 120, isEssential: true }),
    budgetRow({ name: "Eating out", category: "expenses", amount: 90 }),
    budgetRow({ name: "Subscriptions", category: "expenses", amount: 25 }),
    budgetRow({ name: "Everything else", category: "expenses", amount: 80 }),
    budgetRow({ name: "Credit card payment", category: "bills", amount: 60, isEssential: true }),
    budgetRow({ name: "Easy access savings", category: "savings", amount: 150 }),
  ],
};

/** The homeowner of `apps/e2e/support/personas.ts`. */
const HOMEOWNER = {
  profile: {
    employmentType: "employed",
    annualSalary: 58_000,
    monthlyTakeHome: 3450,
    taxRegion: "ENGLAND",
    studentLoanPlans: [],
    housingStatus: "mortgage",
    monthlyHousingCost: 1250,
    hasMortgage: true,
    mortgageType: "repayment",
    propertyOwnershipShare: 100,
    pensionPercent: 8,
    isSalarySacrifice: false,
  },
  accounts: [
    { id: "h-current", name: "Current account", type: "Current", balance: 3400 },
    { id: "h-home", name: "Home", type: "Property", balance: 310_000 },
    {
      id: "h-mortgage",
      name: "Residential mortgage",
      type: "Mortgage",
      balance: -186_000,
      interestRate: 4.5,
      termMonths: 218,
      monthlyContribution: 1250,
      fixedRateEndDate: "2028-08-31",
    },
    {
      id: "h-car",
      name: "Car loan",
      type: "Loan",
      balance: -8400,
      interestRate: 7.9,
      monthlyContribution: 265,
      termMonths: 34,
    },
    {
      id: "h-card",
      name: "Credit card",
      type: "Credit Card",
      balance: -1200,
      interestRate: 22.9,
      monthlyContribution: 40,
    },
  ] as Array<Row>,
  budget: [
    budgetRow({ name: "Salary after tax", category: "income", amount: 3450, isIncome: true }),
    budgetRow({ name: "Mortgage payment", category: "housing", amount: 1250, isEssential: true }),
    budgetRow({ name: "Council tax", category: "bills", amount: 190, isEssential: true }),
    budgetRow({ name: "Energy", category: "bills", amount: 140, isEssential: true }),
    budgetRow({ name: "Car loan payment", category: "bills", amount: 265, isEssential: true }),
    budgetRow({ name: "Groceries", category: "expenses", amount: 520, isEssential: true }),
    budgetRow({ name: "Cash ISA", category: "savings", amount: 100 }),
  ],
};

/** The everything persona's debts (cards, car finance, a student loan) and its income. */
const EVERYTHING = {
  profile: {
    employmentType: "employed",
    annualSalary: 74_000,
    monthlyTakeHome: 4310,
    taxRegion: "ENGLAND",
    studentLoanPlans: ["PLAN_1"],
    housingStatus: "mortgage",
    hasMortgage: true,
    pensionPercent: 7,
    isSalarySacrifice: true,
  },
  accounts: [
    {
      id: "e-joint",
      name: "Joint current account",
      type: "Current",
      balance: 4800,
      ownership: "joint",
      sharePercent: 50,
    },
    {
      id: "e-mortgage",
      name: "Residential mortgage",
      type: "Mortgage",
      balance: -312_000,
      interestRate: 4.2,
      termMonths: 240,
      monthlyContribution: 1924,
      ownership: "joint",
      sharePercent: 50,
    },
    {
      id: "e-card",
      name: "Rewards credit card",
      type: "Credit Card",
      balance: -2650,
      interestRate: 23.9,
      monthlyContribution: 400,
    },
    {
      id: "e-car",
      name: "Car finance",
      type: "Loan",
      balance: -14_300,
      interestRate: 6.9,
      monthlyContribution: 395,
      termMonths: 40,
    },
    {
      id: "e-student",
      name: "Student loan",
      type: "Student Loan",
      balance: -6100,
      interestRate: 4.3,
      studentLoanPlan: "PLAN_1",
    },
  ] as Array<Row>,
  budget: [
    budgetRow({ name: "Salary after tax", category: "income", amount: 4310, isIncome: true }),
    budgetRow({ name: "Self-employed work", category: "income", amount: 1100, isIncome: true }),
    budgetRow({ name: "Mortgage payment", category: "housing", amount: 962, isEssential: true }),
    budgetRow({ name: "Car finance payment", category: "bills", amount: 395, isEssential: true }),
    budgetRow({ name: "Credit card payment", category: "bills", amount: 400, isEssential: true }),
    budgetRow({ name: "Groceries", category: "expenses", amount: 780, isEssential: true }),
    budgetRow({ name: "Holidays", category: "expenses", amount: 300 }),
  ],
};

interface Household {
  profile?: Row;
  accounts: Array<Row>;
  budget?: Array<BudgetEntry>;
}

/** The loader's answer for these rows, through web's own loader path. */
function load({ profile = {}, accounts, budget = [] }: Household) {
  const picture = buildWorkspacePicture({
    userProfile: profile,
    accounts,
    accountDetails: [],
    budgetEntries: budget,
  });
  loader.value = {
    accounts,
    accountDetails: [],
    debtInputs: buildDebtInputs(accounts, [], budget, profile),
    overdrawnCurrentTotal: picture.consumerDebtTotal ?? null,
    userProfile: profile,
  };
}

const text = (selector: string): string | null =>
  document.querySelector(selector)?.textContent ?? null;

const pageText = (): string => document.body.textContent ?? "";

/** What the first view and the closed zone show: hero, strip, prompt, rows and notes. */
function firstView(household: Household) {
  load(household);
  const view = render(<DebtContainer />);
  return {
    hero: text("[data-tone='hero']"),
    strip: [...view.container.querySelectorAll("[data-kpi-card], [data-testid='kpi-card']")].map(
      (k) => k.textContent,
    ),
    prompt: text("[data-kpi-strip='empty'], [data-testid='kpi-strip']"),
    rows: [...view.container.querySelectorAll("[data-list-row]")].map((r) => r.textContent),
    assumedRate: pageText().includes("After a 0% deal ends we assume 24.9% APR"),
    zoneSummary: pageText().match(/Starting from your debts[^.]*\./)?.[0] ?? null,
    overdrawn: text("#debt-overdrawn-current"),
    empty: screen.queryByRole("heading", { level: 2, name: "No debts added" }) !== null,
  };
}

const openZone = () =>
  fireEvent.click(screen.getByRole("button", { name: "Show estimate: pay more each month" }));

/** The what-if after typing an extra payment and, optionally, choosing smallest balance first. */
function whatIf(household: Household, extra: number, snowball = false) {
  load(household);
  const view = render(<DebtContainer />);
  openZone();
  if (extra > 0) {
    fireEvent.change(screen.getByRole("textbox", { name: /Extra payment each month input/i }), {
      target: { value: String(extra) },
    });
  }
  if (snowball) {
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Smallest balance first" }));
  }
  act(() => {
    vi.advanceTimersByTime(2000);
  });
  fireEvent.click(screen.getByRole("button", { name: /Show data/ }));
  fireEvent.click(screen.getByRole("button", { name: "About Payoff order" }));
  return {
    outcome: text("#scenario-outcome"),
    headline: screen
      .getAllByRole("status")
      .map((s) => s.textContent)
      .join(""),
    order: screen.getByRole("dialog").textContent,
    years: [...view.container.querySelectorAll("table tbody tr")].map((r) => r.textContent),
    leftOver:
      screen.queryByRole("button", { name: /left over$/ })?.textContent ??
      (pageText().includes("Set up your budget to see what you have left over each month")
        ? "no budget"
        : null),
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  // Every date below counts from 2 December 2026.
  vi.setSystemTime(new Date("2026-12-02T12:00:00Z"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const card = (over: Row): Row => ({ id: "c1", name: "Card", type: "Credit Card", ...over });

describe("the debt page's first view (characterisation)", () => {
  it("renter: one card; the student loan is never a payoff item", () => {
    // Total 1,800 (the card; the 38,500 student loan is left out). Minimum 60.
    // 1,800 at 24.9% (about 37 a month interest) paying 60 clears in about 4 years: Dec 2030.
    expect(firstView(RENTER)).toEqual({
      hero: "Total you owe£1,800Across 1 debt",
      strip: ["Debt-free dateDecember 2030Estimate", "Paying each month£60Minimum payments"],
      prompt: null,
      rows: ["Credit cardCredit cardSet a paid-off-by month£1,800Edit"],
      assumedRate: false,
      zoneSummary: "Starting from your debts of £1,800 and minimum payments of £60 a month.",
      overdrawn: null,
      empty: false,
    });
  });

  it("homeowner: a car loan and a card; the mortgage is not a debt here", () => {
    // Total 8,400 + 1,200 = 9,600. Minimums 265 + 40 = 305.
    expect(firstView(HOMEOWNER)).toEqual({
      hero: "Total you owe£9,600Across 2 debts",
      strip: ["Debt-free dateJanuary 2030Estimate", "Paying each month£305Minimum payments"],
      prompt: null,
      rows: [
        "Car loanPersonal loanSet a paid-off-by month£8,400Edit",
        "Credit cardCredit cardSet a paid-off-by month£1,200Edit",
      ],
      assumedRate: false,
      zoneSummary: "Starting from your debts of £9,600 and minimum payments of £305 a month.",
      overdrawn: null,
      empty: false,
    });
  });

  it("everything: a card and car finance; student loan and joint mortgage left out", () => {
    // Total 2,650 + 14,300 = 16,950. Minimums 400 + 395 = 795.
    expect(firstView(EVERYTHING)).toEqual({
      hero: "Total you owe£16,950Across 2 debts",
      strip: ["Debt-free dateDecember 2028Estimate", "Paying each month£795Minimum payments"],
      prompt: null,
      rows: [
        "Rewards credit cardCredit cardSet a paid-off-by month£2,650Edit",
        "Car financePersonal loanSet a paid-off-by month£14,300Edit",
      ],
      assumedRate: false,
      zoneSummary: "Starting from your debts of £16,950 and minimum payments of £795 a month.",
      overdrawn: null,
      empty: false,
    });
  });

  it("no debts and no overdrawn account: the empty state with no overdrawn sentence", () => {
    expect(
      firstView({ accounts: [{ id: "cur", name: "Current", type: "Current", balance: 500 }] }),
    ).toEqual({
      hero: null,
      strip: [],
      prompt: null,
      rows: [],
      assumedRate: false,
      zoneSummary: null,
      overdrawn: null,
      empty: true,
    });
  });

  it("no debts, one current account overdrawn: the singular sentence with Home's figure", () => {
    // Overdrawn by 250.50, shown to the pound: £251.
    expect(
      firstView({ accounts: [{ id: "cur", name: "Current", type: "Current", balance: -250.5 }] })
        .overdrawn,
    ).toBe("Your current account is £251 below zero. That is counted in your net worth on Home.");
  });

  it("no debts, two current accounts overdrawn: the plural sentence with the total", () => {
    // 250 + 125 = 375 below zero; a count of 2 takes the plural wording.
    expect(
      firstView({
        accounts: [
          { id: "cur", name: "Current", type: "Current", balance: -250 },
          { id: "cur2", name: "Joint", type: "Current", balance: -125 },
          { id: "cur3", name: "Spare", type: "Current", balance: 40 },
        ],
      }).overdrawn,
    ).toBe(
      "Your current accounts are £375 below zero in total. That is counted in your net worth on Home.",
    );
  });

  it("one debt with no rate: the one prompt replaces the strip, the row says so", () => {
    expect(firstView({ accounts: [card({ balance: -2000, monthlyContribution: 80 })] })).toEqual({
      hero: "Total you owe£2,000Across 1 debt",
      strip: [],
      prompt: "Add the rate for your debt to see your debt-free dateAdd a rate",
      rows: ["CardCredit card · Rate not addedSet a paid-off-by month£2,000Edit"],
      assumedRate: false,
      zoneSummary: "Starting from your debts of £2,000 and minimum payments of £80 a month.",
      overdrawn: null,
      empty: false,
    });
  });

  it("two of three debts with no rate: the prompt counts them", () => {
    // 2,000 + 3,000 + 500 = 5,500; minimums 80 + 120 + 30 = 230.
    const view = firstView({
      accounts: [
        card({ balance: -2000, monthlyContribution: 80 }),
        card({ id: "c2", name: "Loan", type: "Loan", balance: -3000, monthlyContribution: 120 }),
        card({
          id: "c3",
          name: "Store card",
          balance: -500,
          interestRate: 29.9,
          monthlyContribution: 30,
        }),
      ],
    });
    expect(view.hero).toBe("Total you owe£5,500Across 3 debts");
    expect(view.prompt).toBe("Add the rate for 2 debts to see your debt-free dateAdd a rate");
    expect(view.zoneSummary).toBe(
      "Starting from your debts of £5,500 and minimum payments of £230 a month.",
    );
  });

  it("minimum payments estimated where none is saved: 2.5% of the balance, at least 25", () => {
    // 3,000 with no payment: max(25, 2.5% of 3,000 = 75) = 75. 600 with 0: max(25, 15) = 25.
    // 75 + 25 = 100, some are estimates.
    expect(
      firstView({
        accounts: [
          card({ balance: -3000, interestRate: 20 }),
          card({
            id: "c2",
            name: "Small",
            balance: -600,
            interestRate: 18,
            monthlyContribution: 0,
          }),
        ],
      }).strip,
    ).toEqual([
      "Debt-free dateAugust 2031Estimate",
      "Paying each month£100Minimum payments, some are estimates",
    ]);
  });

  it("a 0% deal ending with no rate saved for after it: the assumed 24.9% line", () => {
    // 0% until 30 June 2027, then 24.9% assumed: 50 a month barely covers it, so October 2035.
    expect(
      firstView({
        accounts: [
          card({
            balance: -2400,
            interestRate: 0,
            monthlyContribution: 50,
            promoZeroPercentUntil: "2027-06-30",
          }),
        ],
      }),
    ).toEqual({
      hero: "Total you owe£2,400Across 1 debt",
      strip: ["Debt-free dateOctober 2035Estimate", "Paying each month£50Minimum payments"],
      prompt: null,
      rows: ["CardCredit card · 0% until 30 Jun 2027Set a paid-off-by month£2,400Edit"],
      assumedRate: true,
      zoneSummary: "Starting from your debts of £2,400 and minimum payments of £50 a month.",
      overdrawn: null,
      empty: false,
    });
  });

  it("a 0% deal that is paid off before it ends: no assumed rate line", () => {
    // 1,200 at 100 a month clears in 12 months, before 31 December 2027.
    const view = firstView({
      accounts: [
        card({
          balance: -1200,
          interestRate: 0,
          monthlyContribution: 100,
          promoZeroPercentUntil: "2027-12-31",
        }),
      ],
    });
    expect(view.assumedRate).toBe(false);
    expect(view.strip[0]).toBe("Debt-free dateDecember 2027Estimate");
  });

  it("a debt that never clears at the minimum payment: Not paid off", () => {
    // 10,000 at 30% is 250 a month interest; 100 a month never clears it.
    expect(
      firstView({
        accounts: [card({ balance: -10_000, interestRate: 30, monthlyContribution: 100 })],
      }).strip,
    ).toEqual(["Debt-free dateNot paid offEstimate", "Paying each month£100Minimum payments"]);
  });

  it("a 0% debt: 1,200 at 100 a month clears in 12 months", () => {
    expect(
      firstView({ accounts: [card({ balance: -1200, interestRate: 0, monthlyContribution: 100 })] })
        .strip,
    ).toEqual(["Debt-free dateDecember 2027Estimate", "Paying each month£100Minimum payments"]);
  });
});

describe("the pay-extra what-if (characterisation)", () => {
  it("at £0: the prompt and the minimum-payment interest for the next 12 months", () => {
    expect(whatIf(RENTER, 0)).toEqual({
      outcome:
        "At minimum paymentsMove the slider to see what changesInterest over the next 12 months, at minimum payments£415",
      headline: "",
      order: "Payoff orderBoth orders give the same result for your debts.",
      years: ["Dec 2026£1,800", "Dec 2027£1,495", "Dec 2028£1,105", "Dec 2029£605", "Dec 2030£0"],
      // 2,085 in less 1,960 going out = 125 left over.
      leftOver: "Use the £125 left over",
    });
  });

  it("renter, £100 extra: 2 years 11 months sooner and £775 less interest", () => {
    // Minimum only: 48 months (Dec 2030). With 160 a month: 13 months (Jan 2028). 48 - 13 = 35
    // months = 2 years 11 months sooner.
    expect(whatIf(RENTER, 100)).toEqual({
      outcome:
        "With the extra paymentDebt-free 2 years 11 months soonerInterest compared with minimum payments only: £775 less.Interest over the next 12 months, with the extra payment£268",
      headline: "Illustration: debt-free by January 2028, total interest £271",
      order: "Payoff orderBoth orders give the same result for your debts.",
      years: [
        "Dec 2026£1,800£1,800",
        "Dec 2027£148£1,495",
        "Dec 2028£0£1,105",
        "Dec 2029£0£605",
        "Dec 2030£0£0",
      ],
      leftOver: "Use the £125 left over",
    });
  });

  it("homeowner, £100 extra, highest rate first", () => {
    expect(whatIf(HOMEOWNER, 100)).toEqual({
      outcome:
        "With the extra paymentDebt-free 10 months soonerInterest compared with minimum payments only: £658 less.Interest over the next 12 months, with the extra payment£692",
      headline: "Illustration: debt-free by March 2029, total interest £965",
      order: "Payoff orderBoth orders give the same result for your debts.",
      years: [
        "Dec 2026£9,600£9,600",
        "Dec 2027£5,432£6,762",
        "Dec 2028£837£3,653",
        "Dec 2029£0£239",
        "Jan 2030£0£0",
      ],
      // 3,450 in less 2,465 going out = 985 left over.
      leftOver: "Use the £985 left over",
    });
  });

  it("homeowner, £10 extra: one month sooner", () => {
    const view = whatIf(HOMEOWNER, 10);
    expect(view.outcome).toBe(
      "With the extra paymentDebt-free 1 month soonerInterest compared with minimum payments only: £152 less.Interest over the next 12 months, with the extra payment£809",
    );
    expect(view.headline).toBe("Illustration: debt-free by December 2029, total interest £1,471");
  });

  it("everything, £300 extra: 7 months sooner; the student loan stays out", () => {
    expect(whatIf(EVERYTHING, 300)).toEqual({
      outcome:
        "With the extra paymentDebt-free 7 months soonerInterest compared with minimum payments only: £404 less.Interest over the next 12 months, with the extra payment£884",
      headline: "Illustration: debt-free by May 2028, total interest £957",
      order: "Payoff orderBoth orders give the same result for your debts.",
      years: ["Dec 2026£16,950£16,950", "Dec 2027£4,694£8,475", "Dec 2028£0£0"],
      // 5,410 in less 2,837 going out = 2,573 left over.
      leftOver: "Use the £2,573 left over",
    });
  });

  it("the two orders differ: smallest balance first pays a little more interest", () => {
    // Avalanche puts the extra on the 20% card (3,000) before the 18% one (600); snowball the
    // other way round, so it pays 1,197 less than minimum only against avalanche's 1,211.
    const debts = {
      accounts: [
        card({ balance: -3000, interestRate: 20, monthlyContribution: 75 }),
        card({ id: "c2", name: "Small", balance: -600, interestRate: 18, monthlyContribution: 25 }),
      ],
    };
    const avalanche = whatIf(debts, 100);
    cleanup();
    const snowball = whatIf(debts, 100, true);
    expect(avalanche.outcome).toBe(
      "With the extra paymentDebt-free 2 years 10 months soonerInterest compared with minimum payments only: £1,211 less.Interest over the next 12 months, with the extra payment£546",
    );
    expect(avalanche.order).toBe("Payoff orderPays the debt with the highest APR first.");
    expect(snowball.outcome).toBe(
      "With the extra paymentDebt-free 2 years 10 months soonerInterest compared with minimum payments only: £1,197 less.Interest over the next 12 months, with the extra payment£554",
    );
    expect(snowball.order).toBe("Payoff orderPays the debt with the smallest balance first.");
  });

  it("a rate missing: no headline and no interest this year, the change is still shown", () => {
    // Modelled at 0%, so the interest compared with minimum payments is no change.
    expect(whatIf({ accounts: [card({ balance: -2000, monthlyContribution: 80 })] }, 100)).toEqual({
      outcome:
        "With the extra paymentDebt-free 13 months soonerInterest compared with minimum payments only: no change.",
      headline: "",
      order: "Payoff orderBoth orders give the same result for your debts.",
      years: ["Dec 2026£2,000£2,000", "Dec 2027£0£1,040", "Dec 2028£0£80", "Jan 2029£0£0"],
      leftOver: "no budget",
    });
  });

  it("minimum payments estimated: no headline and no interest this year", () => {
    const view = whatIf({ accounts: [card({ balance: -3000, interestRate: 20 })] }, 100);
    expect(view.headline).toBe("");
    expect(view.outcome).not.toContain("Interest over the next 12 months");
  });

  it("a 0% deal ending: £100 extra clears it in June 2028, 7 years 4 months sooner", () => {
    expect(
      whatIf(
        {
          accounts: [
            card({
              balance: -2400,
              interestRate: 0,
              monthlyContribution: 50,
              promoZeroPercentUntil: "2027-06-30",
            }),
          ],
        },
        100,
      ).outcome,
    ).toBe(
      "With the extra paymentDebt-free 7 years 4 months soonerInterest compared with minimum payments only: £2,697 less.Interest over the next 12 months, with the extra payment£149",
    );
  });

  it("never clears at the minimum, still not at £100 extra: Not paid off in this estimate", () => {
    const view = whatIf(
      { accounts: [card({ balance: -10_000, interestRate: 30, monthlyContribution: 100 })] },
      100,
    );
    expect(view.outcome).toBe(
      "With the extra paymentNot paid off in this estimateInterest over the next 12 months, with the extra payment£3,090",
    );
    expect(view.headline).toBe("");
    // A row every 12 months to the 360-month chart limit: 31 rows, the last December 2056.
    expect(view.years).toHaveLength(31);
    expect(view.years.slice(0, 2)).toEqual(["Dec 2026£10,000£10,000", "Dec 2027£10,690£12,069"]);
    expect(view.years.at(-1)).toBe("Dec 2056£14,516,227£43,529,350");
  });

  it("never clears at the minimum, cleared at £300 extra: Paid off in 3 years 4 months", () => {
    const view = whatIf(
      { accounts: [card({ balance: -10_000, interestRate: 30, monthlyContribution: 100 })] },
      300,
    );
    expect(view.outcome).toBe(
      "With the extra paymentPaid off in 3 years 4 monthsInterest compared with minimum payments only: £43,549,460 less.Interest over the next 12 months, with the extra payment£2,731",
    );
    expect(view.headline).toBe("Illustration: debt-free by April 2030, total interest £5,890");
  });

  it("a 0% debt: no interest, so no change in interest", () => {
    expect(
      whatIf(
        { accounts: [card({ balance: -1200, interestRate: 0, monthlyContribution: 100 })] },
        100,
      ).outcome,
    ).toBe(
      "With the extra paymentDebt-free 6 months soonerInterest compared with minimum payments only: no change.Interest over the next 12 months, with the extra payment£0",
    );
  });
});

describe("payoff wording and the first year's interest (characterisation)", () => {
  it.each([
    [0, "0 months"],
    [1, "1 month"],
    [2, "2 months"],
    [23, "23 months"],
    [23.4, "23 months"],
    [23.6, "2 years"],
    [24, "2 years"],
    [25, "2 years 1 month"],
    [35, "2 years 11 months"],
    [36, "3 years"],
    [-3, "0 months"],
    [Number.NaN, "0 months"],
    [Number.POSITIVE_INFINITY, "0 months"],
  ])("%s months reads %s", (months, words) => {
    expect(formatPayoffDuration(months)).toBe(words);
  });

  it("interest in months 1 to 12 only", () => {
    // Months 0 and 13 are outside the first year; months 1, 6 and 12 count: 10 + 12 + 5 = 27.
    expect(
      interestInFirstYear([
        { month: 0, totalInterestPaidThisMonth: 100 },
        { month: 1, totalInterestPaidThisMonth: 10 },
        { month: 6, totalInterestPaidThisMonth: 12 },
        { month: 12, totalInterestPaidThisMonth: 5 },
        { month: 13, totalInterestPaidThisMonth: 1000 },
      ]),
    ).toBe(27);
    expect(interestInFirstYear([])).toBe(0);
  });
});
