import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { SavingsWidget } from "./SavingsWidget";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const renderWidget = (data: Parameters<typeof SavingsWidget>[0]["data"]) =>
  render(
    <MemoryRouter>
      <SavingsWidget data={data} />
    </MemoryRouter>,
  );

describe("SavingsWidget", () => {
  it("shows the saved balance, and says what an estimate needs when there is no graph", () => {
    renderWidget({ totalSavingsBalance: 12_000, accountsCount: 2 });
    expect(screen.getByText("£12,000")).toBeTruthy();
    expect(screen.getByText("Add what you save each month to see an estimate.")).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it('reads "Not set" when there is no savings account', () => {
    renderWidget({ totalSavingsBalance: 0, accountsCount: 0 });
    expect(screen.getByText("Not set")).toBeTruthy();
    // Savings' own add form, not the Accounts page (owner, 12 Dec 2026).
    expect(screen.getByRole("link", { name: /Add a savings account/ }).getAttribute("href")).toBe(
      "/app/savings?add=1",
    );
  });
});
