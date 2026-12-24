import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { HomeDashboard } from "./HomeDashboard";

vi.mock("react-router", async () => await vi.importActual("react-router"));

vi.mock("~/hooks/useUserProfile", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/hooks/useUserProfile")>()),
  useUserProfile: () => ({
    profile: { enabledPages: ["accounts", "savings"], dashboardWidgets: ["savings"] },
  }),
}));

vi.mock("../WidgetVisibilityPanel/WidgetVisibilityPanel", () => {
  throw new Error("offline");
});

describe("HomeDashboard with no connection", () => {
  it("says the chooser could not open, and keeps the page", async () => {
    render(
      <MemoryRouter>
        <HomeDashboard
          accountsData={{ netWorth: 5000, homeEstimate: 0, accountsCount: 1 }}
          savingsData={{ totalSavingsBalance: 5000, accountsCount: 1 }}
          budgetData={{
            budgetKnown: false,
            monthlyIncome: 0,
            monthlyExpenses: 0,
            monthsOfCover: null,
          }}
          checklistProps={{
            hasAccounts: true,
            hasProfile: true,
            hasBudget: true,
            hasSavings: true,
            hasPension: true,
            hasMortgageAccount: true,
            hasRunForecast: true,
            completedSteps: [],
          }}
          mortgageData={{ mortgageBalance: 0, hasMortgageAccount: false }}
          pensionData={{ totalPensionBalance: 0, potsCount: 0 }}
          taxData={{ estimatedTaxDue: null, recordsCount: 0 }}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Choose what shows here" }));
    expect(await screen.findByText(/This could not open/)).toBeTruthy();
    expect(screen.getByTestId("widget-card-savings")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
