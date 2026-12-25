import type { PensionProfile, RawAccount } from "@flump/finance-engine";
import { domAs } from "@repo/ui/testing";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

interface LoaderValue {
  accounts?: Array<RawAccount>;
  accountDetails?: Array<never>;
  userProfile?: PensionProfile;
}

interface LoaderBox {
  value: LoaderValue;
}

const loader = vi.hoisted((): LoaderBox => ({ value: {} }));
const mockUpdateProfile = vi.hoisted(() => vi.fn());

vi.mock("react-router", () => ({
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
  useLocation: () => ({ hash: "", pathname: "/app/pension", search: "" }),
  Link: ({ children, to }: { children?: ReactNode; to: string }) => <a href={to}>{children}</a>,
  useLoaderData: () => loader.value,
  useNavigate: () => vi.fn(),
  useFetcher: () => ({ submit: vi.fn(), state: "idle" }),
}));

vi.mock("~/hooks/useUserProfile", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/hooks/useUserProfile")>()),
  useUserProfile: () => ({
    profile: {},
    updateProfile: mockUpdateProfile,
    markChecklistStep: vi.fn(),
  }),
}));

vi.mock("~/hooks/useFormatCurrency", () => ({
  useFormatCurrency: () => ({
    formatCurrency: (val: number) =>
      new Intl.NumberFormat("en-GB", {
        style: "currency",
        currency: "GBP",
        maximumFractionDigits: 0,
      }).format(val),
  }),
}));

import PensionContainer from "./PensionContainer";

interface Household {
  profile: PensionProfile;
  accounts: Array<RawAccount>;
}

/** The homeowner of `apps/e2e/support/personas.ts`: £58,000, 8% and 5%, net pay, one pot. */
const OWNER: Household = {
  profile: {
    employmentType: "employed",
    annualSalary: 58_000,
    taxRegion: "ENGLAND",
    studentLoanPlans: [],
    pensionPercent: 8,
    pensionEmployerPercent: 5,
    isSalarySacrifice: false,
  },
  accounts: [
    { id: "o-current", name: "Current account", type: "Current", balance: 3400 },
    {
      id: "o-pension",
      name: "Workplace pension",
      type: "Pension",
      balance: 96_000,
      interestRate: 5,
    },
  ],
};

/** The renter: £32,000, 5% and 4%, net pay, Plan 2, one pot. */
const RENTER: Household = {
  profile: {
    employmentType: "employed",
    annualSalary: 32_000,
    taxRegion: "ENGLAND",
    studentLoanPlans: ["PLAN_2"],
    pensionPercent: 5,
    pensionEmployerPercent: 4,
    isSalarySacrifice: false,
  },
  accounts: [
    { id: "r-pension", name: "Workplace pension", type: "Pension", balance: 9000, interestRate: 5 },
  ],
};

/**
 * In the Personal Allowance taper: £112,000 by salary sacrifice at 4%, the employer passing its
 * NI on, a current pot paid into and a past pot whose payment no longer counts.
 */
const TAPER: Household = {
  profile: {
    employmentType: "employed",
    annualSalary: 112_000,
    taxRegion: "ENGLAND",
    pensionPercent: 4,
    pensionEmployerPercent: 6,
    isSalarySacrifice: true,
    isSalarySacrificeEmployerNi: true,
  },
  accounts: [
    {
      id: "t-now",
      name: "Workplace pot",
      type: "Pension",
      balance: 150_000.4,
      monthlyContribution: 200,
      isCurrent: true,
    },
    {
      id: "t-old",
      name: "Old pot",
      type: "Pension",
      balance: 40_000,
      monthlyContribution: 75,
      isCurrent: false,
    },
  ],
};

/** Near the taper with no region saved: the general line and the rates assumption. */
const NEAR: Household = {
  profile: {
    employmentType: "employed",
    annualSalary: 95_000,
    taxRegion: null,
    pensionPercent: 0,
    pensionEmployerPercent: 3,
    isSalarySacrifice: false,
  },
  accounts: [{ id: "n-pot", name: "Pot", type: "Pension", balance: 1000 }],
};

/** A salary with no rates or method answered, and no pot. */
const UNANSWERED: Household = {
  profile: { employmentType: "employed", annualSalary: 40_000, taxRegion: "ENGLAND" },
  accounts: [],
};

