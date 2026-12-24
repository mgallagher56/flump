import type { RawAccount, RawAccountDetail } from "@flump/finance-engine";
import {
  firstResidentialFigures,
  fixedRateEndSentence,
  formatDuration,
  formatIsoMonthYear,
  formatRate,
  formatYearsLeft,
  monthlyMortgagePayment,
  rateFractionDigits,
} from "@flump/finance-engine";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { RateChangeTool } from "~/features/mortgage/components/RateChangeTool/RateChangeTool";
import type { UserProfile } from "~/hooks/useUserProfile";
import MortgageContainer from "./MortgageContainer";

type Row = RawAccount;

type LoaderData = {
  accounts?: Array<RawAccount>;
  accountDetails?: Array<RawAccountDetail>;
  userProfile?: Partial<UserProfile>;
  taxRecords?: Array<never>;
};
let loaderData: LoaderData = {};
vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useLoaderData: vi.fn(() => loaderData),
    useNavigate: () => vi.fn(),
    useRevalidator: () => ({ revalidate: vi.fn(), state: "idle" }),
    // The section intros are seen: this file pins the page's figures, not its first visit.
    useRouteLoaderData: () => ({
      userProfile: { introsSeen: ["mortgage", "landlord"], ...loaderData.userProfile },
    }),
    useSearchParams: () => [new URLSearchParams(), vi.fn()],
  };
});

interface Household {
  profile?: Partial<UserProfile>;
  accounts: Array<RawAccount>;
  details?: Array<RawAccountDetail>;
}

const text = (selector: string): string | null =>
  document.querySelector(selector)?.textContent ?? null;
const pageText = (): string => document.body.textContent ?? "";

function view(household: Household) {
  loaderData = {
    accounts: household.accounts,
    accountDetails: household.details ?? [],
    userProfile: household.profile ?? {},
    taxRecords: [],
  };
  const r = render(<MortgageContainer />);
  return {
    tabs: screen.queryAllByRole("tab").map((t) => t.textContent),
    empty: text("#mortgage-empty"),
    prompt: text("#mortgage-prompt"),
    hero: text("#mortgage-hero"),
    strip: [...r.container.querySelectorAll("[data-kpi-card], [data-testid='kpi-card']")].map(
      (k) => k.textContent,
    ),
    fixEnd: text("#mortgage-refinance-warning"),
    summary: text("#mortgage-summary"),
    equity: text("[data-testid='mortgage-equity']"),
    zone: pageText().match(/Starting from your saved mortgage figures.*?\./)?.[0] ?? null,
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-02T12:00:00Z"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const HOMEOWNER: Household = {
  profile: { housingStatus: "mortgage", hasMortgage: true, updatedAt: "2026-11-20T10:00:00Z" },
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
    { id: "h-card", name: "Credit card", type: "Credit Card", balance: -1200, interestRate: 22.9 },
  ],
  details: [{ accountId: "h-mortgage", year: 2026, month: 11, value: -186_000 }],
};

const RENTER: Household = {
  profile: { housingStatus: "renting", hasMortgage: false },
  accounts: [
    { id: "r-current", name: "Current account", type: "Current", balance: 1300 },
    { id: "r-card", name: "Credit card", type: "Credit Card", balance: -1800, interestRate: 24.9 },
  ],
};

const EVERYTHING: Household = {
  profile: { housingStatus: "mortgage", hasMortgage: true },
  accounts: [
    {
      id: "e-home",
      name: "Home",
      type: "Property",
      balance: 525_000,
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
      fixedRateEndDate: "2027-04-30",
      ownership: "joint",
      sharePercent: 50,
    },
    { id: "e-flat", name: "Rental flat", type: "Property", balance: 230_000 },
    {
      id: "e-btl",
      name: "Buy-to-let mortgage",
      type: "Mortgage",
      balance: -138_000,
      interestRate: 5.4,
      termMonths: 204,
      monthlyContribution: 621,
      fixedRateEndDate: "2029-02-28",
    },
  ],
  details: [
    { accountId: "e-mortgage", year: 2026, month: 10, value: -313_000 },
    { accountId: "e-mortgage", year: 2026, month: 11, value: -312_000 },
  ],
};

