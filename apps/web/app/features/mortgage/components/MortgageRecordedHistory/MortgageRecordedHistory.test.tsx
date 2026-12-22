import {
  crossoverSentence,
  differenceText,
  missingScheduleSentence,
  scheduleSentence,
  signedText,
} from "@flump/copy/mortgageHistory";
import { SECTION_OPEN_STORAGE_KEY } from "@repo/ui";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import {
  EXAMPLE_CURRENT as CURRENT,
  EXAMPLE_DETAILS,
  EXAMPLE_MORTGAGE as MORTGAGE,
  EXAMPLE_PROPERTY as PROPERTY,
  EXAMPLE_SAVER as SAVER,
  exampleMortgageHistory,
} from "../../mortgageHistoryFixtures";
import { MortgageRecordedHistory } from "./MortgageRecordedHistory";
// Each test starts from the sections' defaults, not one an earlier test opened.
beforeEach(() => localStorage.removeItem(SECTION_OPEN_STORAGE_KEY));

const pounds = (v: number) => `£${v.toLocaleString("en-GB")}`;

/** Render the section and open its drawer, closed by default for the page's figure budget. */
const renderOpen = (history = exampleMortgageHistory()) => {
  const result = render(<MortgageRecordedHistory history={history} />);
  fireEvent.click(screen.getByRole("button", { name: "Your recorded balances" }));
  return result;
};

/** The rows of the table named `name`, as text, header row left out. */
const tableRows = (name: string) =>
  within(screen.getByRole("table", { name }))
    .getAllByRole("row")
    .slice(1)
    .map((r) => r.textContent);

const JOINT_MORTGAGE = { ...MORTGAGE, ownership: "joint", sharePercent: 50 };

