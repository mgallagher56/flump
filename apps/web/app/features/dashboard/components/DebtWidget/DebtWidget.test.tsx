import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import type { DebtSummary } from "~/utils/debtSummary";
import { DebtWidget, debtCardShowsEstimate } from "./DebtWidget";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const summary: DebtSummary = {
  totalDebt: 8200,
  debtCount: 3,
  highInterestCount: 3,
  monthlyMinimumTotal: 265,
  monthlyMinimumEstimated: false,
  debtFreeDate: "December 2027",
  debts: [],
};

const renderWidget = (data?: DebtSummary | null) =>
  render(
    <MemoryRouter>
      <DebtWidget data={data} />
    </MemoryRouter>,
  );

describe("DebtWidget", () => {
  it("shows the debt-free date as an estimate, with no badge and no total", () => {
    renderWidget(summary);
    expect(screen.getByText("Debt-free date (estimate)")).toBeTruthy();
    expect(screen.getByText("December 2027")).toBeTruthy();
    expect(screen.queryByText(/high APR/i)).toBeNull();
    expect(screen.queryByText("£8,200")).toBeNull();
    expect(
      screen.getByText(
        "An estimate, paying each minimum and moving a cleared debt's payment to the next.",
      ),
    ).toBeTruthy();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(debtCardShowsEstimate(summary)).toBe(true);
  });

  it("says in the caption when a rate after a 0% deal is assumed, with no figure in the line", () => {
    renderWidget({ ...summary, promoRevertAssumed: [{ debtId: "c", aprPct: 24.9 }] });
    expect(
      screen.getByText(
        "An estimate, paying each minimum and moving a cleared debt's payment to the next, with an assumed APR once a 0% deal ends.",
      ),
    ).toBeTruthy();
  });

  it("names the page Cards and loans and links to it by that name", () => {
    renderWidget(summary);
    expect(screen.getByText("Cards and loans")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Open cards and loans/ })).toBeTruthy();
    expect(screen.queryByText("Debt and borrowing")).toBeNull();
  });

  it("asks for the APR instead of modelling an unknown rate", () => {
    const data = {
      ...summary,
      debts: [{ aprKnown: false } as unknown as DebtSummary["debts"][number]],
    };
    renderWidget(data);
    expect(screen.getByText("Not set")).toBeTruthy();
    // Rates are set on each debt on Cards and loans, not on the Accounts page.
    expect(screen.getByRole("link", { name: /Add your rates/ }).getAttribute("href")).toBe(
      "/app/debt",
    );
    expect(debtCardShowsEstimate(data)).toBe(false);
  });

  it('reads "Not set" when the minimums never clear the debt', () => {
    renderWidget({ ...summary, debtFreeDate: null });
    expect(screen.getByText("Not set")).toBeTruthy();
  });

  it("offers to add a debt when there is none", () => {
    renderWidget(null);
    // Opens Cards and loans' own add form, not the Accounts page (owner, 12 Dec 2026).
    expect(screen.getByRole("link", { name: /Add a debt/ }).getAttribute("href")).toBe(
      "/app/debt?add=1",
    );
    expect(debtCardShowsEstimate(null)).toBe(false);
  });
});
