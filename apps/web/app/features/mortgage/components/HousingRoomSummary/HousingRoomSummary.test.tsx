import { figureKnown, figureUnknown } from "@flump/finance-engine";
import type { HousingRoom } from "@flump/finance-engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { HousingRoomSummary } from "./HousingRoomSummary";

const knownRoomValue: HousingRoom = {
  monthly: 1500,
  takeHomeMonthly: 2600,
  essentialsWithoutHousing: 950,
  debtCommitment: 150,
  plannedSavings: 200,
  otherSpending: 400,
  includeSavings: false,
  includeOtherSpending: false,
  currentHousingMonthly: 900,
  currentHousingKind: "rent",
  currentHousingEstimated: false,
  currentHousingShared: false,
};

const knownRoom = figureKnown<HousingRoom>(knownRoomValue, "derived");

/** The section for a housing payment that is the whole one or the person's share. */
const summary = (currentHousingShared: boolean) => (
  <HousingRoomSummary
    housingRoom={figureKnown<HousingRoom>({ ...knownRoomValue, currentHousingShared }, "derived")}
    includeOtherSpending={false}
    includeSavings={false}
    onIncludeOtherSpendingChange={vi.fn()}
    onIncludeSavingsChange={vi.fn()}
  />
);

describe("HousingRoomSummary", () => {
  it("shows planned savings, other spending, and current rent", () => {
    render(
      <HousingRoomSummary
        housingRoom={knownRoom}
        includeOtherSpending={false}
        includeSavings={false}
        onIncludeOtherSpendingChange={vi.fn()}
        onIncludeSavingsChange={vi.fn()}
      />,
    );

    expect(screen.getByTestId("planned-savings-amount").textContent).toContain("£200 a month");
    expect(screen.getByTestId("other-spending-amount").textContent).toContain("£400 a month");
    expect(screen.getByTestId("current-housing-fact").textContent).toContain("Current rent");
    expect(screen.getByTestId("current-housing-fact").textContent).toContain("£900 a month");
  });

  it("says a shared housing payment is your share, and says nothing for a whole one", () => {
    const { rerender } = render(summary(true));
    const fact = screen.getByTestId("current-housing-fact");
    expect(fact.textContent).toContain("£900 a month, your share");
    rerender(summary(false));
    expect(fact.textContent).not.toContain("your share");
  });

  it("calls toggle handlers when switches change", () => {
    const onSavings = vi.fn();
    const onOther = vi.fn();

    render(
      <HousingRoomSummary
        housingRoom={knownRoom}
        includeOtherSpending={false}
        includeSavings={false}
        onIncludeOtherSpendingChange={onOther}
        onIncludeSavingsChange={onSavings}
      />,
    );

    fireEvent.click(screen.getByRole("switch", { name: "Subtract planned savings" }));
    expect(onSavings).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByRole("switch", { name: "Subtract other spending" }));
    expect(onOther).toHaveBeenCalledWith(true);
  });

  it("shows mortgage label and estimate note for an estimated mortgage payment", () => {
    const mortgageRoom = figureKnown<HousingRoom>(
      {
        ...knownRoomValue,
        currentHousingMonthly: 1250,
        currentHousingKind: "mortgage",
        currentHousingEstimated: true,
        currentHousingShared: false,
      },
      "assumption",
    );

    render(
      <HousingRoomSummary
        housingRoom={mortgageRoom}
        includeOtherSpending={false}
        includeSavings={false}
        onIncludeOtherSpendingChange={vi.fn()}
        onIncludeSavingsChange={vi.fn()}
      />,
    );

    const fact = screen.getByTestId("current-housing-fact").textContent ?? "";
    expect(fact).toContain("Current mortgage payment");
    expect(fact).toContain("£1,250 a month (estimate)");
  });

  it("omits current housing fact when none is saved", () => {
    const noHousing = figureKnown<HousingRoom>(
      {
        ...knownRoomValue,
        currentHousingMonthly: null,
        currentHousingKind: null,
      },
      "derived",
    );

    render(
      <HousingRoomSummary
        housingRoom={noHousing}
        includeOtherSpending={false}
        includeSavings={false}
        onIncludeOtherSpendingChange={vi.fn()}
        onIncludeSavingsChange={vi.fn()}
      />,
    );

    expect(screen.queryByTestId("current-housing-fact")).toBeNull();
  });

  it("renders a plain prompt and navigation actions when housing room is unknown", () => {
    const onNavigate = vi.fn();
    render(
      <HousingRoomSummary
        housingRoom={figureUnknown(["annualSalary", "budget"], "not-set")}
        includeOtherSpending={false}
        includeSavings={false}
        onIncludeOtherSpendingChange={vi.fn()}
        onIncludeSavingsChange={vi.fn()}
        onNavigate={onNavigate}
      />,
    );

    expect(screen.getByText(/Add your salary in Profile/)).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Open Profile" }));
    expect(onNavigate).toHaveBeenCalledWith("/app/profile");
    fireEvent.click(screen.getByRole("button", { name: "Open Budget" }));
    expect(onNavigate).toHaveBeenCalledWith("/app/budget");
  });
});