describe("<MortgageRecordedHistory />", () => {
  it("keeps every figure in a drawer, closed by default", () => {
    render(<MortgageRecordedHistory history={exampleMortgageHistory()} />);
    expect(screen.getByRole("heading", { name: "Your recorded balances" })).toBeDefined();
    // Closed, its content is hidden from everyone and the header holds no figure.
    const toggle = screen.getByRole("button", { name: "Your recorded balances" });
    const content = document.getElementById(toggle.getAttribute("aria-controls") ?? "");
    expect(content?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByTestId("mortgage-history-header").textContent).not.toMatch(/£|2026/);
    fireEvent.click(screen.getByRole("button", { name: "Your recorded balances" }));
    expect(screen.getByTestId("mortgage-history").textContent).toContain(
      "Recorded each month since January 2026.",
    );
  });

  it("shows the schedule difference, equity and savings for the latest month", () => {
    renderOpen();
    const schedule = screen.getByTestId("mortgage-history-schedule");
    // Schedule for April: 100,000 stepped three months at 0.5% a month less £1,000 a month is
    // 98,492.49; recorded 98,600 less that is 107.51, shown in whole pounds as £108 above.
    expect(schedule.textContent).toContain("Difference in April 2026");
    expect(schedule.textContent).toContain("£108 above the schedule");
    expect(schedule.textContent).toContain(
      "The schedule starts from your balance recorded in January 2026 and uses today's saved interest rate and monthly payment for every month.",
    );
    // April: 312,000 saved property value less 98,600 = 213,400.
    expect(screen.getByTestId("mortgage-history-equity").textContent).toContain("£213,400");
    const savings = screen.getByTestId("mortgage-history-savings");
    // March: 2,000 (carried) + 101,000 = 103,000, at or above the 99,400 carried balance; not
    // every balance is recorded in March, and no later month has them all.
    expect(savings.textContent).toContain(
      "Your savings first reached your mortgage balance in March 2026, a month where not every balance was recorded.",
    );
    // April: 2,400 + 101,000 (carried) = 103,400.
    expect(savings.textContent).toContain("Savings in April 2026£103,400");
    // Each figure carries its working from the same engine call.
    expect(
      screen.getByRole("button", {
        name: "How difference from the repayment schedule is worked out",
      }),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: "How equity is worked out" })).toBeDefined();
    expect(
      screen.getByRole("button", { name: "How savings in April 2026 is worked out" }),
    ).toBeDefined();
  });

  it("gives each figure value its own element, named as its working names it", () => {
    renderOpen();
    for (const [id, value] of [
      ["mortgage-history-schedule-difference", "£108 above the schedule"],
      ["mortgage-history-equity-latest", "£213,400"],
      ["mortgage-history-savings-latest", "£103,400"],
    ] as const) {
      const el = document.getElementById(id);
      expect(el?.textContent).toBe(value);
      expect(el?.hasAttribute("data-figure")).toBe(true);
      expect(document.querySelectorAll(`[id="${id}"]`)).toHaveLength(1);
      expect(document.querySelector(`[data-working-id="${id}-working"]`)?.parentElement).toBe(
        el?.parentElement,
      );
    }
  });

  it("lists every month in the drawer under Balance, marking carried months", () => {
    renderOpen();
    fireEvent.click(screen.getByRole("button", { name: "Show balances by month" }));
    expect(screen.getByRole("columnheader", { name: "Balance" })).toBeDefined();
    expect(screen.queryByRole("columnheader", { name: "Recorded" })).toBeNull();
    const rows = tableRows("Recorded balance and schedule by month");
    expect(rows).toEqual([
      "Jan 2026£100,000£100,000£0",
      "Feb 2026£99,400£99,500−£100",
      "Mar 2026£99,400Carried£98,998",
      "Apr 2026£98,600£98,492+£108",
    ]);
  });

  it("names what is missing and shows no schedule columns", () => {
    const history = exampleMortgageHistory({
      accounts: [{ ...MORTGAGE, interestRate: null }, PROPERTY, CURRENT, SAVER],
    });
    renderOpen(history);
    const schedule = screen.getByTestId("mortgage-history-schedule");
    expect(schedule.textContent).toContain(
      "There is no schedule to compare with, as your interest rate is not saved.",
    );
    expect(schedule.textContent).not.toContain("Difference in");
    fireEvent.click(screen.getByRole("button", { name: "Show balances by month" }));
    expect(screen.queryByRole("columnheader", { name: "Schedule" })).toBeNull();
    expect(screen.getByRole("columnheader", { name: "Balance" })).toBeDefined();
  });

  it("titles an interest-only schedule so, never as a repayment schedule", () => {
    renderOpen(
      exampleMortgageHistory({
        accounts: [{ ...MORTGAGE, repaymentType: "interest-only" as const }],
      }),
    );
    expect(
      screen.getByRole("heading", { name: "Against the interest-only schedule" }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", {
        name: "How difference from the interest-only schedule is worked out",
      }),
    ).toBeDefined();
    expect(screen.getByTestId("mortgage-history-schedule").textContent).not.toContain("repayment");
  });

  it("on a sole mortgage shows one balance for each month in every table", () => {
    renderOpen();
    expect(screen.getByTestId("mortgage-history-schedule").textContent).not.toContain("whole loan");
    fireEvent.click(screen.getByRole("button", { name: "Show equity by month" }));
    fireEvent.click(screen.getByRole("button", { name: "Show savings by month" }));
    expect(screen.queryByRole("columnheader", { name: "Your share of the mortgage" })).toBeNull();
    // April: 98,600 recorded, the same in both tables. Equity 312,000 - 98,600 = 213,400;
    // savings 2,400 + 101,000 = 103,400.
    expect(tableRows("Property value, mortgage balance and equity by month").at(-1)).toBe(
      "Apr 2026£312,000Saved£98,600£213,400",
    );
    expect(tableRows("Savings and mortgage balance by month").at(-1)).toBe(
      "Apr 2026£103,400Not all recorded£98,600",
    );
  });

  it("on a joint mortgage labels the whole loan and your share, and says so", () => {
    renderOpen(
      exampleMortgageHistory({
        accounts: [JOINT_MORTGAGE, PROPERTY, CURRENT, SAVER],
      }),
    );
    const schedule = screen.getByTestId("mortgage-history-schedule");
    expect(schedule.textContent).toContain(
      "These are the whole loan, held jointly. Equity and savings below use your share of it, as net worth does.",
    );
    expect(screen.getByTestId("mortgage-history-equity").textContent).toContain(
      "Your share of the property value less your share of the mortgage balance.",
    );
    // January at 50%: savings 2,000 + 50,000 = 52,000 against 100,000 / 2 = 50,000, all
    // recorded.
    expect(screen.getByTestId("mortgage-history-savings").textContent).toContain(
      "Your savings first reached your mortgage balance in January 2026.",
    );
    // Equity in April: 312,000 less 98,600 / 2 = 49,300 is 262,700.
    expect(document.getElementById("mortgage-history-equity-latest")?.textContent).toBe("£262,700");
    fireEvent.click(screen.getByRole("button", { name: "Show balances by month" }));
    fireEvent.click(screen.getByRole("button", { name: "Show equity by month" }));
    fireEvent.click(screen.getByRole("button", { name: "Show savings by month" }));
    expect(screen.getByRole("columnheader", { name: "Whole loan" })).toBeDefined();
    expect(
      screen.getAllByRole("columnheader", { name: "Your share of the mortgage" }),
    ).toHaveLength(2);
    // The schedule's April is the whole 98,600; equity and savings use 49,300.
    expect(tableRows("Recorded balance and schedule by month").at(-1)).toBe(
      "Apr 2026£98,600£98,492+£108",
    );
    expect(tableRows("Property value, mortgage balance and equity by month").at(-1)).toBe(
      "Apr 2026£312,000Saved£49,300£262,700",
    );
    expect(tableRows("Savings and mortgage balance by month").at(-1)).toBe(
      "Apr 2026£103,400Not all recorded£49,300",
    );
  });

  it("leaves out equity with no linked property and savings with no savings accounts", () => {
    const history = exampleMortgageHistory({
      accounts: [{ ...MORTGAGE, linkedAccountId: null }],
    });
    renderOpen(history);
    expect(screen.queryByTestId("mortgage-history-equity")).toBeNull();
    expect(screen.queryByTestId("mortgage-history-savings")).toBeNull();
    expect(screen.getByTestId("mortgage-history-schedule")).toBeDefined();
  });
});

