import { expectPageRules } from "@repo/ui/testing";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vite-plus/test";
import { TryItSection } from "./TryItSection";

const renderSection = (area: "pay" | "debt-and-borrowing") =>
  render(
    <MemoryRouter>
      <TryItSection area={area} />
    </MemoryRouter>,
  );

/** The toggle is a native radio group (SegmentedControl). */
const choose = (name: string) => {
  const option = screen.getByRole("radio", { name });
  fireEvent.click(option);
  return option;
};

const DEBT_TITLE = "Two ways to pay off debts";
const MORTGAGE_TITLE = "Stocks and Shares ISA or overpay mortgage";

describe("TryItSection (D9)", () => {
  it("on Pay: the two-slider pay rise tool, no link and no In the app line", () => {
    renderSection("pay");
    const section = screen.getByRole("region", { name: "Try it with your own numbers" });
    expect(
      within(section).getByRole("heading", { level: 3, name: "What you keep from a pay rise" }),
    ).toBeDefined();
    expect(within(section).getAllByRole("slider")).toHaveLength(2);
    expect(within(section).queryByRole("link")).toBeNull();
    expect(within(section).queryByText(/^In the app,/)).toBeNull();
    expect(within(section).queryByRole("radiogroup")).toBeNull();
    expect(within(section).queryByRole("radio")).toBeNull();
  });

  it("on Debt and borrowing: one toggle, debt payoff first and shown, the mortgage one hidden", () => {
    renderSection("debt-and-borrowing");
    const group = screen.getByRole("group", { name: "Choose a calculator" });
    const options = within(group).getAllByRole("radio");
    expect(options.map((option) => option.getAttribute("value"))).toEqual([
      "debt-payoff",
      "mortgage-isa",
    ]);
    expect(within(group).getByRole("radio", { name: "Debt payoff" })).toHaveProperty(
      "checked",
      true,
    );
    // One calculator at a time: only the debt one is visible.
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      DEBT_TITLE,
    ]);
    expect(screen.queryByRole("region", { name: MORTGAGE_TITLE })).toBeNull();
    expect(screen.getByTestId("debt-snowball-tool")).toBeDefined();
  });

  it("switches to the mortgage calculator and back, keeping one shown at a time", () => {
    renderSection("debt-and-borrowing");
    choose("ISA or overpay mortgage");
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      MORTGAGE_TITLE,
    ]);
    const mortgage = screen.getByRole("region", { name: MORTGAGE_TITLE });
    expect(within(mortgage).getByText("If you have a mortgage")).toBeDefined();
    expect(screen.queryByRole("region", { name: DEBT_TITLE })).toBeNull();
    choose("Debt payoff");
    expect(screen.getByRole("region", { name: DEBT_TITLE })).toBeDefined();
    expect(screen.queryByRole("region", { name: MORTGAGE_TITLE })).toBeNull();
  });

  it("opens the mortgage calculator for a link to it, with both anchors in the page", () => {
    window.location.hash = "#try-mortgage-isa";
    const { container } = renderSection("debt-and-borrowing");
    window.location.hash = "";
    expect(screen.getByRole("region", { name: MORTGAGE_TITLE })).toBeDefined();
    expect(screen.queryByRole("region", { name: DEBT_TITLE })).toBeNull();
    expect(container.querySelector("#try-debt-payoff")).not.toBeNull();
    expect(container.querySelector("#try-mortgage-isa")).not.toBeNull();
  });

  it("names the two debt ways in two bullets of one sentence each, the same weight", () => {
    renderSection("debt-and-borrowing");
    const debts = screen.getByRole("region", { name: DEBT_TITLE });
    const items = within(within(debts).getByRole("list")).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Highest rate first puts any extra on the debt with the highest interest rate.",
      "Smallest balance first puts any extra on the debt with the smallest balance.",
    ]);
    expect(items[0]?.className).toBe(items[1]?.className);
    expect(within(debts).queryByText(/^Highest rate first or smallest balance first:/)).toBeNull();
  });

  it("has no In the app lines, no sign-up button and no judging words", () => {
    renderSection("debt-and-borrowing");
    expect(screen.queryByText(/^In the app,/)).toBeNull();
    choose("ISA or overpay mortgage");
    expect(screen.queryByText(/^In the app,/)).toBeNull();
    // Short forms: no calculator title of their own, no sign-up button.
    expect(screen.queryByText("Debt payoff methods compared")).toBeNull();
    expect(screen.queryByRole("button", { name: /sign up/i })).toBeNull();
    expect(screen.queryByText(/better|best|should/i)).toBeNull();
  });

  it("opens the debt short form's details on request", () => {
    renderSection("debt-and-borrowing");
    const debts = screen.getByRole("region", { name: DEBT_TITLE });
    const toggle = within(debts).getByRole("button", { name: "Change the debt details" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(within(debts).getByRole("button", { name: /add a debt/i })).toBeDefined();
  });

  it("keeps one notice in each calculator and no primary button", () => {
    renderSection("debt-and-borrowing");
    const debts = screen.getByRole("region", { name: DEBT_TITLE });
    expectPageRules(debts, { projectionNotices: 1 });
    expect(debts.querySelector('[data-variant="primary"]')).toBeNull();
    choose("ISA or overpay mortgage");
    const mortgage = screen.getByRole("region", { name: MORTGAGE_TITLE });
    expectPageRules(mortgage, { projectionNotices: 1 });
    expect(mortgage.querySelector('[data-variant="primary"]')).toBeNull();
  });
});
