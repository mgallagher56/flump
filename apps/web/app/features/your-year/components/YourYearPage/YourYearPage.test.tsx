import { YOUR_YEAR_PARTS } from "@flump/api-contract";
import { expectPageRules } from "@repo/ui/testing";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { HOLDINGS_ACCOUNTS } from "~/features/snapshot/fixtures";
import { COUNT_ALL, YEARS_DETAILS, YEARS_NOW } from "../../fixtures";
import { YourYearPage } from "./YourYearPage";
import type { YourYearPageProps } from "./YourYearPage";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const renderPage = (props: Partial<YourYearPageProps> = {}) =>
  render(
    <MemoryRouter>
      <YourYearPage
        accountDetails={YEARS_DETAILS}
        accounts={HOLDINGS_ACCOUNTS}
        basis={COUNT_ALL}
        checkedIn
        currentMonth={YEARS_NOW}
        onYearChange={vi.fn()}
        parts={{ shown: YOUR_YEAR_PARTS, onChange: vi.fn(), error: null }}
        year={2025}
        {...props}
      />
    </MemoryRouter>,
  );

const SAVINGS = [{ id: "s", name: "Rainy day", type: "Saving" }];
const saved = (year: number, month: number, value: number) => ({
  accountId: "s",
  year,
  month,
  value,
});

