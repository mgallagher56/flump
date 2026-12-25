import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import type { HomeExtraCardView } from "../../homeExtraCards";
import { EXTRA_CARD_VIEWS, extraCardView } from "../../homeExtraCardsTestData";
import { ExtraCard } from "./ExtraCard";

vi.unmock("react-router");

const show = (view: HomeExtraCardView) =>
  render(
    <MemoryRouter>
      <ExtraCard view={view} />
    </MemoryRouter>,
  );

describe("ExtraCard", () => {
  it("shows every card's name, figure and words, with one link", () => {
    for (const view of EXTRA_CARD_VIEWS) {
      const { container, unmount } = show(view);
      expect(screen.getByRole("heading", { name: view.title })).toBeDefined();
      expect(container.textContent).toContain(view.figure);
      expect(container.textContent).toContain(view.line);
      expect(screen.getAllByRole("link")).toHaveLength(1);
      unmount();
    }
  });

  it("lists its other facts as words with their amounts", () => {
    show(extraCardView("workLog"));
    expect(screen.getAllByRole("term").map(({ textContent }) => textContent)).toEqual([
      "Work not billed yet",
      "Hours this month",
    ]);
    expect(screen.getAllByRole("definition").at(0)?.textContent).toBe("£420");
  });

  it("says what the bills' months hold, and marks the month of the next one", () => {
    const { container } = show(extraCardView("billsAhead"));
    expect(screen.getByRole("img", { name: /£612 in February 2027/ })).toBeDefined();
    const bars = [...container.querySelectorAll("svg[role=img] rect")];
    expect(bars).toHaveLength(12);
    expect(bars.findIndex((bar) => bar.hasAttribute("data-marked"))).toBe(2);
  });

  it("draws how far along a goal is, without saying it twice", () => {
    const { container } = show(extraCardView("goals"));
    const filled = container.querySelector('svg rect[width="68%"]');
    expect(filled?.closest("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("draws an account's months, and says so in words", () => {
    show(extraCardView("account"));
    expect(screen.getByRole("img", { name: /^Easy access from £3,600/ })).toBeDefined();
  });

  it("marks an estimate and a tax figure nobody has checked", () => {
    const { unmount } = show(extraCardView("retirementIncome"));
    expect(screen.getByText("Estimate")).toBeDefined();
    unmount();
    show(extraCardView("taxPot"));
    expect(screen.getByText(/unverified/i)).toBeDefined();
  });
});
