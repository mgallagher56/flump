import {
  comparedMonthsText,
  fewMonthsPrompt,
  notRecordedPrompt,
  sentences,
} from "@flump/copy/accounts";
import { DEFAULT_NET_WORTH_BASIS } from "@flump/finance-engine";
import { expectPageRules } from "@repo/ui/testing";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { chartSummary, SnapshotHistoryPage } from "./SnapshotHistoryPage";
import type { SnapshotHistoryPageProps } from "./SnapshotHistoryPage";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const CURRENT = "a0000000-0000-4000-8000-000000000001";
const MORTGAGE = "a0000000-0000-4000-8000-000000000003";
// No saved balances: these tests are about recorded months. The current month's saved-balance
// end point is covered in snapshotModel.test.ts and the consistency harness.
const accounts = [
  { id: CURRENT, name: "Current account", type: "Current" },
  { id: MORTGAGE, name: "Mortgage", type: "Mortgage" },
];
const row = (accountId: string, year: number, month: number, value: number) => ({
  accountId,
  year,
  month,
  value,
});

const page = (props: Partial<SnapshotHistoryPageProps> = {}) => (
  <MemoryRouter>
    <SnapshotHistoryPage
      accountDetails={[]}
      accounts={accounts}
      basis={DEFAULT_NET_WORTH_BASIS}
      currentMonth="2026-11"
      onSave={vi.fn(async () => true)}
      {...props}
    />
  </MemoryRouter>
);

const renderPage = (props: Partial<SnapshotHistoryPageProps> = {}) => render(page(props));

/** The first view (P13): the header, the hero and the chart figure, in page order. */
const firstView = (): HTMLElement => {
  const root = document.createElement("div");
  const header = screen.getByRole("heading", { level: 1 }).closest("header");
  for (const el of [
    header ?? screen.getByRole("heading", { level: 1 }),
    screen.getByTestId("hero-figure"),
    screen.getByRole("figure", { name: "Net worth over time" }),
  ]) {
    root.appendChild(el.cloneNode(true));
  }
  return root;
};

const TREND = [
  row(CURRENT, 2026, 7, 2000),
  row(CURRENT, 2026, 8, 2100),
  row(CURRENT, 2026, 10, 1900),
];

describe("comparedMonthsText", () => {
  const month = (key: string, name: string, year: number) => ({ key, name, year });
  const compare = (from: ReturnType<typeof month>, to: ReturnType<typeof month>) => ({
    month: to,
    previousMonth: from,
    netWorth: 0,
    previousNetWorth: 0,
    netWorthChange: 0,
    consecutive: false,
    working: {
      kind: "sum" as const,
      figureLabel: "net worth change",
      parts: [
        { labelKey: "to", label: to.name, sign: "+" as const, amount: 0 },
        { labelKey: "from", label: from.name, sign: "-" as const, amount: 0 },
      ],
      total: 0,
    },
  });

  it("names both months, with the year once when they share it", () => {
    expect(
      comparedMonthsText(
        compare(month("2026-09", "September", 2026), month("2026-10", "October", 2026)),
      ),
    ).toBe("September to October 2026");
  });

  it("gives each year across a year boundary", () => {
    expect(
      comparedMonthsText(
        compare(month("2025-12", "December", 2025), month("2026-01", "January", 2026)),
      ),
    ).toBe("December 2025 to January 2026");
  });

  it("words the prompt with the month alone", () => {
    expect(notRecordedPrompt("November")).toBe("November check-in not done yet");
  });
});

describe("chartSummary", () => {
  const point = (month: string, netWorth: number, allCarried = false) => ({
    month,
    netWorth,
    allCarried,
  });

  it("leads with the change since the first month, worded the same up or down", () => {
    expect(chartSummary([point("2026-05", 200_000), point("2026-10", 215_000)], "2026-11")).toBe(
      "Up £15,000 since May 2026.",
    );
    expect(chartSummary([point("2026-05", 215_000), point("2026-10", 200_000)], "2026-11")).toBe(
      "Down £15,000 since May 2026.",
    );
  });

  it("says the open dot is this month's saved balances only when this month is not recorded", () => {
    expect(
      chartSummary(
        [point("2026-09", 1000), point("2026-10", 1000), point("2026-11", 1500, true)],
        "2026-11",
      ),
    ).toBe(
      "Up £500 since September 2026. The open dot is this month's saved balances, not yet recorded.",
    );
    expect(
      chartSummary(
        [point("2026-08", 1000), point("2026-09", 1000, true), point("2026-10", 1000)],
        "2026-11",
      ),
    ).toBe("No change since August 2026. Filled dots mark recorded months.");
  });
});