describe("YourYearPage", () => {
  it("shows the change over the year between its recorded months, and every part", async () => {
    renderPage();
    const hero = screen.getByTestId("hero-figure");
    expect(hero.textContent).toContain("Net worth change in 2025");
    // Each month adds 60 + 150 + 300 + 420 + 500 + 330 + 140 + 60 = £1,960, and December 2025 is
    // five recorded months after December 2024: £9,800.
    expect(hero.textContent).toContain("9,800");
    expect(hero.textContent).toContain("December 2024 to December 2025.");
    for (const name of [
      "Net worth by month",
      "Where your money is held over time",
      "Debts over time",
      "Your years side by side",
    ]) {
      expect(screen.getByRole("region", { name })).toBeDefined();
    }
    await userEvent.click(screen.getByRole("button", { name: "Show each account" }));
    expect(screen.getByRole("rowheader", { name: "Mortgage (owed)" })).toBeDefined();
    expectPageRules(document.body);
  });

  it("opens on the latest year, called so far, when none or an unknown one is asked for", () => {
    renderPage({ year: 1999 });
    expect(screen.getByLabelText<HTMLSelectElement>("Year").value).toBe("2026");
    expect(screen.getByTestId("hero-figure").textContent).toContain(
      "Net worth change in 2026 so far",
    );
  });

  it("asks for the year picked, years in order", async () => {
    const onYearChange = vi.fn();
    renderPage({ onYearChange });
    const picker = screen.getByLabelText("Year");
    expect(
      within(picker)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["2024", "2025", "2026 so far"]);
    await userEvent.selectOptions(picker, "2024");
    expect(onYearChange).toHaveBeenCalledWith(2024);
  });

  it("leaves a hidden part out and says nothing about it", () => {
    renderPage({ parts: { shown: ["own"], onChange: vi.fn(), error: null } });
    expect(
      screen.getByRole("region", { name: "Where your money is held over time" }),
    ).toBeDefined();
    expect(screen.queryByRole("region", { name: "Debts over time" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Net worth by month" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Your years side by side" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Show each account" })).toBeNull();
    expect(screen.queryByText(/hidden/i)).toBeNull();
  });

  it("offers every part to tick, and passes on the choice", async () => {
    const onChange = vi.fn();
    renderPage({ parts: { shown: ["own", "years"], onChange, error: "Not saved." } });
    await userEvent.click(screen.getByRole("button", { name: "Choose what shows here" }));
    const sheet = await screen.findByRole("dialog", { name: "Choose what shows here" });
    const ticks = within(sheet).getAllByRole("checkbox");
    expect(ticks).toHaveLength(YOUR_YEAR_PARTS.length);
    expect(ticks.map((t) => (t instanceof HTMLInputElement ? t.checked : null))).toEqual([
      false,
      true,
      false,
      false,
      true,
    ]);
    expect(within(sheet).getByText("Not saved.")).toBeDefined();
    await userEvent.click(within(sheet).getByRole("checkbox", { name: /^Each account/ }));
    expect(onChange).toHaveBeenCalledWith("accounts", true);
  });

  it("says on the page when a choice failed to save after the sheet was closed", () => {
    renderPage({ parts: { shown: ["own"], onChange: vi.fn(), error: "Not saved." } });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("Not saved.")).toBeDefined();
  });

  it("draws the years from three of them; two are given in words and in the table", () => {
    const two = [saved(2024, 6, 400), saved(2025, 6, 650)];
    const page = { accounts: SAVINGS, currentMonth: "2025-08", year: null } as const;
    const { unmount } = renderPage({ ...page, accountDetails: two });
    expect(screen.queryByTestId("your-year-bars")).toBeNull();
    expect(screen.getByText("The chart shows once you have three years recorded.")).toBeDefined();
    expect(screen.getByRole("button", { name: /^Show data.*net worth by year/ })).toBeDefined();
    unmount();
    renderPage({ ...page, accountDetails: [saved(2023, 6, 900), ...two] });
    expect(screen.getByTestId("your-year-bars")).toBeDefined();
  });

  it("lists the years in order with their figures, and cannot be sorted", async () => {
    renderPage({
      accounts: SAVINGS,
      accountDetails: [saved(2023, 6, 900), saved(2024, 6, 400), saved(2025, 6, 650)],
      currentMonth: "2025-08",
      year: null,
    });
    await userEvent.click(screen.getByRole("button", { name: /^Show data.*net worth by year/ }));
    const table = screen.getByRole("table", { name: "Net worth and change by year" });
    expect(
      within(table)
        .getAllByRole("row")
        .slice(1)
        .map((r) => [...r.children].map((c) => c.textContent)),
    ).toEqual([
      ["2023", "£900", "No earlier month", "June 2023"],
      ["2024", "£400", "−\u2060£500", "June 2024"],
      ["2025 so far", "£650", "+\u2060£250", "June 2025"],
    ]);
    expect(within(table).queryByRole("button")).toBeNull();
  });

  it("counts this month once its check-in is done or every account has a figure", () => {
    const page = {
      accounts: [...SAVINGS, { id: "c", name: "Cash", type: "Current" }],
      accountDetails: [saved(2024, 12, 400), saved(2025, 6, 650), saved(2025, 8, 700)],
      currentMonth: "2025-08",
      year: null,
    } as const;
    // A balance saved on its own in August: the year still runs to June, 650 - 400 = 250.
    const { unmount } = renderPage({ ...page, checkedIn: false });
    expect(screen.getByTestId("hero-figure").textContent).toContain("+£250");
    unmount();
    // The check-in is done: 700 - 400 = 300.
    const done = renderPage({ ...page, checkedIn: true });
    expect(screen.getByTestId("hero-figure").textContent).toContain("+£300");
    done.unmount();
    // Every open account has an August figure.
    renderPage({ ...page, accounts: SAVINGS, checkedIn: false });
    expect(screen.getByTestId("hero-figure").textContent).toContain("+£300");
  });

  it("with one month recorded, says what is needed instead of £0 or a chart", () => {
    renderPage({
      accounts: SAVINGS,
      accountDetails: [saved(2025, 6, 900)],
      currentMonth: "2025-06",
    });
    const hero = screen.getByTestId("hero-figure");
    expect(hero.textContent).toContain("One month recorded");
    expect(hero.textContent).not.toContain("£0");
    expect(screen.getByText(/once there are three recorded months/)).toBeDefined();
    expect(screen.queryByLabelText("Year")).toBeNull();
    expect(screen.queryByRole("region", { name: "Your years side by side" })).toBeNull();
  });

  it("with nothing recorded, points to net worth history", () => {
    renderPage({ accountDetails: [] });
    expect(screen.getByText("No monthly balances yet")).toBeDefined();
    expect(screen.queryByTestId("hero-figure")).toBeNull();
    expect(screen.queryByRole("button", { name: "Choose what shows here" })).toBeNull();
  });
});
