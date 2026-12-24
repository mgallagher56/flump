import { differenceSentence, FORECAST_COPY, forecastSummary } from "@flump/copy/historyForecast";
import { DEFAULT_NET_WORTH_BASIS } from "@flump/finance-engine";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";
import { ForecastComparison } from "./ForecastComparison";
import type { ForecastComparisonProps } from "./ForecastComparison";

const SAV = "a0000000-0000-4000-8000-0000000000aa";
const CUR = "a0000000-0000-4000-8000-0000000000bb";
const accounts = [
  { id: SAV, name: "Savings", type: "Saving", monthlyContribution: 100 },
  { id: CUR, name: "Current account", type: "Current" },
];
const row = (accountId: string, ym: string, value: number) => ({
  accountId,
  year: Number(ym.slice(0, 4)),
  month: Number(ym.slice(5, 7)),
  value,
});
// January, March and April 2026 are recorded; February has no check-in.
const details = [
  row(SAV, "2026-01", 1000),
  row(CUR, "2026-01", 500),
  row(SAV, "2026-03", 1300),
  row(CUR, "2026-03", 500),
  row(SAV, "2026-04", 1350),
  row(CUR, "2026-04", 500),
];

const renderSection = (props: Partial<ForecastComparisonProps> = {}) =>
  render(
    <ForecastComparison
      accountDetails={details}
      accounts={accounts}
      basis={DEFAULT_NET_WORTH_BASIS}
      checkedIn
      currentMonth="2026-05"
      leftOut={[]}
      {...props}
    />,
  );

describe("ForecastComparison", () => {
  it("sets the latest recorded month against the estimate from the default start month", () => {
    renderSection();
    // From January: savings 1,000 + 3 x £100 = 1,300, current account flat at 500: 1,800.
    // April recorded 1,350 + 500 = 1,850, so the difference is £50.
    expect(screen.getByLabelText(FORECAST_COPY.startLabel)).toHaveProperty("value", "2026-01");
    expect(document.getElementById("snapshot-forecast-difference")?.textContent).toBe("£50");
    expect(
      screen.getByText(
        "Your recorded net worth was £50 above the estimate in April 2026. 1 account stays flat because the estimate has no saved rate or payment it can use for it.",
      ),
    ).toBeDefined();
    expect(
      screen.getByText(
        "In April 2026 your recorded net worth was £1,850 and the estimate was £1,800.",
      ),
    ).toBeDefined();
    expect(
      screen.getByText(/uses today's saved rates and payments for past months too/),
    ).toBeDefined();
    expect(document.querySelector('[data-notice="projection"]')).not.toBeNull();
  });

  it("offers only recorded months with a later recorded month, and says which side it is", async () => {
    renderSection();
    const picker = screen.getByLabelText(FORECAST_COPY.startLabel);
    expect(
      within(picker)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["January 2026", "March 2026"]);
    await userEvent.selectOptions(picker, "2026-03");
    // From March: 1,300 + £100 = 1,400 plus 500 is 1,900 against 1,850 recorded: £50 below.
    expect(document.getElementById("snapshot-forecast-difference")?.textContent).toBe("£50");
    expect(
      screen.getByText(
        "In April 2026 your recorded net worth was £1,850 and the estimate was £1,900.",
      ),
    ).toBeDefined();
    expect(screen.getByText(/^Your recorded net worth was £50 below the estimate/)).toBeDefined();
    expect(screen.getByText("Below the estimate")).toBeDefined();
  });

  it("counts this month without a check-in once every open account has a figure", () => {
    renderSection({ checkedIn: false, currentMonth: "2026-04" });
    // As checked in: 1,850 recorded against 1,000 + 3 x £100 + 500 = 1,800, £50 above.
    expect(document.getElementById("snapshot-forecast-difference")?.textContent).toBe("£50");
  });

  it("leaves this month out while an account has no figure and the check-in is not done", () => {
    renderSection({
      checkedIn: false,
      currentMonth: "2026-04",
      accountDetails: details.filter((d) => !(d.accountId === CUR && Number(d.month) === 4)),
    });
    // April has one balance but no check-in, so March is the last recorded: 1,300 + 500 = 1,800
    // against 1,000 + 2 x £100 + 500 = 1,700, £100 above.
    expect(document.getElementById("snapshot-forecast-difference")?.textContent).toBe("£100");
    expect(
      screen.getByText(/^Your recorded net worth was £100 above the estimate in March/),
    ).toBeDefined();
  });

  it("explains the figure from the same engine call", async () => {
    renderSection();
    const trigger = screen.getByRole("button", {
      name: "How difference from the estimate is worked out",
    });
    expect(trigger.getAttribute("data-working-id")).toBe("snapshot-forecast-difference-working");
    await userEvent.click(trigger);
    const body = within(document.body).getByTestId("snapshot-forecast-difference-working");
    // 1,850 recorded less 1,800 estimated is 50.
    expect(body.textContent).toContain("Recorded in April 2026 £1,850");
    expect(body.textContent).toContain("Estimate for April 2026 £1,800");
    expect(body.textContent).toContain("Difference from the estimate £50");
  });

  it("lists every month in the data table, a month with no check-in as not recorded", async () => {
    renderSection();
    await userEvent.click(screen.getByRole("button", { name: "Show data" }));
    const table = screen.getByRole("table", { name: FORECAST_COPY.tableCaption });
    const rows = within(table)
      .getAllByRole("row")
      .slice(1)
      .map((r) => Array.from(r.children).map((c) => c.textContent));
    // Estimate 1,500, 1,600, 1,700, 1,800 against 1,500, none, 1,800, 1,850.
    expect(rows).toEqual([
      ["January 2026", "£1,500", "£1,500", "£0"],
      ["February 2026", "Not recorded", "£1,600", "Not recorded"],
      ["March 2026", "£1,800", "£1,700", "£100"],
      ["April 2026", "£1,850", "£1,800", "£50"],
    ]);
  });

  it("shows nothing with fewer than two recorded months", () => {
    const { container } = renderSection({ accountDetails: details.slice(0, 2) });
    expect(container.innerHTML).toBe("");
  });
});

describe("forecast wording", () => {
  it("says which side is higher, and a match plainly", () => {
    expect(differenceSentence("£120", 120, "March 2026")).toBe(
      "Your recorded net worth was £120 above the estimate in March 2026.",
    );
    expect(differenceSentence("£0", 0, "March 2026")).toBe(
      "Your recorded net worth was the same as the estimate in March 2026.",
    );
  });

  it("puts both figures in the summary", () => {
    expect(forecastSummary("May 2026", "£10", "£12")).toBe(
      "In May 2026 your recorded net worth was £10 and the estimate was £12.",
    );
  });
});