describe("sentences", () => {
  it("adds a full stop between sentences and skips empty ones", () => {
    expect(sentences("Against October 2026", "Not counting your student loan.")).toBe(
      "Against October 2026. Not counting your student loan.",
    );
    expect(sentences("Against October 2026", "")).toBe("Against October 2026");
  });
});

/** Opens the page's one quiet drawer. */
const openOverTime = async () => {
  await userEvent.click(screen.getByRole("button", { name: "Show details" }));
  await settleOverTime();
};

/** The over-time sections load when their drawer first opens: let those imports land. */
const settleOverTime = async () => {
  await act(async () => {
    await import("../HoldingsOverTimeSection/HoldingsOverTimeSection");
    await import("../DebtsOverTimeSection/DebtsOverTimeSection");
  });
};

describe("SnapshotHistoryPage", () => {
  it("with no history, prompts for the first check-in", async () => {
    const { container } = renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Net worth history" })).toBeDefined();
    expect(screen.getByText("Your net worth, recorded once a month.")).toBeDefined();
    expect(screen.getByRole("heading", { name: "No monthly balances yet" })).toBeDefined();
    expect(screen.queryByTestId("hero-figure")).toBeNull();
    expectPageRules(container, { maxFigures: 0, projectionNotices: 0 });
    await userEvent.click(
      within(screen.getByTestId("snapshot-empty")).getByRole("button", {
        name: "Start monthly check-in",
      }),
    );
    expect(screen.getByRole("dialog", { name: "Monthly check-in" })).toBeDefined();
  });

  describe("while the check-in is closed to the person", () => {
    it("offers earlier months alone with no history", async () => {
      renderPage({ checkInOpen: false });
      expect(
        screen.getByText("Add balances for earlier months to start your history."),
      ).toBeDefined();
      expect(
        within(screen.getByTestId("snapshot-empty"))
          .getAllByRole("button")
          .map((b) => b.textContent),
      ).toEqual(["Add earlier months"]);
      await userEvent.click(screen.getByRole("button", { name: "Add earlier months" }));
      expect(screen.getByRole("dialog").textContent).not.toContain("Monthly check-in");
    });

    it("counts recorded months, not check-ins, before the chart", () => {
      renderPage({
        checkInOpen: false,
        accountDetails: [row(CURRENT, 2026, 9, 2000), row(CURRENT, 2026, 10, 2100)],
      });
      expect(
        screen.getByText(
          "You have two months of history. The chart appears after three recorded months.",
        ),
      ).toBeDefined();
      expect(screen.queryByText(/check-in/i)).toBeNull();
    });

    it("gives no next check-in date and no button with the chart shown", () => {
      renderPage({
        checkInOpen: false,
        accountDetails: TREND.concat(row(CURRENT, 2026, 11, 2000)),
        lastCheckInMonth: "2026-11",
      });
      expect(screen.queryByText(/check-in/i)).toBeNull();
    });

    it("does not open it from a link", () => {
      renderPage({ checkInOpen: false, initialSheet: "checkIn" });
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("with no accounts, points to adding one", () => {
    renderPage({ accounts: [] });
    expect(screen.getByRole("link", { name: "Add an account" }).getAttribute("href")).toBe(
      "/app/accounts",
    );
  });

  it("words the prompt by month count", () => {
    expect(fewMonthsPrompt(1)).toBe(
      "You have one month of history. The chart appears after your third check-in.",
    );
    expect(fewMonthsPrompt(2)).toBe(
      "You have two months of history. The chart appears after your third check-in.",
    );
  });

  it("with one month, shows net worth with no chart and no change, only the prompt and the check-in button", async () => {
    const { container } = renderPage({
      accountDetails: [row(CURRENT, 2026, 10, 2000), row(MORTGAGE, 2026, 10, -150_000)],
    });
    const hero = screen.getByTestId("hero-figure");
    // 2,000 - 150,000.
    expect(hero.textContent).toContain("Net worth-£148,000");
    expect(hero.textContent).toContain("The change shows once you have two months recorded.");
    expect(within(hero).queryByText(/^(Up|Down|No change)$/)).toBeNull();
    expect(screen.getByText("Net worth recorded for October 2026: -£148,000.")).toBeDefined();
    expect(screen.getByText(fewMonthsPrompt(1))).toBeDefined();
    expect(screen.queryByTestId("net-worth-history-chart")).toBeNull();
    // November's check-in is not done yet, so no next check-in date beside the prompt.
    expect(screen.queryByText(/Next check-in/)).toBeNull();
    // Breathing room moved to Budget; no projection, so no notice.
    expect(screen.queryByText(/Months of cover/)).toBeNull();
    expect(screen.queryByText(/Projection|Estimate/)).toBeNull();
    expectPageRules(container, { maxFigures: 4, maxNotSet: 0, projectionNotices: 0 });
    expectPageRules(firstView(), { maxFigures: 4 });
    await userEvent.click(screen.getByRole("button", { name: "Start monthly check-in" }));
    expect(screen.getByRole("dialog", { name: "Monthly check-in" })).toBeDefined();
  });

  it("shows the next check-in date on the saved check-in day", () => {
    renderPage({
      accountDetails: [row(CURRENT, 2026, 10, 2000), row(CURRENT, 2026, 11, 2100)],
      checkInDay: 31,
      lastCheckInMonth: "2026-11",
      today: "2026-11-18",
    });
    expect(screen.getByText("Next check-in: 31 December 2026")).toBeDefined();
  });

  it("offers to see this month's check-in, not to start one, once it is done", () => {
    renderPage({
      accountDetails: TREND.concat(row(CURRENT, 2026, 11, 2000)),
      lastCheckInMonth: "2026-11",
    });
    expect(screen.getByRole("button", { name: "See this month's check-in" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Start monthly check-in" })).toBeNull();
  });

  it("says Start monthly check-in while this month's check-in is not done", () => {
    renderPage({ accountDetails: TREND, lastCheckInMonth: "2026-10" });
    expect(screen.getByRole("button", { name: "Start monthly check-in" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "See this month's check-in" })).toBeNull();
  });

  it("returns focus to Add earlier months, not the check-in button, when the back-fill closes", async () => {
    renderPage({ accountDetails: TREND, initialSheet: "backfill" });
    await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(document.activeElement?.id).toBe("snapshot-open-backfill"));
  });

  it("shows the next check-in date once this month's check-in is done", () => {
    renderPage({
      accountDetails: [row(CURRENT, 2026, 10, 2000), row(CURRENT, 2026, 11, 2100)],
      lastCheckInMonth: "2026-11",
    });
    expect(screen.getByText("Next check-in: 1 December 2026")).toBeDefined();
    expect(screen.queryByText(/check-in not done yet/)).toBeNull();
    // This month is recorded: compared with the month before, named, and no prompt or link.
    const hero = screen.getByTestId("hero-figure");
    expect(hero.textContent).toContain("£2,100Up£100");
    expect(hero.textContent).toContain("Change from October to November.");
    expect(screen.queryByTestId("snapshot-hero-check-in")).toBeNull();
  });

  it("with this month recorded after a gap, still names the months compared", () => {
    renderPage({
      accountDetails: [
        row(CURRENT, 2026, 7, 2000),
        row(CURRENT, 2026, 8, 2400),
        row(CURRENT, 2026, 11, 2100),
      ],
      lastCheckInMonth: "2026-11",
    });
    const hero = screen.getByTestId("hero-figure");
    // August to November: the carried September and October are skipped, never a change of zero.
    expect(hero.textContent).toContain("£2,100Down£300");
    expect(hero.textContent).toContain("Change from August to November.");
    expect(screen.queryByTestId("snapshot-hero-check-in")).toBeNull();
  });

  it("a balance saved this month outside a check-in does not count as recorded (CH-3)", () => {
    renderPage({
      // November has a row (an edited account, or one added this month), but the last completed
      // check-in is October.
      accountDetails: [
        row(CURRENT, 2026, 9, 1800),
        row(CURRENT, 2026, 10, 2000),
        row(CURRENT, 2026, 11, 2100),
      ],
      lastCheckInMonth: "2026-10",
    });
    // Net worth is today's 2,100. The change is September to October, 2,000 - 1,800: November's
    // is not one side of it.
    expect(screen.getByTestId("hero-figure").textContent).toContain("£2,100Up£200");
    expect(screen.getByTestId("hero-figure").textContent).toContain(
      "Change from September to October.",
    );
    expect(screen.getByRole("link", { name: "November check-in not done yet" })).toBeDefined();
    expect(screen.queryByText(/Next check-in/)).toBeNull();
  });

  it("counts this month once every open account has a figure, and still asks for the check-in", () => {
    renderPage({
      accountDetails: [
        row(CURRENT, 2026, 9, 1800),
        row(CURRENT, 2026, 10, 2000),
        row(MORTGAGE, 2026, 10, -150_000),
        row(CURRENT, 2026, 11, 2100),
        row(MORTGAGE, 2026, 11, -149_500),
      ],
      lastCheckInMonth: "2026-10",
    });
    const hero = screen.getByTestId("hero-figure");
    // (2,100 - 149,500) - (2,000 - 150,000) = 600.
    expect(hero.textContent).toContain("Up£600");
    expect(hero.textContent).toContain("Change from October to November.");
    expect(
      screen.getByRole("link", { name: "November balances saved. Check-in not done" }),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: "Start monthly check-in" })).toBeDefined();
    expect(screen.queryByText(/Next check-in|The open dot/)).toBeNull();
  });

  it("with one month recorded and this month not recorded, shows net worth, no change and no prompt", () => {
    renderPage({ accountDetails: [row(CURRENT, 2026, 11, 2000)] });
    const hero = screen.getByTestId("hero-figure");
    expect(hero.textContent).toContain("Net worth£2,000");
    expect(hero.textContent).not.toMatch(/Up|Down| to /);
    expect(screen.queryByTestId("snapshot-hero-check-in")).toBeNull();
  });

  it("the not recorded prompt opens the monthly check-in", async () => {
    renderPage({ accountDetails: [row(CURRENT, 2026, 9, 2000), row(CURRENT, 2026, 10, 2100)] });
    const link = screen.getByRole("link", { name: "November check-in not done yet" });
    // A real link to the check-in before hydration, the same as the dashboard's check-in row.
    expect(link.getAttribute("href")).toBe("/app/accounts/history?checkIn=1");
    expect(within(screen.getByTestId("hero-figure")).getByRole("link")).toBe(link);
    await userEvent.click(link);
    expect(screen.getByRole("dialog", { name: "Monthly check-in" })).toBeDefined();
  });

  it("with two months, shows net worth with its change beside it and the account table, still no chart", async () => {
    const { container } = renderPage({
      accountDetails: [
        row(CURRENT, 2026, 9, 2000),
        row(MORTGAGE, 2026, 9, -150_000),
        row(CURRENT, 2026, 10, 2300),
        row(MORTGAGE, 2026, 10, -149_500),
      ],
    });
    const hero = screen.getByTestId("hero-figure");
    expect(hero.getAttribute("data-tone")).toBe("hero");
    // 2,300 - 149,500 = -147,200; the month before was 2,000 - 150,000 = -148,000.
    expect(hero.textContent).toContain("-£147,200");
    expect(hero.textContent).toContain("Up£800");
    // The change is October against September; November has no check-in yet.
    expect(hero.textContent).toMatch(/^Net worth(?! change)/);
    expect(hero.textContent).not.toContain("since last month");
    expect(hero.textContent).toContain(
      "Change from September to October. November check-in not done yet.",
    );
    expect(
      screen.getByRole("button", { name: "How net worth change is worked out" }),
    ).toBeDefined();
    expect(screen.getByText(fewMonthsPrompt(2))).toBeDefined();
    expect(screen.queryByTestId("net-worth-history-chart")).toBeNull();
    expect(screen.queryByText(/Next check-in/)).toBeNull();
    expectPageRules(container, { maxFigures: 6, projectionNotices: 0 });
    // One quiet drawer, no tabs, holding each account's effect on net worth.
    await userEvent.click(screen.getByRole("button", { name: "Show details" }));
    expect(screen.queryByRole("tab")).toBeNull();
    const mortgage = screen.getByRole("rowheader", { name: "Mortgage (owed)" }).closest("tr");
    // The mortgage fell by £500, which raised net worth by £500.
    expect(mortgage?.textContent).toContain("+£500");
    expectPageRules(firstView(), { maxFigures: 4 });
  });

  it("with three or more months, shows net worth and its change, the chart with its summary and the tables", async () => {
    const { container } = renderPage({ accountDetails: TREND });
    expect(screen.getByTestId("hero-figure").textContent).toContain("£1,900Down£200");
    // October against August: the carried September is skipped.
    expect(screen.getByTestId("hero-figure").textContent).toContain(
      "Change from August to October. November check-in not done yet.",
    );
    expect(screen.getByTestId("net-worth-history-chart")).toBeDefined();
    // The takeaway, then what the dots mean in words (no legend): September has no check-in, and
    // November is this month's saved balances.
    expect(
      screen.getByText(
        "Down £100 since July 2026. Filled dots mark recorded months. The open dot is this month's saved balances, not yet recorded.",
      ),
    ).toBeDefined();
    expect(screen.queryByText(/The chart appears after/)).toBeNull();
    expect(screen.queryByTestId("net-worth-history-legend")).toBeNull();
    // The header holds the one primary button; back-fill is a quiet link under the chart.
    const header = screen.getByRole("heading", { level: 1 }).closest("header") as HTMLElement;
    expect(within(header).getAllByRole("button")).toHaveLength(1);
    expect(within(header).getByRole("button", { name: "Start monthly check-in" })).toBeDefined();
    expect(screen.getAllByRole("button", { name: "Start monthly check-in" })).toHaveLength(1);
    const backfill = screen.getByTestId("snapshot-open-backfill");
    const showData = within(screen.getByRole("region", { name: "Net worth over time" })).getByRole(
      "button",
      { name: "Show data: net worth by month" },
    );
    // One row for the two links, under "Show data".
    expect(backfill.parentElement).toBe(screen.getByTestId("snapshot-download-csv").parentElement);
    expect(
      showData.compareDocumentPosition(backfill) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // The whole page view, drawer closed (P1.3 target for history: 6).
    expectPageRules(container, { maxFigures: 7, projectionNotices: 0 });
    expectPageRules(firstView(), { maxFigures: 4 });

    // The change by account sits behind one quiet drawer; no "By month" tab (the chart's "Show
    // data" table already lists every month).
    const toggle = screen.getByRole("button", { name: "Show details" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.getByTestId("snapshot-change-accounts")).toBeDefined();
    expect(screen.queryByRole("table", { name: "Net worth change by month" })).toBeNull();
  });

  describe("where your money is held and debts over time", () => {
    const owedRows = [
      row(MORTGAGE, 2026, 7, -9000),
      row(MORTGAGE, 2026, 8, -8800),
      row(MORTGAGE, 2026, 10, -8500),
    ];

    it("shows where money is held at once, and debts behind the drawer, inside the figure budget", async () => {
      const { container } = renderPage({ accountDetails: [...TREND, ...owedRows] });
      const toggle = screen.getByRole("button", { name: "Show details" });
      expect(toggle.getAttribute("aria-expanded")).toBe("false");
      expect(
        await screen.findByRole("region", { name: "Where your money is held over time" }),
      ).toBeDefined();
      expect(screen.queryByRole("region", { name: "Debts over time" })).toBeNull();
      // The whole page view, drawers closed (P1.3 target for history: 6).
      expectPageRules(container, { maxFigures: 7, projectionNotices: 0 });
      await userEvent.click(toggle);
      await settleOverTime();
      expect(toggle.getAttribute("aria-expanded")).toBe("true");
      expect(await screen.findByRole("region", { name: "Debts over time" })).toBeDefined();
    });

    it("shows both sections below the chart from three recorded months, over the same series", async () => {
      renderPage({ accountDetails: [...TREND, ...owedRows] });
      await openOverTime();
      const holdings = await screen.findByRole("region", {
        name: "Where your money is held over time",
      });
      const debts = await screen.findByRole("region", { name: "Debts over time" });
      const chart = screen.getByRole("region", { name: "Net worth over time" });
      // In page order: the chart, then what you own, then what you owe.
      expect(
        chart.compareDocumentPosition(holdings) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        holdings.compareDocumentPosition(debts) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      // November is carried from October (no saved balances here): cash 1,900, all of it.
      expect(
        within(holdings).getAllByText(/^The largest share is in cash \(100%\)\./).length,
      ).toBeGreaterThan(0);
      expect(document.getElementById("holdings-total")?.textContent).toBe("£1,900");
      // July 9,000 owed; November carries October's 8,500.
      expect(
        within(debts).getAllByText(/^What you owe went down by £500 since July 2026\./).length,
      ).toBeGreaterThan(0);
      expect(document.getElementById("debts-total")?.textContent).toBe("£8,500");
    });

    it("shows neither section with two recorded months", async () => {
      renderPage({ accountDetails: [...TREND.slice(0, 2), ...owedRows.slice(0, 2)] });
      await openOverTime();
      expect(screen.getByRole("region", { name: "Changes by account" })).toBeDefined();
      expect(
        screen.queryByRole("region", { name: "Where your money is held over time" }),
      ).toBeNull();
      expect(screen.queryByRole("region", { name: "Debts over time" })).toBeNull();
    });

    it("leaves out the debts section when nothing is owed in any month", async () => {
      renderPage({ accountDetails: TREND });
      await openOverTime();
      expect(
        await screen.findByRole("region", { name: "Where your money is held over time" }),
      ).toBeDefined();
      expect(screen.queryByRole("region", { name: "Debts over time" })).toBeNull();
    });

    it("leaves out the holdings section when nothing is owned in any month", async () => {
      renderPage({ accountDetails: owedRows });
      await openOverTime();
      expect(
        screen.queryByRole("region", { name: "Where your money is held over time" }),
      ).toBeNull();
      expect(await screen.findByRole("region", { name: "Debts over time" })).toBeDefined();
    });
  });

  it("keeps recorded against the estimate behind a closed drawer from three recorded months", async () => {
    // Two recorded months: not in the drawer.
    const { unmount } = renderPage({ accountDetails: TREND.slice(0, 2) });
    await openOverTime();
    expect(screen.queryByTestId("snapshot-forecast")).toBeNull();
    unmount();

    const { container } = renderPage({ accountDetails: TREND });
    const toggle = screen.getByRole("button", { name: "Show details" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByTestId("snapshot-forecast")).toBeNull();
    expectPageRules(container, { maxFigures: 7, projectionNotices: 0 });
    await userEvent.click(toggle);
    // The current account has no saved rate, so the estimate stays at July's £2,000. October was
    // recorded at £1,900: £100 different.
    // The comparison loads when the drawer first opens.
    expect(await screen.findByTestId("snapshot-forecast")).toBeDefined();
    expect(document.getElementById("snapshot-forecast-difference")?.textContent).toBe("£100");
    expect(screen.getByLabelText("Start month")).toHaveProperty("value", "2026-07");
  });

  it("opens the check-in on arrival from the dashboard link", () => {
    renderPage({ initialSheet: "checkIn" });
    expect(screen.getByRole("dialog", { name: "Monthly check-in" })).toBeDefined();
  });

  it("opened from the URL, Escape returns focus to Start monthly check-in, not the page body", async () => {
    renderPage({ accountDetails: TREND, initialSheet: "checkIn" });
    expect(screen.getByRole("dialog", { name: "Monthly check-in" })).toBeDefined();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Start monthly check-in" }),
      ),
    );
  });

  it("opens back-fill from Add earlier months", async () => {
    renderPage({ accountDetails: [row(CURRENT, 2026, 10, 2000)] });
    await userEvent.click(screen.getByRole("button", { name: "Add earlier months" }));
    expect(screen.getByRole("dialog", { name: "Add an earlier month" })).toBeDefined();
  });

  it("downloads the history as a spreadsheet, made on the device from the charted months", async () => {
    let blob: Blob | undefined;
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn((b: Blob) => {
      blob = b;
      return "blob:history";
    });
    URL.revokeObjectURL = vi.fn();
    const names: Array<string | null> = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.getAttribute("download"));
    });
    try {
      renderPage({
        accountDetails: [
          row(CURRENT, 2026, 10, 2000),
          row(MORTGAGE, 2026, 10, -150_000),
          row(CURRENT, 2026, 11, 2100),
        ],
        today: "2026-11-20",
      });
      await userEvent.click(screen.getByRole("button", { name: "Download spreadsheet" }));
      expect(names).toEqual(["flump-net-worth-history-2026-11-20.csv"]);
      if (!blob) {
        throw new Error("no file was offered");
      }
      const text = new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()).slice(3));
      // November has no mortgage row and no balance is saved, so its cell is blank and net worth
      // carries -150,000:
      // October 2,000 - 150,000 = -148,000; November 2,100 - 150,000 = -147,900.
      expect(text.split("\r\n").slice(0, 4)).toEqual([
        "Account,Group,October 2026,November 2026",
        "Current account,Cash,2000.00,2100.00",
        "Mortgage,Mortgages,-150000.00,",
        "Net worth,,-148000.00,-147900.00",
      ]);
    } finally {
      click.mockRestore();
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });

  it("offers no download before any month is recorded", () => {
    renderPage();
    expect(screen.queryByRole("button", { name: "Download spreadsheet" })).toBeNull();
  });

  describe("net worth choices", () => {
    const twoMonths = [row(CURRENT, 2026, 9, 2000), row(CURRENT, 2026, 10, 2100)];

    it("under the default choices with no student loan, the hero subline adds nothing", () => {
      renderPage({ accountDetails: twoMonths });
      expect(screen.queryByText(/Not counting/)).toBeNull();
    });

    it("with property switched off, the hero subline says what it leaves out, with no line below", () => {
      renderPage({
        accountDetails: twoMonths,
        basis: { countProperty: false, countStudentLoan: false, countPension: true },
      });
      expect(screen.getByTestId("hero-figure").textContent).toContain(
        "Change from September to October. November check-in not done yet. Not counting your mortgage.",
      );
      expect(screen.queryByTestId("snapshot-net-worth-basis")).toBeNull();
      expect(screen.queryByRole("link", { name: "Change what counts" })).toBeNull();
    });

    it("a renter's student loan folds into the subline with one month recorded too", () => {
      renderPage({
        accounts: [
          ...accounts.slice(0, 1),
          { id: MORTGAGE, name: "Student loan", type: "Student Loan" },
        ],
        accountDetails: [row(CURRENT, 2026, 10, 2000)],
      });
      expect(screen.getByTestId("hero-figure").textContent).toContain(
        "Not counting your student loan.",
      );
    });
  });

  describe("Me / Household switch", () => {
    it("does not show the Me / Household switch when householdView is null", () => {
      renderPage({ householdView: null });
      expect(screen.queryByRole("tablist", { name: "Whose figures to show" })).toBeNull();
      expect(screen.queryByRole("tab", { name: "Household" })).toBeNull();
    });

    it("goes back to Me, check-in button included, when a reload has no household", async () => {
      const props = { accountDetails: TREND };
      const { rerender } = renderPage({ ...props, householdView: { withName: "Sam", view: null } });
      await userEvent.click(screen.getByRole("tab", { name: "Household" }));
      expect(screen.queryByRole("button", { name: "Start monthly check-in" })).toBeNull();
      rerender(page({ ...props, householdView: null }));
      expect(screen.queryByRole("tab", { name: "Household" })).toBeNull();
      expect(screen.getByRole("button", { name: "Start monthly check-in" })).toBeDefined();
    });

    it("shows the Me / Household switch when householdView is given", () => {
      renderPage({ householdView: { withName: "Sam", view: null } });
      const tablist = screen.getByRole("tablist", { name: "Whose figures to show" });
      expect(within(tablist).getByRole("tab", { name: "Me" }).getAttribute("aria-selected")).toBe(
        "true",
      );
      expect(
        within(tablist).getByRole("tab", { name: "Household" }).getAttribute("aria-selected"),
      ).toBe("false");
    });
  });
});

const yourYearLink = () => screen.queryByRole("link", { name: "See your history year by year" });

describe("the link to Your year", () => {
  it("shows only when it is offered and a month is recorded", () => {
    const { unmount } = renderPage({ accountDetails: TREND, yourYear: true });
    expect(yourYearLink()?.getAttribute("href")).toBe("/app/accounts/your-year");
    unmount();
    const closed = renderPage({ accountDetails: TREND });
    expect(yourYearLink()).toBeNull();
    closed.unmount();
    renderPage({ accountDetails: [], yourYear: true });
    expect(yourYearLink()).toBeNull();
  });
});
