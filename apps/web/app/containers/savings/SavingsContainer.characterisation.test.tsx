import type { RawAccount, RawAccountDetail } from "@flump/finance-engine";
import { SECTION_OPEN_STORAGE_KEY } from "@repo/ui";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const loader = vi.hoisted(() => ({
  accounts: [] as Array<RawAccount>,
  accountDetails: [] as Array<RawAccountDetail>,
}));

vi.mock("react-router", async () => {
  // The loader sends the shared picture's savings figures, built here from the same rows.
  const { buildWorkspacePicture } = await vi.importActual<
    typeof import("~/utils/financialPicture")
  >("~/utils/financialPicture");
  return {
    useSearchParams: () => [new URLSearchParams(), vi.fn()],
    useInRouterContext: () => false,
    useLoaderData: () => {
      const picture = buildWorkspacePicture({
        accounts: loader.accounts,
        accountDetails: loader.accountDetails,
      });
      return {
        accounts: loader.accounts,
        accountDetails: loader.accountDetails,
        budgetEntries: [],
        userProfile: {},
        savingsBalance: picture.savings.balance,
        savingsBalanceWorking: picture.savings.working,
        isaAllowanceUsed: picture.isaAllowanceUsed,
        isaAllowanceWorking: picture.isaAllowanceWorking,
      };
    },
    useNavigate: () => vi.fn(),
    useFetcher: () => ({ submit: vi.fn(), state: "idle", data: null }),
    Link: ({ to, children }: { to: string; children?: ReactNode }) => <a href={to}>{children}</a>,
  };
});

vi.mock("~/hooks/useUserProfile", async (importOriginal) => {
  const actual = await importOriginal<typeof import("~/hooks/useUserProfile")>();
  return {
    ...actual,
    useUserProfile: () => ({ profile: {}, setProfile: vi.fn(), markChecklistStep: vi.fn() }),
  };
});

vi.mock("recharts", async () => {
  const actual = await vi.importActual<typeof import("recharts")>("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children?: ReactNode }) => (
      <div style={{ width: 500, height: 300 }}>{children}</div>
    ),
  };
});

import SavingsContainer from "./SavingsContainer";

type Row = RawAccount;

/** The homeowner of `apps/e2e/support/personas.ts`, savings rows only (the page lists no others). */
const OWNER: Array<Row> = [
  { id: "o-current", name: "Current account", type: "Current", balance: 3400 },
  {
    id: "o-saver",
    name: "Easy access savings",
    type: "Saving",
    balance: 7600,
    interestRate: 4,
    monthlyContribution: 200,
  },
  {
    id: "o-isa",
    name: "Cash ISA",
    type: "Saving",
    balance: 10_000,
    interestRate: 4.2,
    monthlyContribution: 100,
  },
  { id: "o-pension", name: "Workplace pension", type: "Pension", balance: 96_000 },
];

/** The renter: one easy access saver, no ISA. */
const RENTER: Array<Row> = [
  { id: "r-current", name: "Current account", type: "Current", balance: 1300 },
  {
    id: "r-saver",
    name: "Easy access savings",
    type: "Saving",
    balance: 3200,
    interestRate: 4,
    monthlyContribution: 150,
  },
];

/** A joint saver at 50%, an investment ISA with recorded months and an unrated saver. */
const MIXED: Array<Row> = [
  {
    id: "m-joint",
    name: "Joint saver",
    type: "Saving",
    balance: 8001,
    interestRate: 3.5,
    monthlyContribution: 300,
    ownership: "joint",
    sharePercent: 50,
  },
  {
    id: "m-ss",
    name: "Stocks and shares ISA",
    type: "Investment",
    accountSubtype: "STOCKS_AND_SHARES_ISA",
    balance: 12_000,
    interestRate: 6,
    monthlyContribution: 250,
  },
  { id: "m-plain", name: "Rainy day pot", type: "Saving", balance: 499.5 },
];