const openZone = () =>
  fireEvent.click(screen.getByRole("button", { name: "Show estimate: overpay or a new rate" }));

/** The rate change tool's result at the default 1 point either way. */
function rateChange() {
  openZone();
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Rate change" }));
  return {
    result: text("#rate-change-result"),
    comparisons: text("#rate-change-comparisons"),
    basis: pageText().match(/Starting from £.*?\.(?=Rate change)/)?.[0] ?? null,
  };
}

/** The overpay tool's outcome after typing an extra monthly payment. */
function overpay(extra: number) {
  openZone();
  fireEvent.change(screen.getByRole("textbox", { name: /Extra each month input/ }), {
    target: { value: String(extra) },
  });
  return text("#overpayment-outcome");
}

const mortgage = (over: Row): Row => ({ id: "m1", name: "Mortgage", type: "Mortgage", ...over });
const HOME: Row = { id: "home", name: "Home", type: "Property", balance: 300_000 };

describe("the mortgage page's saved figures (characterisation)", () => {
  it("homeowner: saved payment as the hero, balance, rate and loan to value in the strip", () => {
    // Loan to value 186,000 / 310,000 = 60%. Equity 310,000 - 186,000 = 124,000.
    // 218 months = 18 years 2 months. Fixed until 31 Aug 2028, 20 months away: no fix-end line.
    expect(view(HOMEOWNER)).toEqual({
      tabs: [],
      empty: null,
      prompt: null,
      hero: "Monthly payment£1,250Fixed until Aug 2028",
      strip: ["Remaining balance£186,000", "Interest rate4.5%", "Loan to value60%"],
      fixEnd: null,
      summary:
        "Your detailsThe saved details behind your mortgage figures.EditSaved. Last updated November 2026TypeResidentialMortgage accountResidential mortgageRepayment typeRepaymentYears left18 years 2 months",
      equity: "Your equity£124,000",
      zone: "Starting from your saved mortgage figures, shown above.",
    });
  });

  it("renter with no mortgage: No mortgage added, assuming nothing", () => {
    expect(view(RENTER)).toEqual({
      tabs: [],
      empty:
        "No mortgage addedIf you have a mortgage, add it to see your payment and when the term ends.Add a mortgage",
      prompt: null,
      hero: null,
      strip: [],
      fixEnd: null,
      summary: null,
      equity: null,
      zone: null,
    });
  });

  it("profile says mortgage, no account: No mortgage account added", () => {
    expect(view({ profile: { hasMortgage: true }, accounts: [] }).empty).toBe(
      "No mortgage account addedYour details say you have a mortgage, but no mortgage account has been added. Add one to see your figures here.Add mortgage account",
    );
  });

  it("everything: joint mortgage, both kinds so both tabs, fix ending in 4 months", () => {
    // Two properties with no saved kind ("Home" and "Rental flat"), so the home is ambiguous and
    // loan to value is left out with its reason. 30 April 2027 is 4 months after 2 Dec 2026.
    expect(view(EVERYTHING)).toEqual({
      tabs: ["Residential", "Buy to let"],
      empty: null,
      prompt: null,
      hero: "Monthly payment£1,924Whole loan. Fixed until Apr 2027",
      strip: [
        "Remaining balance£312,000Whole loan, held jointly",
        "Interest rate4.2%",
        "Loan to valueNot setYou have more than one property on Accounts, so we cannot tell which is your home.Choose your home",
      ],
      fixEnd:
        "Your fixed rate ends in 4 months. After a fixed rate ends, the rate your lender charges can change.Try a rate change",
      summary:
        "Your detailsThe saved details behind your mortgage figures.EditSaved. Last updated November 2026TypeResidentialMortgage accountResidential mortgageRepayment typeRepaymentYears left20 years",
      equity: null,
      zone: "Starting from your saved mortgage figures, shown above.",
    });
  });

  it("everything, buy to let tab: the buy-to-let mortgage's own figures", () => {
    view(EVERYTHING);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Buy to let" }));
    expect({
      hero: text("#mortgage-hero"),
      strip: [...document.querySelectorAll("[data-kpi-card], [data-testid='kpi-card']")].map(
        (k) => k.textContent,
      ),
      fixEnd: text("#mortgage-refinance-warning"),
    }).toEqual({
      // No repayment type saved: buy to let reads interest-only, 138,000 x 5.4% / 12 = 621.
      // "Rental flat" has no saved kind and no buy-to-let name, so no rental is found for it.
      hero: "Remaining balance£138,000Buy to let, interest-only",
      strip: [
        "Monthly payment£621Estimate",
        "Interest rate5.4%",
        "Loan to valueNot setAdd the property value",
      ],
      fixEnd: null,
    });
  });

  it("balance only: one plain figure and the prompt lists rate and years left", () => {
    expect(view({ accounts: [mortgage({ balance: -135_400 })] }).prompt).toBe(
      "Remaining balance£135,400Add your interest rate and years left to see when the term ends and what overpaying would changeAdd mortgage details",
    );
  });

  it("buy to let with a balance only: the prompt never asks for years left", () => {
    expect(
      view({
        accounts: [
          mortgage({ id: "b1", name: "Flat", accountSubtype: "btl_mortgage", balance: -90_000 }),
        ],
      }).prompt,
    ).toBe(
      "Remaining balance£90,000Add your buy to let mortgage interest rate to see your monthly payment and what overpaying would changeAdd mortgage details",
    );
  });

  it("balance and rate: two plain figures, rate as entered to 2 places", () => {
    expect(view({ accounts: [mortgage({ balance: -135_400, interestRate: 4.25 })] }).prompt).toBe(
      "Remaining balance£135,400Interest rate4.25%Add your years left to see when the term ends and what overpaying would changeAdd mortgage details",
    );
  });

  it("rate and term, no balance: the prompt asks for the balance", () => {
    // 300 months = 25 years.
    expect(
      view({ accounts: [mortgage({ balance: 0, interestRate: 4, termMonths: 300 })] }).prompt,
    ).toBe(
      "Interest rate4%Years left25 yearsAdd your balance to see when the term ends and what overpaying would changeAdd mortgage details",
    );
  });

  it("a rate of 0 is not entered: no payment worked out, the prompt asks for the rate", () => {
    expect(
      view({ accounts: [mortgage({ balance: -135_400, interestRate: 0, termMonths: 240 })] })
        .prompt,
    ).toBe(
      "Remaining balance£135,400Years left20 yearsAdd your interest rate to see when the term ends and what overpaying would changeAdd mortgage details",
    );
  });

  it("complete with no payment saved and no home value: balance hero, estimated payment", () => {
    // 135,400 at 4.5% over 240 months: r = 0.00375, payment = P r / (1 - (1 + r)^-240) = 856.6,
    // shown as £857. Last updated from the profile's own date, as no month is recorded.
    expect(
      view({
        profile: { updatedAt: "2026-11-20T10:00:00Z" },
        accounts: [mortgage({ balance: -135_400, interestRate: 4.5, termMonths: 240 })],
      }),
    ).toEqual({
      tabs: [],
      empty: null,
      prompt: null,
      hero: "Remaining balance£135,400Repayment mortgage",
      strip: [
        "Monthly payment£857Estimate",
        "Interest rate4.5%",
        "Loan to valueNot setAdd your home's value",
      ],
      fixEnd: null,
      summary:
        "Your detailsThe saved details behind your mortgage figures.EditSaved. Last updated 20 November 2026TypeResidentialMortgage accountMortgageRepayment typeRepaymentYears left20 years",
      equity: null,
      zone: "Starting from your saved mortgage figures, shown above.",
    });
  });

  it("interest-only: the payment is the interest, 150,000 x 4.8% / 12 = 600", () => {
    // Loan to value 150,000 / 400,000 = 37.5%; equity 250,000.
    expect(
      view({
        accounts: [
          mortgage({
            balance: -150_000,
            interestRate: 4.8,
            termMonths: 180,
            repaymentType: "interest-only",
          }),
          { ...HOME, balance: 400_000 },
        ],
      }),
    ).toEqual({
      tabs: [],
      empty: null,
      prompt: null,
      hero: "Remaining balance£150,000Interest-only mortgage",
      strip: ["Monthly payment£600Estimate", "Interest rate4.8%", "Loan to value37.5%"],
      fixEnd: null,
      summary:
        "Your detailsThe saved details behind your mortgage figures.EditSavedTypeResidentialMortgage accountMortgageRepayment typeInterest-onlyYears left15 years",
      equity: "Your equity£250,000",
      zone: "Starting from your saved mortgage figures, shown above.",
    });
  });

  it("two residential mortgages: the first is shown, loan to value on it alone", () => {
    // 100,000 / 300,000 = 33.33...%, shown to 1 place: 33.3%.
    const v = view({
      accounts: [
        mortgage({ name: "First mortgage", balance: -100_000, interestRate: 3.9, termMonths: 120 }),
        mortgage({
          id: "m2",
          name: "Second charge",
          balance: -20_000,
          interestRate: 7.5,
          termMonths: 60,
        }),
        HOME,
      ],
    });
    expect(v.hero).toBe("Remaining balance£100,000Repayment mortgage");
    expect(v.strip).toEqual([
      "Monthly payment£1,008Estimate",
      "Interest rate3.9%",
      "Loan to value33.3%",
    ]);
    expect(v.summary).toContain("Mortgage accountFirst mortgage");
  });

  it("two properties that could be the home: loan to value left out with the reason", () => {
    const v = view({
      accounts: [
        mortgage({ balance: -100_000, interestRate: 3.9, termMonths: 120 }),
        { id: "p1", name: "House", type: "Property", balance: 300_000 },
        { id: "p2", name: "Cottage", type: "Property", balance: 200_000 },
      ],
    });
    expect(v.strip[2]).toBe(
      "Loan to valueNot setYou have more than one property on Accounts, so we cannot tell which is your home.Choose your home",
    );
    expect(v.summary).not.toContain("Your equity");
    expect(v.equity).toBeNull();
  });

  it("a fixed rate that has ended: said in the subline and the one line", () => {
    const v = view({
      accounts: [
        mortgage({
          balance: -100_000,
          interestRate: 3.9,
          termMonths: 120,
          fixedRateEndDate: "2026-10-31",
        }),
        HOME,
      ],
    });
    expect(v.hero).toBe("Remaining balance£100,000Fixed rate has ended");
    expect(v.fixEnd).toBe(
      "Your fixed rate has ended. After a fixed rate ends, the rate your lender charges can change.Try a rate change",
    );
  });

  it("a fixed rate ending next month, payment saved with pence: hero rounds to the pound", () => {
    // 1,010.40 shows as £1,010. 15 Jan 2027 is 1 month away: "1 month", singular.
    const v = view({
      accounts: [
        mortgage({
          balance: -100_000,
          interestRate: 3.9,
          termMonths: 120,
          fixedRateEndDate: "2027-01-15",
          monthlyContribution: 1010.4,
        }),
        HOME,
      ],
    });
    expect(v.hero).toBe("Monthly payment£1,010Fixed until Jan 2027");
    expect(v.fixEnd).toBe(
      "Your fixed rate ends in 1 month. After a fixed rate ends, the rate your lender charges can change.Try a rate change",
    );
  });

  it("buy to let only: lands on it, loan to value over the linked rental", () => {
    // 150,000 / 250,000 = 60%. Interest-only at 5%: 150,000 x 5% / 12 = 625. No years left asked.
    expect(
      view({
        accounts: [
          mortgage({
            id: "b1",
            name: "Flat 2 mortgage",
            accountSubtype: "btl_mortgage",
            balance: -150_000,
            interestRate: 5,
            repaymentType: "interest-only",
            linkedAccountId: "r1",
          }),
          {
            id: "r1",
            name: "Flat 2",
            type: "Property",
            accountSubtype: "rental",
            balance: 250_000,
          },
        ],
      }),
    ).toEqual({
      tabs: [],
      empty: null,
      prompt: null,
      hero: "Remaining balance£150,000Buy to let, interest-only",
      strip: ["Monthly payment£625Estimate", "Interest rate5%", "Loan to value60%"],
      fixEnd: null,
      summary:
        "Your detailsThe saved details behind your mortgage figures.EditSavedTypeBuy to letMortgage accountFlat 2 mortgageRepayment typeInterest-only",
      equity: "Your equity£100,000",
      zone: "Starting from your saved mortgage figures, shown above.",
    });
  });
});