const format = (v: number) => pounds(Math.round(v));

describe("mortgage history copy", () => {
  it("words the difference the same either way", () => {
    expect(differenceText(107.51, format)).toBe("£108 above the schedule");
    expect(differenceText(-100, format)).toBe("£100 below the schedule");
    expect(differenceText(0, format)).toBe("The same as the schedule");
  });

  it("writes signs only where asked, with a real minus", () => {
    expect(signedText(-8600, format)).toBe("−£8,600");
    expect(signedText(8600, format)).toBe("£8,600");
    expect(signedText(8600, format, true)).toBe("+£8,600");
    expect(signedText(0, format, true)).toBe("£0");
  });

  it("names one or both missing figures", () => {
    expect(missingScheduleSentence(["payment"])).toBe(
      "There is no schedule to compare with, as your monthly payment is not saved.",
    );
    expect(missingScheduleSentence(["rate", "payment"])).toBe(
      "There is no schedule to compare with, as your interest rate and monthly payment are not saved.",
    );
  });

  it("says an interest-only schedule is flat", () => {
    const history = exampleMortgageHistory({
      accounts: [{ ...MORTGAGE, repaymentType: "interest-only" as const }],
    });
    expect(scheduleSentence(history)).toBe(
      "Your mortgage is interest-only, so the schedule stays at the balance recorded in January 2026.",
    );
  });

  it("states when savings never reached the balance, and nothing with no savings", () => {
    const below = exampleMortgageHistory({
      accounts: [MORTGAGE, CURRENT],
    });
    expect(crossoverSentence(below)).toBe(
      "Your savings were below your mortgage balance in every month shown.",
    );
    const none = exampleMortgageHistory({ accounts: [MORTGAGE] });
    expect(crossoverSentence(none)).toBeNull();
  });

  it("names the first month savings reached the balance when every balance is recorded", () => {
    const history = exampleMortgageHistory({
      details: [
        ...EXAMPLE_DETAILS,
        // March now recorded for the mortgage and the current account: 2,000 + 101,000 =
        // 103,000 against 99,400, every balance recorded.
        { accountId: "m1", year: 2026, month: 3, value: -99_400 },
        { accountId: "c1", year: 2026, month: 3, value: 2000 },
      ],
    });
    expect(crossoverSentence(history)).toBe(
      "Your savings first reached your mortgage balance in March 2026.",
    );
  });

  it("names a month reached on carried figures as such, then the first all-recorded month", () => {
    const history = exampleMortgageHistory({
      // April recorded for the savings account too: 2,400 + 101,000 = 103,400 against 98,600,
      // every balance recorded. March is still reached on carried figures.
      details: [...EXAMPLE_DETAILS, { accountId: "s1", year: 2026, month: 4, value: 101_000 }],
    });
    expect(crossoverSentence(history)).toBe(
      "Your savings first reached your mortgage balance in March 2026, a month where not every balance was recorded. With every balance recorded, they first reached it in April 2026.",
    );
  });
});