/** The investment's recorded months: Jan to Jun 2026, with a "No change" month and a future one. */
const MIXED_DETAILS: Array<RawAccountDetail> = [
  { accountId: "m-ss", month: 1, year: 2026, value: 10_000 },
  { accountId: "m-ss", month: 2, year: 2026, value: 10_400 },
  { accountId: "m-ss", month: 3, year: 2026, value: 10_400, source: "confirmed" },
  { accountId: "m-ss", month: 4, year: 2026, value: 11_000 },
  { accountId: "m-ss", month: 5, year: 2026, value: 11_500 },
  { accountId: "m-ss", month: 6, year: 2026, value: 12_000 },
  { accountId: "m-ss", month: 1, year: 2027, value: 99_999 },
];

/** No monthly saving and no rate anywhere: the strip's one prompt. */
const BARE: Array<Row> = [{ id: "b-saver", name: "Savings", type: "Saving", balance: 2500 }];

beforeEach(() => {
  window.localStorage.removeItem(SECTION_OPEN_STORAGE_KEY);
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  // The ISA months since 6 April and the recorded months are read on 4 December 2026.
  vi.setSystemTime(new Date("2026-12-04T12:00:00Z"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  loader.accounts = [];
  loader.accountDetails = [];
});

const text = (selector: string): string | null =>
  document.querySelector(selector)?.textContent ?? null;

const pageText = (): string => document.body.textContent ?? "";

function firstView(accounts: Array<Row>, details: Array<RawAccountDetail> = []) {
  loader.accounts = accounts;
  loader.accountDetails = details;
  const view = render(<SavingsContainer />);
  return {
    hero: screen.queryByTestId("hero-figure")?.textContent ?? null,
    strip: [...view.container.querySelectorAll("[data-kpi-card], [data-testid='kpi-card']")].map(
      (k) => k.textContent,
    ),
    prompt: pageText().includes(
      "Add what you save each month and your interest rates to see more here",
    ),
    rows: [...view.container.querySelectorAll("[data-list-row]")].map((r) => r.textContent),
    // The recorded returns section left the page (owner, 20 December 2026, S6).
    returns: text("#investment-returns"),
    zoneSummary: pageText().match(/Starting from your total savings[^.]*\./)?.[0] ?? null,
    empty: screen.queryByRole("heading", { level: 2, name: "No savings accounts yet" }) !== null,
  };
}

/**
 * The Savings page's figures and rules as web works them out today, pinned before they move into
 * the engine (E12 S12 PR A, the S5 method). Written and run against web's own code first; after
 * the move only import lines may change, never an expected value, except where the owner changes
 * the page (20 December 2026: the strip's captions, the interest label, the recorded returns
 * section and the pay change hand-over left; Time to a target counts interest). The page is driven from saved
 * rows through web's loader path (the shared picture's total and ISA figures), so what is pinned
 * is what the page shows. Sums are worked out by hand beside each case; the compound projections
 * come from `projectCompoundSavings`, which this slice does not change, with a rough check beside.
 */

describe("the first view", () => {
  it("the homeowner: hero, a strip of three, rows and the zone's line", () => {
    // Total 7,600 + 10,000 = 17,600 over 2 accounts. Saved each month 200 + 100 = 300.
    // Interest: 7,600 x 4% = 304 plus 200 a month at 4% (about 44) = 348; 10,000 x 4.2% = 420
    // plus 100 a month at 4.2% (about 23) = 443; 348 + 443 = 791, both parts real, so "before tax"
    // and "ISA interest is tax-free". ISA: 100 a month x 8 months since 6 April (Apr to Nov
    // started, 4 Dec is before the 6th) = 800.
    expect(firstView(OWNER)).toEqual({
      hero: "Total savings£17,600Across 2 savings and investment accounts",
      strip: [
        "Saved each month£300",
        "Interest earned over the next year£791",
        "Paid into ISAs this tax year£800",
      ],
      prompt: false,
      rows: ["Easy access savingsSavings£7,600", "Cash ISASavings£10,000"],
      returns: null,
      zoneSummary: "Starting from your total savings, shown above.",
      empty: false,
    });
  });

  it("the renter: one account, no ISA card, interest before tax only", () => {
    // 3,200 x 4% = 128 plus 150 a month at 4% (about 33) = 161. No ISA account: two cards.
    expect(firstView(RENTER)).toEqual({
      hero: "Total savings£3,200Across 1 savings or investment account",
      strip: ["Saved each month£150", "Interest earned over the next year£161"],
      prompt: false,
      rows: ["Easy access savingsSavings£3,200"],
      returns: null,
      zoneSummary: "Starting from your total savings, shown above.",
      empty: false,
    });
  });

  it("a joint saver at its share, an investment with recorded months and an unrated pot", () => {
    // Joint 8,001 x 50% = 4,000.50; total 4,000.50 + 12,000 + 499.50 = 16,500. Rows round each
    // balance: 4,001 and 500. Saved each month 300 x 50% + 250 = 400. Interest counts cash with a
    // rate only: 4,000.50 x 3.5% = 140 plus 150 a month at 3.5% (about 29) = 169, no ISA cash.
    // The investment is a Stocks and Shares ISA, but its pay-ins are not cash interest; the ISA
    // card shows only beside another card, and here the ISA is an investment. Recorded return:
    // Jan, Feb, Apr, May, Jun 2026 ("No change" in March left out, Jan 2027 is in the future).
    expect(firstView(MIXED, MIXED_DETAILS)).toEqual({
      hero: "Total savings£16,500Across 3 savings and investment accounts",
      strip: ["Saved each month£400", "Interest earned over the next year£169"],
      prompt: false,
      rows: [
        "Joint saverSavings · Joint, 50%£4,001",
        "Stocks and shares ISAInvestments£12,000",
        "Rainy day potSavings£500",
      ],
      // No recorded returns section, even with the investment's recorded months (S6).
      returns: null,
      zoneSummary: "Starting from your total savings, shown above.",
      empty: false,
    });
  });

  it("no monthly saving and no rate: the one prompt", () => {
    expect(firstView(BARE)).toEqual({
      hero: "Total savings£2,500Across 1 savings or investment account",
      strip: [],
      prompt: true,
      rows: ["Savings£2,500"],
      returns: null,
      zoneSummary: "Starting from your total savings, shown above.",
      empty: false,
    });
  });

  it("no savings account (a current account and a pension do not count): the empty state", () => {
    expect(
      firstView([
        { id: "c", name: "Current", type: "Current", balance: 100 },
        { id: "p", name: "Pension", type: "Pension", balance: 100 },
      ]),
    ).toMatchObject({ hero: null, strip: [], rows: [], empty: true });
  });
});

/** Types a figure into a slider's value box, as a person would for an exact amount. */
const slide = (name: RegExp, value: number) =>
  fireEvent.change(
    screen.getByRole("textbox", { name: new RegExp(`${name.source} input`, name.flags) }),
    {
      target: { value: String(value) },
    },
  );

/** The forecast tab after the given changes. */
function forecast(accounts: Array<Row>, change?: () => void) {
  loader.accounts = accounts;
  render(<SavingsContainer />);
  change?.();
  act(() => {
    vi.advanceTimersByTime(2000);
  });
  const showData = screen.queryByRole("button", { name: /Show data/ });
  if (showData) {
    fireEvent.click(showData);
  }
  const rows = [...document.querySelectorAll("table tbody tr")];
  const open = {
    rate: screen.getByRole<HTMLInputElement>("slider", { name: /Rate \(AER\)/i }).value,
    monthly: screen.getByRole("slider", { name: /Monthly amount/i }).getAttribute("aria-valuenow"),
    outcome: pageText().match(/Estimated balance in \d+ years?£[\d,]+ to £[\d,]+/)?.[0] ?? null,
    split: text("#savings-forecast-split"),
    goal: text("#savings-forecast-goal"),
    firstYear: rows[0]?.textContent ?? null,
    lastYear: rows.at(-1)?.textContent ?? null,
    flat: pageText().includes("In this estimate your balance stays the same."),
  };
  return { ...open, summary: spoken() };
}

/** What the zone reads out once an input moved, or null while the figures are the saved ones. */
function spoken(): string | null {
  // The zone waits for the figures to settle before it reads them out.
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  const zone = screen.getByRole("region", { name: "How your savings could grow" });
  return within(zone).getByRole("status").textContent || null;
}

const setGoal = (value: number) => {
  fireEvent.click(screen.getByRole("button", { name: /Goal and inflation options/ }));
  const input = screen.getByRole<HTMLInputElement>("textbox", { name: /Your own goal/ });
  fireEvent.change(input, { target: { value: String(value) } });
  fireEvent.blur(input);
};

describe("Balance over time", () => {
  it("opens on the saved figures: the rate weighted by balance, to one place", () => {
    // Rate: (7,600 x 4 + 10,000 x 4.2) / 17,600 = 72,400 / 17,600 = 4.1136, shown as 4.1.
    // Monthly rate (1.041)^(1/12) - 1 = 0.3355%. 17,600 x 1.041^5 = 17,600 x 1.2225 = 21,516;
    // 300 a month for 60 months: 300 x (1.2225 - 1) / 0.003355 = 19,896 (18,000 paid in);
    // together about 41,412 (the schedule adds each payment after the month's interest: 41,418),
    // ~£41,400 to three figures. At 3.1%: 17,600 x 1.031^5 = 20,502 and 300 x (1.1649 - 1) / 0.002547 =
    // 19,425, about 39,924; at 5.1%: 17,600 x 1.2824 = 22,570 and 300 x 0.2824 / 0.004154 = 20,394,
    // about 42,963. Interest 41,418 - 17,600 - 18,000 = 5,818, ~£5,820.
    expect(forecast(OWNER)).toEqual({
      rate: "4.1",
      monthly: "300",
      outcome: "Estimated balance in 5 years£39,900 to £43,000",
      split: "You pay in£18,000Interest at 4.1%~£5,820",
      goal: null,
      firstYear: "2026£17,600£17,600£17,600",
      lastYear: "2031~£39,900~£41,400~£43,000",
      summary: null,
      flat: false,
    });
  });

  it("a typed monthly amount and years: the outcome and what the zone reads out", () => {
    // 500 a month for 120 months = 60,000 paid in; growth on that and the 17,600 makes ~£100,000.
    expect(
      forecast(OWNER, () => {
        slide(/Monthly amount/i, 500);
        slide(/Years ahead/i, 10);
      }),
    ).toEqual({
      rate: "4.1",
      monthly: "500",
      outcome: "Estimated balance in 10 years£94,000 to £107,000",
      split: "You pay in£60,000Interest at 4.1%~£22,400",
      goal: null,
      firstYear: "2026£17,600£17,600£17,600",
      lastYear: "2036~£94,000~£100,000~£107,000",
      summary: "Illustration: £94,000 to £107,000 in 10 years",
      flat: false,
    });
  });

  it("nothing paid in and no rate: no outcome, the flat line and the prompt", () => {
    const result = forecast(OWNER, () => {
      slide(/Monthly amount/i, 0);
      slide(/Rate \(AER\)/i, 0);
    });
    expect(result.outcome).toBeNull();
    expect(result.flat).toBe(true);
    expect(result.summary).toBe(
      "Illustration: Add a monthly amount or an interest rate to see how your savings could grow.",
    );
  });

  it("in today's money the rate is the real rate after 2% inflation", () => {
    // Real rate (1.041 / 1.02) - 1 = 2.06%. 17,600 and 300 a month for 5 years at 2.06%:
    // about 19,490 + 18,950 = 38,440. At 3.1% and 5.1% the real rates are 1.08% and 3.04%:
    // 18,571 + 18,481 = 37,052 and 20,440 + 19,392 = 39,832.
    const result = forecast(OWNER, () => {
      fireEvent.click(screen.getByRole("button", { name: /Goal and inflation options/ }));
      fireEvent.click(screen.getByRole("checkbox", { name: /Show in today's money/ }));
    });
    expect(result.outcome).toBe("Estimated balance in 5 years£37,100 to £39,800");
    expect(pageText()).toContain("Allows for 2% a year inflation, as the retirement plan does.");
  });

  it("a goal: already above, the time to reach it, and not within 50 years", () => {
    expect(forecast(OWNER, () => setGoal(10_000)).goal).toBe(
      "Your starting amount is already above your goal.",
    );
    cleanup();
    // 17,600 to 25,000 at 300 a month is 7,400 / 300 = 24.7 months without interest. Monthly
    // rate (1.041)^(1/12) - 1 = 0.335%: after 20 months 17,600 grows to about 18,820 and 20 x 300
    // with its growth to about 6,190, together 25,010, just over: 20 months, under 24 so in months.
    expect(forecast(OWNER, () => setGoal(25_000)).goal).toBe(
      "Estimated time to reach your goal at 4.1%: 20 months",
    );
    cleanup();
    // 100,000: after 170 months 17,600 x 1.041^(170/12) = 31,127 and 300 a month to about 68,730,
    // 99,857, short; after 171 months 31,231 + 69,250 = 100,481: 171 months = 14 years 3 months.
    expect(forecast(OWNER, () => setGoal(100_000)).goal).toBe(
      "Estimated time to reach your goal at 4.1%: 14 years 3 months",
    );
    cleanup();
    // No pay-in and no rate never grows: not within 600 months, said as 50 years.
    expect(
      forecast(OWNER, () => {
        slide(/Monthly amount/i, 0);
        slide(/Rate \(AER\)/i, 0);
        setGoal(100_000);
      }).goal,
    ).toBeNull();
  });
});

/** The Time to a target tab after the given changes. */
function deposit(accounts: Array<Row>, change?: () => void) {
  loader.accounts = accounts;
  render(<SavingsContainer />);
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Time to a target" }));
  change?.();
  act(() => {
    vi.advanceTimersByTime(2000);
  });
  const result = document.querySelector("#deposit-timeline-result");
  const open = {
    target: screen.getByRole("slider", { name: /Target amount/i }).getAttribute("aria-valuenow"),
    result: result?.textContent ?? null,
  };
  return { ...open, summary: spoken() };
}

describe("Time to a target", () => {
  it("opens on the next round 5,000 above the total, with the months and the month reached", () => {
    // Target: floor(17,600 / 5,000) + 1 = 4, x 5,000 = 20,000. Still to save 20,000 - 17,600 =
    // 2,400. The accounts' rate weighted by balance: (7,600 x 4 + 10,000 x 4.2) / 17,600 =
    // 4.1136%, the forecast's 4.1%. Monthly r = 1.041^(1/12) - 1 = 0.0033541, 300 / r =
    // 89,442.91; after n months the balance is (17,600 + 89,442.91) x (1 + r)^n - 89,442.91:
    // n = 6 gives £19,772.34 (short), n = 7 gives £20,138.66. So 7 months (8 without interest),
    // reached 7 months after December 2026: July 2027.
    expect(deposit(OWNER)).toEqual({
      target: "20000",
      result:
        "Time to your target7 monthsStill to save: £2,400. Includes interest at 4.1% a year.Reached byJul 2027",
      summary: null,
    });
  });

  it("a total on a round 5,000 opens one step above it", () => {
    // floor(10,000 / 5,000) + 1 = 3, so 15,000.
    expect(
      deposit([{ id: "s", name: "Saver", type: "Saving", balance: 10_000, monthlyContribution: 1 }])
        .target,
    ).toBe("15000");
  });

  it("a target met, one reached on interest alone, and one in years and months", () => {
    expect(deposit(OWNER, () => slide(/Target amount/i, 15_000)).summary).toBe(
      "Illustration: Your starting amount already meets this target.",
    );
    cleanup();
    // Nothing saved a month: 17,600 x 1.041^(n / 12) >= 20,000. n = 38: £19,988.18 (short);
    // n = 39: £20,055.23. So 39 months, 3 years 3 months (never, without interest).
    expect(deposit(OWNER, () => slide(/Monthly saving/i, 0)).summary).toBe(
      "Illustration: Estimated time to reach target: 3 years 3 months",
    );
    cleanup();
    // 40,000 at 300 a month and 4.1%, as above: n = 56 gives £39,677.42 (short), n = 57 gives
    // £40,110.51. So 57 months, 4 years 9 months (75 without interest), reached 57 months after
    // December 2026: September 2031.
    const far = deposit(OWNER, () => slide(/Target amount/i, 40_000));
    expect(far.result).toBe(
      "Time to your target4 years 9 monthsStill to save: £22,400. Includes interest at 4.1% a year.Reached bySep 2031",
    );
    expect(far.summary).toBe("Illustration: Estimated time to reach target: 4 years 9 months");
  });
});