describe("the mortgage what-ifs (characterisation)", () => {
  it("homeowner rate change, 1 point either way, from the balance when the fix ends", () => {
    view(HOMEOWNER);
    expect(rateChange()).toEqual({
      result:
        "Payment at 4.5%£1,251Starting from your estimated balance of £174,547 when your fixed rate ends in August 2028.",
      comparisons:
        "Payment at 5.5%, 1 point higher£1,343 (+£93)Payment at 3.5%, 1 point lower£1,162 (−£89)",
      basis: "Starting from £186,000 at 4.5%, fixed until August 2028.",
    });
  });

  it("everything rate change: from the saved payment, fix ends in April 2027", () => {
    view(EVERYTHING);
    expect(rateChange()).toEqual({
      result:
        "Payment at 4.2%£1,924Starting from your estimated balance of £308,654 when your fixed rate ends in April 2027.",
      comparisons:
        "Payment at 5.2%, 1 point higher£2,091 (+£168)Payment at 3.2%, 1 point lower£1,764 (−£160)",
      basis: "Starting from £312,000 at 4.2%, fixed until April 2027.",
    });
  });

  it("no fixed rate: 1 point either way over the term", () => {
    view({ accounts: [mortgage({ balance: -135_400, interestRate: 4.5, termMonths: 240 })] });
    expect(rateChange()).toEqual({
      result: "Payment at 4.5%£857Over 20 years, repayment.",
      comparisons:
        "Payment at 5.5%, 1 point higher£931 (+£75)Payment at 3.5%, 1 point lower£785 (−£71)",
      basis: "Starting from £135,400 at 4.5%.",
    });
  });

  it("interest-only: each point is 150,000 x 1% / 12 = 125 a month", () => {
    view({
      accounts: [
        mortgage({
          balance: -150_000,
          interestRate: 4.8,
          termMonths: 180,
          repaymentType: "interest-only",
        }),
        { ...HOME, balance: 400_000 },
      ],
    });
    expect(rateChange()).toEqual({
      result: "Payment at 4.8%£600Over 15 years, interest-only.",
      comparisons:
        "Payment at 5.8%, 1 point higher£725 (+£125)Payment at 3.8%, 1 point lower£475 (−£125)",
      basis: "Starting from £150,000 at 4.8%.",
    });
  });

  it("buy to let with no term: interest-only over 12 months, no term note", () => {
    view({
      accounts: [
        mortgage({
          id: "b1",
          name: "Flat 2 mortgage",
          accountSubtype: "btl_mortgage",
          balance: -150_000,
          interestRate: 5,
          repaymentType: "interest-only",
          linkedAccountId: "r1",
        }),
        { id: "r1", name: "Flat 2", type: "Property", accountSubtype: "rental", balance: 250_000 },
      ],
    });
    expect(rateChange()).toEqual({
      result: "Payment at 5%£625",
      comparisons:
        "Payment at 6%, 1 point higher£750 (+£125)Payment at 4%, 1 point lower£500 (−£125)",
      basis: "Starting from £150,000 at 5%.",
    });
  });

  it("a rate of 0 typed into the tool: the lower payment reads £0 change, not minus", () => {
    // 120,000 over 10 years at 0% is 1,000 a month; 1 point lower is floored at 0%, the same.
    render(<RateChangeTool annualRatePct={0} loanGbp={120_000} termYears={10} />);
    expect(text("#rate-change-result")).toBe("Payment at 0%£1,000Over 10 years, repayment.");
    expect(text("#rate-change-comparisons")).toBe(
      "Payment at 1%, 1 point higher£1,051 (+£51)Payment at 0%, 1 point lower£1,000 (£0)",
    );
  });

  it("an overpayment that clears the mortgage early", () => {
    view({ accounts: [mortgage({ balance: -100_000, interestRate: 3.9, termMonths: 120 }), HOME] });
    // About 1,008 + 500 = 1,508 a month clears 100,000 at 3.9% in 6 years 3 months,
    // 3 years 9 months inside the 10 year term.
    expect(overpay(500)).toBe(
      "Paid off sooner by3 years 9 monthsLess interest in total (estimate): ~£8,110. Assumes the rate stays at 3.9% for the whole term.Monthly payment with the extra£1,508",
    );
  });

  it("an interest-only overpayment: less to repay at the end of the term", () => {
    view({
      accounts: [
        mortgage({
          balance: -150_000,
          interestRate: 4.8,
          termMonths: 180,
          repaymentType: "interest-only",
        }),
        { ...HOME, balance: 400_000 },
      ],
    });
    // 200 x 180 months = 36,000 less owed at the end. Interest payment 600 + 200 = 800.
    expect(overpay(200)).toBe(
      "Less to repay at the end of the term£36,000 lessLess interest in total (estimate): ~£12,900. Assumes the rate stays at 4.8% for the whole term.Interest payment with the extra£800",
    );
  });
});

