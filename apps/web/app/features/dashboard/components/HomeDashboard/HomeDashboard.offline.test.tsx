import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { HomeDashboard } from "./HomeDashboard";

const connection = vi.hoisted(() => ({ offline: true }));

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

// A mock's factory runs once, so what it exports decides whether the file came.
vi.mock("~/features/household/components/HouseholdDashboardView/HouseholdDashboardView", () => ({
  get HouseholdDashboardView() {
    if (connection.offline) {
      throw new Error("offline");
    }
    return () => <p>The household view</p>;
  },
}));

const renderHome = () =>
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
        householdView={{ withName: "Sam", view: null }}
        taxData={{ estimatedTaxDue: null, recordsCount: 0 }}
      />
    </MemoryRouter>,
  );

describe("HomeDashboard with no connection", () => {
  it("says the chooser could not open, and keeps the page", async () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Choose what shows here" }));
    expect(await screen.findByText(/This could not open/)).toBeTruthy();
    expect(screen.getByTestId("widget-card-savings")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("says the Household view could not open, and Me brings the person's own back", async () => {
    renderHome();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Household" }));
    expect(await screen.findByText(/could not open the household view/)).toBeTruthy();
    expect(screen.queryByTestId("widget-card-savings")).toBeNull();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Me" }));
    expect(screen.getByTestId("widget-card-savings")).toBeTruthy();
    expect(screen.queryByText(/could not open the household view/)).toBeNull();
  });

  it("tries the Household view again, with the focus back on its tab", async () => {
    renderHome();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Household" }));
    const retry = await screen.findByRole("button", { name: "Try again" });
    connection.offline = false;
    fireEvent.click(retry);
    expect(screen.getByText("Opening the household view").getAttribute("aria-live")).toBe("polite");
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Household" }));
    expect(await screen.findByText("The household view")).toBeTruthy();
    expect(screen.queryByText(/could not open the household view/)).toBeNull();
  });
});