/** A pot and no salary. */
const NO_SALARY: Household = {
  profile: { pensionPercent: 5, pensionEmployerPercent: 3, isSalarySacrifice: true },
  accounts: [{ id: "s-pot", name: "Pot", type: "Pension", balance: 5000, monthlyContribution: 50 }],
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // The 2026/27 rules apply on 4 December 2026.
  vi.setSystemTime(new Date("2026-12-04T12:00:00Z"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  mockUpdateProfile.mockReset();
});

const text = (selector: string): string | null =>
  document.querySelector(selector)?.textContent ?? null;

const pageText = (): string => document.body.textContent ?? "";

/** A section's words without the page's main action on its heading (a button, not a detail). */
const sectionText = (selector: string): string | null => {
  const el = document.querySelector(selector);
  if (!el) {
    return null;
  }
  const copy = domAs(el.cloneNode(true), Element);
  for (const actions of copy.querySelectorAll("[data-page-actions]")) {
    actions.remove();
  }
  return copy.textContent;
};

function load({ profile, accounts }: Household) {
  loader.value = { accounts, accountDetails: [], userProfile: profile };
}

function firstView(household: Household) {
  load(household);
  const view = render(<PensionContainer />);
  const rules = screen.queryByRole("button", { name: "UK pension rules" });
  if (rules) {
    fireEvent.click(rules);
  }
  return {
    hero: screen.queryByTestId("hero-figure")?.textContent ?? null,
    strip: [...view.container.querySelectorAll("[data-kpi-card], [data-testid='kpi-card']")].map(
      (k) => k.textContent,
    ),
    rows: [...view.container.querySelectorAll("[data-list-row]")].map((r) => r.textContent),
    // The rules drawer sits in this section too; `rules` holds its lines.
    details: sectionText("#pension-details")?.split("UK pension rules")[0] ?? null,
    rules: [...document.querySelectorAll("#pension-rules li")].map((li) => li.textContent),
    zoneSummary: pageText().match(/Starting from your contribution[^.]*\./)?.[0] ?? null,
    trap: text("#pension-trap-note"),
    empty: screen.queryByRole("heading", { level: 2, name: "No pension pots yet" }) !== null,
  };
}

/**
 * The Pension page's figures and rules as web works them out today, pinned before they move into
 * the engine (E12 S12 PR A, the S5 method). Written and run against web's own code first; after
 * the move only import lines may change, never an expected value. Sums are worked out by hand
 * beside each case. The take-home rows come from the one take-home core, which this slice does not
 * change; the hand check beside each is the marginal rate times the change.
 */

const rulesFor = (paidIn: string | null, method: string): Array<string> => [
  ...(paidIn === null ? [] : [`At your saved figures, ${paidIn} a year is paid in.`]),
  "The standard annual allowance is £60,000 a year.",
  "The tax-free lump sum allowance is £268,275.",
  "The full new State Pension is £12,547.60 a year.",
  "The auto-enrolment minimum is 8% of the pay that counts for your pension. At least 3% of that comes from your employer.",
  method,
];

describe("the first view", () => {
  it("the homeowner: the pot, going in each month, details, rules and the zone's line", () => {
    // Going in: 58,000 x (8% + 5%) / 12 = 628.33, shown £628; a year 628.33 x 12 = 7,540.
    // The zone: 8% of 58,000 / 12 = 386.67, about £387. One pot: its row has no balance.
    expect(firstView(OWNER)).toEqual({
      hero: "Total in your pots£96,000In 1 pension pot",
      strip: ["Going in each month£628You and your employer"],
      rows: ["Workplace pensionNothing besides what goes in from your salary"],
      details:
        "Your potsWhat is paid straight into each pot, then what goes in from your salary.Workplace pensionNothing besides what goes in from your salarySalary and contributionsEditSalary£58,000 a yearYou pay8% of salary, about £387 a monthEmployer pays5% of salary, about £242 a monthMethodNo salary sacrifice",
      rules: rulesFor("£7,540", "Your details say this is not paid by salary sacrifice."),
      zoneSummary:
        "Starting from your contribution of 8% of your £58,000 salary, about £387 a month.",
      trap: null,
      empty: false,
    });
  });

  it("the renter: 5% and 4% of 32,000", () => {
    // 32,000 x 9% / 12 = 240; a year 2,880. 5% / 12 = 133.33; 4% / 12 = 106.67.
    expect(firstView(RENTER)).toEqual({
      hero: "Total in your pots£9,000In 1 pension pot",
      strip: ["Going in each month£240You and your employer"],
      rows: ["Workplace pensionNothing besides what goes in from your salary"],
      details:
        "Your potsWhat is paid straight into each pot, then what goes in from your salary.Workplace pensionNothing besides what goes in from your salarySalary and contributionsEditSalary£32,000 a yearYou pay5% of salary, about £133 a monthEmployer pays4% of salary, about £107 a monthMethodNo salary sacrifice",
      rules: rulesFor("£2,880", "Your details say this is not paid by salary sacrifice."),
      zoneSummary:
        "Starting from your contribution of 5% of your £32,000 salary, about £133 a month.",
      trap: null,
      empty: false,
    });
  });

  it("in the taper: employer NI passed on, a current pot's payment, and the £100,000 line", () => {
    // Pots 150,000.40 + 40,000 = 190,000.40, shown £190,000. Going in: 112,000 x 10% / 12 =
    // 933.33; the employer passes on 15% NI on the 4,480 sacrificed (112,000 x 4%) = 672 a year,
    // 56 a month; the current pot's 200 counts and the past pot's 75 does not: 1,189.33.
    // A year: 1,189.33 x 12 = 14,272. Adjusted net income 112,000 - 4,480 = 107,520, less the
    // 2,400 a year paid into the current pot is 105,120: 5,120 above 100,000.
    expect(firstView(TAPER)).toEqual({
      hero: "Total in your pots£190,000In 2 pension pots",
      strip: ["Going in each month£1,189You, your employer and payments into your pots"],
      rows: ["Workplace pot£200 a month£150,000", "Old potPast pot with nothing going in£40,000"],
      details:
        "Your potsWhat is paid straight into each pot, then what goes in from your salary.Workplace pot£200 a month£150,000Old potPast pot with nothing going in£40,000Salary and contributionsEditSalary£112,000 a yearYou pay4% of salary, about £373 a monthEmployer pays6% of salary, about £560 a monthMethodSalary sacrifice with your employer's National Insurance added",
      rules: rulesFor(
        "£14,272",
        "Your details say this is paid by salary sacrifice and your employer adds its National Insurance.",
      ),
      zoneSummary:
        "Starting from your contribution of 4% of your £112,000 salary, about £373 a month.",
      trap: "Your adjusted net income is above £100,000, where the Personal Allowance reduces.In this estimate, an extra contribution of £5,120 a year brings it back to that line. Model this contribution",
      empty: false,
    });
  });

  it("near the taper with no region saved: the general line, a 0% rate shown alone", () => {
    // 95,000 is in the alert band (90,000 to 125,140) and not above 100,000. Going in
    // 95,000 x 3% / 12 = 237.50, shown £238; a year 2,850.
    expect(firstView(NEAR)).toMatchObject({
      strip: ["Going in each month£238You and your employer"],
      rules: rulesFor("£2,850", "Your details say this is not paid by salary sacrifice."),
      zoneSummary:
        "Starting from your contribution of 0% of your £95,000 salary, about £0 a month.",
      trap: "The Personal Allowance reduces when adjusted net income is above £100,000. ",
    });
    // The rates assumption sits behind the "i" beside the line.
    expect(screen.getByRole("button", { name: /Tax region/ })).toBeTruthy();
    expect(document.querySelector("#pension-trap-note button")).not.toBeNull();
  });

  it("a salary with nothing answered: Not set, no figure, the rates prompt and no paid-in line", () => {
    const view = firstView(UNANSWERED);
    expect(view).toEqual({
      hero: "Total in your potsNot setAdd a pension pot to see its value.Add pension pot",
      strip: [],
      rows: [],
      details:
        "Your potsWhat is paid straight into each pot, then what goes in from your salary.Salary and contributionsEditSalary£40,000 a yearYou payNot setEmployer paysNot setMethodNot setAdd your rates from your payslip to see what goes in each month.",
      rules: rulesFor(null, "Contribution method: not set in your details."),
      zoneSummary:
        "Starting from your contribution of 0% of your £40,000 salary, about £0 a month.",
      trap: null,
      empty: false,
    });
    expect(pageText()).toContain("Add your contribution rates to see what goes in each month");
  });

  it("a pot and no salary: the pot payment alone, no pounds beside the rates", () => {
    expect(firstView(NO_SALARY)).toEqual({
      hero: "Total in your pots£5,000In 1 pension pot",
      strip: ["Going in each month£50You and your employer"],
      rows: ["Pot£50 a month"],
      details:
        "Your potsWhat is paid straight into each pot, then what goes in from your salary.Pot£50 a monthSalary and contributionsEditSalaryNot setYou pay5% of salaryEmployer pays3% of salaryMethodSalary sacrifice",
      rules: rulesFor("£600", "Your details say this is paid by salary sacrifice."),
      zoneSummary: null,
      trap: null,
      empty: false,
    });
  });

  it("no pot and no salary: the empty state", () => {
    expect(firstView({ profile: {}, accounts: [] })).toMatchObject({ hero: null, empty: true });
  });
});

function whatIf(household: Household, percent: number | null) {
  load(household);
  render(<PensionContainer />);
  const show = screen.queryByRole("button", { name: "Show estimate: change your contribution" });
  if (show) {
    fireEvent.click(show);
  }
  if (percent !== null) {
    fireEvent.change(screen.getByRole("slider", { name: /Your contribution/ }), {
      target: { value: String(percent) },
    });
  }
  const details = screen.queryByRole("button", { name: "Show details" });
  if (details) {
    fireEvent.click(details);
  }
  const slider = screen.queryByRole<HTMLInputElement>("slider", {
    name: /Your contribution/,
  });
  return {
    effect: text("#pension-take-home-effect"),
    table: [...document.querySelectorAll("#pension-take-home-effect table tbody tr")].map(
      (r) => r.textContent,
    ),
    lead: pageText().includes("Unverified estimate"),
    max: slider?.max ?? null,
    helper: pageText().match(/About £[\d,]+ a month\.( Edited\. Not saved\.)?/)?.[0] ?? null,
  };
}

/**
 * Each pot figure is the monthly change x 139.03: 120 payments growing at 1.05 / 1.02 - 1 = 2.94% a
 * year, so 0.24186% a month, (1.0294118^10 - 1) / 0.0024186 = 139.03. 96.67 gives 13,440; 120.83
 * gives 16,799; 53.33 gives 7,415; 746.67 gives 103,812, each to three figures.
 */
const BASIS =
  " The pot figure is in today's money, if investments grow 5% a year before inflation of 2% and before charges.";
const RESULT = "Change in take-home payAs at tax year 2026/27";
const DETAILS = "Hide detailsWhere the change in take-home pay comes fromPartChange a year";

describe("the contribution what-if", () => {
  it("the homeowner up to 10%: a higher-rate taxpayer's relief", () => {
    // Change 58,000 x 2% = 1,160 a year, net pay, so Income Tax only: 1,160 x 40% = 464 less tax.
    // Take-home -(1,160 - 464) = -696 a year, -58 a month; the pension +1,160 / 12 = +96.67, +£97;
    // relief 96.67 - 58 = 38.67, £39. Pounds at 10%: 5,800 / 12 = 483.33.
    expect(whatIf(OWNER, 10)).toEqual({
      effect: `${RESULT}-£58 a monthCovered by tax and National Insurance relief: £39 a month.${BASIS}Extra into your pension+£97 a monthYour pot after 10 years~£13,400 more${DETAILS}Income Tax-£464`,
      table: ["Income Tax-£464"],
      lead: false,
      max: "40",
      helper: "About £483 a month. Edited. Not saved.",
    });
  });

  it("at the saved rate: No change", () => {
    expect(whatIf(OWNER, null)).toEqual({
      effect:
        "Change in take-home payNo changeMove your contribution to see the estimated effect on take-home pay and your pot.",
      table: [],
      lead: false,
      max: "40",
      helper: "About £387 a month.",
    });
  });

  it("down to 5.5%: take-home rises and the pension falls", () => {
    // Change 58,000 x -2.5% = -1,450 a year; tax +580 (40%). Take-home +870 a year, +72.50 a
    // month shown +£73; the pension -120.83, -£121; relief 120.83 - 72.50 = 48.33, £48.
    expect(whatIf(OWNER, 5.5)).toMatchObject({
      effect: `${RESULT}+£73 a monthCovered by tax and National Insurance relief: £48 a month.${BASIS}Extra into your pension-£121 a monthYour pot after 10 years~£16,800 less${DETAILS}Income Tax£580`,
      helper: "About £266 a month. Edited. Not saved.",
    });
  });

  it("the renter up to 7%: basic rate relief, the student loan unchanged by net pay", () => {
    // Change 32,000 x 2% = 640; tax 640 x 20% = 128. Take-home -512 a year, -42.67 a month (-£43);
    // pension +53.33 (+£53); relief 53.33 - 42.67 = 10.67, £11.
    expect(whatIf(RENTER, 7)).toMatchObject({
      effect: `${RESULT}-£43 a monthCovered by tax and National Insurance relief: £11 a month.${BASIS}Extra into your pension+£53 a monthYour pot after 10 years~£7,420 more${DETAILS}Income Tax-£128`,
      table: ["Income Tax-£128"],
      lead: false,
    });
  });

  it("in the taper up to 12%: tax and NI rows, and the unverified lead", () => {
    // Change 112,000 x 8% = 8,960 by salary sacrifice. Tax: the first 7,520 in the taper at 60%
    // = 4,512, the rest 1,440 at 40% = 576, together 5,088. NI 8,960 x 2% = 179.20. Take-home
    // -(8,960 - 5,088 - 179.20) = -3,692.80, -307.73 a month (-£308); pension +746.67 (+£747);
    // relief 746.67 - 307.73 = 438.93, £439.
    expect(whatIf(TAPER, 12)).toEqual({
      effect: `${RESULT}-£308 a monthCovered by tax and National Insurance relief: £439 a month.${BASIS}Extra into your pension+£747 a monthYour pot after 10 years~£104,000 more${DETAILS}Income Tax-£5,088National Insurance-£179`,
      table: ["Income Tax-£5,088", "National Insurance-£179"],
      lead: true,
      max: "40",
      helper: "About £1,120 a month. Edited. Not saved.",
    });
  });

  it("unanswered rates: the missing facts line in place of a figure", () => {
    expect(whatIf(UNANSWERED, 3).effect).toBe(
      "Add your employment type, salary and pension details in Profile to see the estimated effect on take-home pay and your pot.",
    );
  });

  it("no salary: the zone asks for it and has no input", () => {
    const result = whatIf(NO_SALARY, null);
    expect(result.max).toBeNull();
    expect(pageText()).toContain(
      "Add your salary in Profile to see the effect of a change on your take-home pay and your pot.",
    );
  });

  it("a saved rate above 40% raises the input's ceiling to it", () => {
    expect(whatIf({ ...OWNER, profile: { ...OWNER.profile, pensionPercent: 45 } }, null).max).toBe(
      "45",
    );
  });

  it("a Scottish taxpayer in 2027/28, a year with no Scottish rates: the refusal line", () => {
    vi.setSystemTime(new Date("2027-06-01T12:00:00Z"));
    const result = whatIf({ ...OWNER, profile: { ...OWNER.profile, taxRegion: "SCOTLAND" } }, 10);
    expect(result.table).toEqual([]);
    expect(result.effect).not.toContain("£");
    expect(result.effect).toMatch(/Scottish/);
  });
});

describe("Model this contribution", () => {
  it("seeds the input with the rate that reaches £100,000, up to the next half step", () => {
    // 4% + 5,120 / 112,000 x 100 = 4% + 4.571% = 8.571%, up to the half step: 9%.
    load(TAPER);
    render(<PensionContainer />);
    fireEvent.click(screen.getByRole("button", { name: "Model this contribution" }));
    expect(screen.getByRole<HTMLInputElement>("slider", { name: /Your contribution/ }).value).toBe(
      "9",
    );
  });
});

function openEdit() {
  fireEvent.click(screen.getByRole("button", { name: "Edit salary and contributions" }));
}

describe("saving the details", () => {
  it("sends the rates to two places, a blank rate as not set, and no method when unchanged", async () => {
    load(TAPER);
    render(<PensionContainer />);
    openEdit();
    const employee = screen.getByRole("textbox", { name: /Your contribution \(% of salary\)/ });
    fireEvent.change(employee, { target: { value: "5.555" } });
    fireEvent.blur(employee);
    const employer = screen.getByRole("textbox", { name: /Employer contribution/ });
    fireEvent.change(employer, { target: { value: "" } });
    fireEvent.blur(employer);
    mockUpdateProfile.mockResolvedValue({});
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^Save/ }));
    });
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalledTimes(1));
    // 5.555 to two places is 5.56 (5.555 x 100 = 555.5, rounded half up to 556).
    expect(mockUpdateProfile).toHaveBeenCalledWith({
      annualSalary: 112_000,
      pensionPercent: 5.56,
      pensionEmployerPercent: null,
    });
  });

  it("a changed method is sent, with the employer NI only alongside salary sacrifice", async () => {
    load(OWNER);
    render(<PensionContainer />);
    openEdit();
    fireEvent.click(screen.getByRole("checkbox", { name: /Paid by salary sacrifice/ }));
    mockUpdateProfile.mockResolvedValue({});
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^Save/ }));
    });
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalledTimes(1));
    expect(mockUpdateProfile).toHaveBeenCalledWith({
      annualSalary: 58_000,
      pensionPercent: 8,
      pensionEmployerPercent: 5,
      isSalarySacrifice: true,
      isSalarySacrificeEmployerNi: false,
    });
  });
});
