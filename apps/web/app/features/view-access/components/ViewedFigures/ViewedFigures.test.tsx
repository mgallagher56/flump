import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { ALL_FIGURES, EMPTY_FIGURES, NO_FIGURES, TAX_ONLY_FIGURES } from "../../fixtures";
import { ViewedFigures } from "./ViewedFigures";

const show = (figures = ALL_FIGURES, name: string | null = "Alex") =>
  render(
    <ViewedFigures
      currency="GBP"
      endsOn="2027-03-25"
      figures={figures}
      figuresOn="2026-12-25"
      name={name}
    />,
  );

describe("<ViewedFigures />", () => {
  it("draws each part under its own heading, with the list named by it", () => {
    show();
    for (const name of [
      "Pay",
      "Pension payments",
      "What Alex owns",
      "What Alex owes",
      "Money in each month",
      "Money out each month",
    ]) {
      expect(screen.getByRole("heading", { level: 2, name })).toBeTruthy();
      expect(screen.getByRole("region", { name })).toBeTruthy();
    }
    const owes = screen.getByRole("list", { name: "What Alex owes" });
    expect(
      within(owes)
        .getAllByRole("listitem")
        .map(({ textContent }) => textContent),
    ).toEqual(["Mortgage £155,000", "Credit card £900", "Total £155,900"]);
  });

  it("puts a tax year's records under their source with the total, to the penny", () => {
    show(TAX_ONLY_FIGURES);
    expect(screen.getByRole("heading", { level: 2, name: "Tax year 2026/27" })).toBeTruthy();
    const income = screen.getByRole("list", { name: "Self-employed income" });
    // 1,850 + 940.50
    expect(within(income).getAllByRole("listitem").at(-1)?.textContent).toBe("Total £2,790.50");
    const costs = screen.getByRole("list", { name: "Self-employed costs" });
    // 189.99 + 46.20
    expect(within(costs).getAllByRole("listitem").at(-1)?.textContent).toBe("Total £236.19");
  });

  it("names the same section of two tax years apart", () => {
    show();
    for (const year of ["2026/27", "2025/26"]) {
      const name = `Tax year ${year} Self-employed income`;
      expect(screen.getByRole("region", { name })).toBeTruthy();
    }
  });

  it("says nothing about parts that were not ticked, only whom to ask", () => {
    const { container } = show(TAX_ONLY_FIGURES);
    expect(container.textContent).toContain("Ask Alex if you need more.");
    expect(container.textContent).not.toMatch(/\bpay\b|net worth|budget|not shared|not ticked/i);
  });

  it("says there is nothing to look at yet, and whom to ask, when no part has anything", () => {
    const { container } = show(NO_FIGURES);
    expect(screen.getByText("There is nothing here to look at yet.")).toBeTruthy();
    expect(screen.getByText("Ask Alex if you need more.")).toBeTruthy();
    expect(container.textContent).not.toContain("These figures are");
  });

  it("does not say so beside figures, nor beside a part with nothing saved", () => {
    show(TAX_ONLY_FIGURES);
    show(EMPTY_FIGURES);
    expect(screen.queryByText("There is nothing here to look at yet.")).toBeNull();
  });

  it("never shows £0 for what is not saved", () => {
    const { container } = show(EMPTY_FIGURES, null);
    expect(container.textContent).toContain("Not set");
    expect(container.textContent).toContain("Nothing is saved here.");
    expect(container.textContent).not.toContain("£0");
  });

  it("sets every amount in tabular figures", () => {
    show(TAX_ONLY_FIGURES);
    expect(screen.getByText("£2,790.50").className).toContain("tabular");
  });
});