describe("the mortgage page's helpers (characterisation)", () => {
  it("firstResidentialFigures: the first residential mortgage's saved figures", () => {
    // 135,400 owed, 4.5%, 240 months = 20 years. The buy-to-let one before it is skipped.
    expect(
      firstResidentialFigures(
        [
          { id: "b1", name: "BTL", type: "Mortgage", accountSubtype: "btl_mortgage", balance: -9 },
          {
            id: "m1",
            name: "Mortgage",
            type: "Mortgage",
            balance: -135_400,
            interestRate: 4.5,
            termMonths: 240,
          },
        ],
        [],
        50_000,
      ),
    ).toEqual({ accountId: "m1", loanAmount: 135_400, interestRate: 4.5, remainingTerm: 20 });
  });

  it("firstResidentialFigures: unsaved figures fall back to the profile balance and 0", () => {
    expect(
      firstResidentialFigures(
        [
          {
            id: "m1",
            name: "Mortgage",
            type: "Mortgage",
            balance: 0,
            interestRate: 0,
            termMonths: 0,
          },
        ],
        [],
        42_000,
      ),
    ).toEqual({ accountId: "m1", loanAmount: 42_000, interestRate: 0, remainingTerm: 0 });
    expect(firstResidentialFigures([], [], 42_000)).toEqual({
      accountId: null,
      loanAmount: 42_000,
      interestRate: 0,
      remainingTerm: 0,
    });
  });

  it("firstResidentialFigures: the latest recorded month is the balance, whole for a joint loan", () => {
    // Joint at 50%, but the page works on the whole loan: the saved 200,000, not the 100,000
    // share. 150 months = 12.5 years.
    expect(
      firstResidentialFigures(
        [
          {
            id: "m1",
            name: "Mortgage",
            type: "Mortgage",
            balance: -200_000,
            interestRate: 4,
            termMonths: 150,
            ownership: "joint",
            sharePercent: 50,
          },
        ],
        [
          { accountId: "m1", year: 2026, month: 10, value: -211_000 },
          { accountId: "m1", year: 2026, month: 11, value: -210_000 },
        ],
        0,
      ),
    ).toEqual({ accountId: "m1", loanAmount: 200_000, interestRate: 4, remainingTerm: 12.5 });
  });

  it("monthlyMortgagePayment: 0 for a rate of 0 or a missing figure, else the formula", () => {
    expect(monthlyMortgagePayment(100_000, 0, 25)).toBe(0);
    expect(monthlyMortgagePayment(100_000, -1, 25)).toBe(0);
    expect(monthlyMortgagePayment(100_000, Number.NaN, 25)).toBe(0);
    // 120,000 at 6% interest-only: 120,000 x 0.06 / 12 = 600.
    expect(monthlyMortgagePayment(120_000, 6, 0, "interest-only")).toBe(600);
    // 100,000 at 6% over 10 years: r = 0.005, n = 120, payment = 1,110.21.
    expect(monthlyMortgagePayment(100_000, 6, 10)).toBeCloseTo(1110.21, 2);
  });

  it.each([
    [0, "0 months"],
    [1, "1 month"],
    [11.6, "1 year"],
    [12, "1 year"],
    [13, "1 year 1 month"],
    [218, "18 years 2 months"],
    [240, "20 years"],
    [-5, "0 months"],
  ])("formatDuration(%s) is %s", (months, words) => {
    expect(formatDuration(months)).toBe(words);
  });

  it("formatYearsLeft reads a fractional term in years", () => {
    // 18.1666... years = 218 months.
    expect(formatYearsLeft(218 / 12)).toBe("18 years 2 months");
    expect(formatYearsLeft(0)).toBe("0 months");
  });

  it.each([
    [4, 0],
    [4.5, 1],
    [4.25, 2],
    [4.2, 1],
    [4.199, 1],
    [4.001, 0],
    [-4.25, 2],
  ])("rateFractionDigits(%s) is %s", (rate, digits) => {
    expect(rateFractionDigits(rate)).toBe(digits);
  });

  it("formatRate shows up to 2 places", () => {
    expect(formatRate(4.5)).toBe("4.5%");
    expect(formatRate(4.256)).toBe("4.26%");
    expect(formatRate(4)).toBe("4%");
  });

  it("formatIsoMonthYear: a short month and the year, never Sept; null when unreadable", () => {
    expect(formatIsoMonthYear("2028-08-31")).toBe("Aug 2028");
    expect(formatIsoMonthYear("2027-09-01T00:00:00Z")).toBe("Sep 2027");
    expect(formatIsoMonthYear("not a date")).toBeNull();
  });

  it("fixedRateEndSentence: months to go, one month, under a month and ended", () => {
    expect(fixedRateEndSentence({ diffMonths: 4, date: "2027-04-30" })).toBe(
      "Your fixed rate ends in 4 months.",
    );
    expect(fixedRateEndSentence({ diffMonths: 1, date: "2027-01-15" })).toBe(
      "Your fixed rate ends in 1 month.",
    );
    expect(fixedRateEndSentence({ diffMonths: 0, date: "2026-12-20", ended: false })).toBe(
      "Your fixed rate ends in less than a month.",
    );
    expect(fixedRateEndSentence({ diffMonths: 0, date: "2026-12-20" })).toBe(
      "Your fixed rate has ended.",
    );
    expect(fixedRateEndSentence({ diffMonths: 3, date: "2026-10-31", ended: true })).toBe(
      "Your fixed rate has ended.",
    );
  });
});
