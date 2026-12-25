import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { EMPTY_VIEW, HOUSEHOLD_VIEW } from "../../fixtures";
import { ClearViewPage } from "./ClearViewPage";
import type { ClearViewPageProps } from "./ClearViewPage";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const onSwitch = vi.fn();
const onPrint = vi.fn();
const show = (props: Partial<ClearViewPageProps> = {}) =>
  render(
    <MemoryRouter>
      <ClearViewPage
        checkIn={null}
        date="25 Dec 2026"
        onPrint={onPrint}
        onSwitch={onSwitch}
        contactAt="https://flump.example/contact"
        settingsAt="/app/settings"
        switchFailed={false}
        switching={false}
        updateAt={{ accounts: "/app/accounts", budget: "/app/budget" }}
        view={HOUSEHOLD_VIEW}
        {...props}
      />
    </MemoryRouter>,
  );
const lines = (name: string) =>
  within(screen.getByRole("list", { name }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);

describe("<ClearViewPage />", () => {
  it("lists what is owned and owed, and the totals differ by the net worth shown", () => {
    show();
    expect(lines("What you own")).toEqual([
      "Joint accountYour 50% share £600",
      "Cash savings £5,000",
      "Stocks and Shares ISA £4,000",
      "Home (your estimate) £175,000",
      // 600 + 5,000 + 4,000 + 175,000.
      "Total £184,600",
    ]);
    expect(lines("What you owe")).toEqual([
      "Mortgage £155,000",
      "Credit card £1,200",
      "Everyday account (below zero) £150",
      // 155,000 + 1,200 + 150.
      "Total £156,350",
    ]);
    expect(lines("Not counted in your net worth")).toEqual(["Workplace pension £21,000"]);
    // 184,600 - 156,350.
    expect(screen.getByText("Net worth").nextSibling?.textContent).toBe("£28,250");
  });

  it("lists the month's money in and out", () => {
    show();
    expect(lines("Money in each month")).toEqual(["Pay £2,277", "Total £2,277"]);
    // 800 + 300 + 280 + 250 + 150.
    expect(lines("Money out each month").at(-1)).toBe(
      "TotalMoney you save is counted here. £1,780",
    );
    // 2,277 - 1,780.
    expect(screen.getByText("Left over each month").nextSibling?.textContent).toBe("£497");
  });

  it("with nothing saved it asks for the first account and shows no figure", () => {
    show({ view: EMPTY_VIEW });
    expect(screen.getByRole("link", { name: "Add an account" })).toBeTruthy();
    expect(screen.queryByText("Net worth")).toBeNull();
    expect(screen.getByTestId("clear-view").textContent).not.toContain("£");
    expect(screen.queryByRole("heading", { name: "Other totals" })).toBeNull();
  });

  it("with only a debt saved, never says that no account is added", () => {
    show({ view: { ...EMPTY_VIEW, owe: HOUSEHOLD_VIEW.owe } });
    expect(screen.getByText("Nothing you own is saved.")).toBeTruthy();
    expect(screen.getAllByText("Not set")).toHaveLength(3);
  });

  it("prints the tax estimate's whole notice and the rates it uses", () => {
    const ratesNotice = {
      calendarYear: "2027/28",
      ratesYear: "2027/28",
      isFallback: false,
      kind: "provisional",
    } as const;
    const estimatedTax = { amount: 640, notes: [], notice: null, missing: [] };
    const others = { savings: null, pensions: null, estimatedTax };
    show({ view: { ...HOUSEHOLD_VIEW, others, ratesNotice } });
    const printed = document.querySelector("[data-print-root]")?.textContent;
    expect(printed).toContain("Unverified estimate. These tax figures have not yet been checked");
    expect(printed).toContain("2027/28 rates are provisional");
  });

  it("each list leads to where it is changed, unless that area is closed", () => {
    const { unmount } = show();
    expect(screen.getByRole("link", { name: "Update what you owe" }).getAttribute("href")).toBe(
      "/app/accounts",
    );
    expect(
      screen.getByRole("link", { name: "Update money in each month" }).getAttribute("href"),
    ).toBe("/app/budget");
    unmount();
    show({ updateAt: { accounts: null, budget: null } });
    expect(screen.queryByRole("link", { name: /^Update/ })).toBeNull();
  });

  it("switches to Full view, prints, and says when the switch failed", async () => {
    show({ switchFailed: true });
    await userEvent.click(screen.getByRole("button", { name: "Switch to Full view" }));
    expect(onSwitch).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole("button", { name: "Print or save as PDF" }));
    expect(onPrint).toHaveBeenCalledOnce();
    expect(screen.getByText(/We could not switch the view/)).toBeTruthy();
  });

  it("offers the check-in only while one is due", () => {
    show();
    expect(screen.queryByRole("link", { name: /check-in/ })).toBeNull();
    show({ checkIn: { to: "/check", label: "Start monthly check-in" } });
    expect(screen.getByRole("link", { name: "Start monthly check-in" })).toBeTruthy();
  });

  it("prints the figures without the page's own bar", () => {
    show();
    const printed = document.querySelector<HTMLElement>("[data-print-root]");
    expect(printed?.textContent).toContain("Your figures on 25 Dec 2026");
    expect(printed?.textContent).not.toContain("Switch to Full view");
  });
});
