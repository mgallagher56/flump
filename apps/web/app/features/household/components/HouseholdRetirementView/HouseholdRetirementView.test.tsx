import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { HouseholdRetirementViewData } from "../../household";
import {
  HouseholdRetirementView,
  LATER_RETIREMENT_NOTE,
  PER_PERSON_TAX_NOTE,
} from "./HouseholdRetirementView";

const BOTH_SHARING: HouseholdRetirementViewData = {
  withName: "Sam",
  retirement: {
    members: [
      {
        addedBy: "you",
        fromAge: 65,
        yearlyIncomeAfterTaxGbp: { lower: 18_500, middle: 22_000, higher: 26_400 },
        statePensionYearlyGbp: 11_973,
      },
      {
        addedBy: "other",
        fromAge: 67,
        yearlyIncomeAfterTaxGbp: { lower: 16_200, middle: 19_500, higher: 23_100 },
        statePensionYearlyGbp: null,
      },
    ],
    combined: {
      yearsFromNow: 22,
      ages: [
        { addedBy: "you", age: 67 },
        { addedBy: "other", age: 67 },
      ],
      fromLaterRetirement: true,
      yearlyIncomeAfterTaxGbp: { lower: 34_700, middle: 41_500, higher: 49_500 },
    },
    target: {
      yearlyGbp: 40_000,
      differenceGbp: { lower: -5300, middle: 1500, higher: 9500 },
    },
  },
};

describe("<HouseholdRetirementView />", () => {
  it("shows both shared estimates side by side, the combined totals, target comparison, per-person note and later retirement note", () => {
    render(<HouseholdRetirementView data={BOTH_SHARING} onSaveTarget={vi.fn()} />);

    const youCard = screen.getByTestId("household-retirement-member-you");
    expect(within(youCard).getByText("You")).toBeDefined();
    expect(within(youCard).getByText("From age 65")).toBeDefined();
    expect(within(youCard).getByText("£18,500")).toBeDefined();
    expect(within(youCard).getByText("£22,000")).toBeDefined();
    expect(within(youCard).getByText("£26,400")).toBeDefined();
    expect(within(youCard).getByText("£11,973")).toBeDefined();

    const otherCard = screen.getByTestId("household-retirement-member-other");
    expect(within(otherCard).getByText("Sam")).toBeDefined();
    expect(within(otherCard).getByText("From age 67")).toBeDefined();
    expect(within(otherCard).getByText("£16,200")).toBeDefined();
    expect(within(otherCard).getByText("Not included")).toBeDefined();

    expect(screen.getByTestId("household-retirement-per-person-note").textContent).toBe(
      PER_PERSON_TAX_NOTE,
    );
    expect(screen.getByTestId("household-retirement-later-note").textContent).toBe(
      LATER_RETIREMENT_NOTE,
    );

    const table = screen.getByTestId("household-retirement-combined-table");
    expect(within(table).getByText("£34,700")).toBeDefined();
    expect(within(table).getByText("£41,500")).toBeDefined();
    expect(within(table).getByText("£49,500")).toBeDefined();
    expect(within(table).getByText("£5,300")).toBeDefined();
    expect(within(table).getByText("£1,500")).toBeDefined();
    expect(within(table).getByText("£9,500")).toBeDefined();

    expect(screen.getByTestId("household-retirement-target-value").textContent).toContain(
      "£40,000",
    );
  });

  it("falls back to 'The other person' when withName is null", () => {
    render(
      <HouseholdRetirementView data={{ ...BOTH_SHARING, withName: null }} onSaveTarget={vi.fn()} />,
    );
    const otherCard = screen.getByTestId("household-retirement-member-other");
    expect(within(otherCard).getByText("The other person")).toBeDefined();
  });

  it("omits a member who does not share with no placeholder or hint (G3)", () => {
    const onlyYou: HouseholdRetirementViewData = {
      withName: "Sam",
      retirement: {
        members: [
          {
            addedBy: "you",
            fromAge: 65,
            yearlyIncomeAfterTaxGbp: { lower: 18_500, middle: 22_000, higher: 26_400 },
            statePensionYearlyGbp: 11_973,
          },
        ],
        combined: {
          yearsFromNow: 20,
          ages: [{ addedBy: "you", age: 65 }],
          fromLaterRetirement: false,
          yearlyIncomeAfterTaxGbp: { lower: 18_500, middle: 22_000, higher: 26_400 },
        },
        target: null,
      },
    };
    render(<HouseholdRetirementView data={onlyYou} onSaveTarget={vi.fn()} />);

    expect(screen.getByTestId("household-retirement-member-you")).toBeDefined();
    expect(screen.queryByTestId("household-retirement-member-other")).toBeNull();
    expect(screen.queryByText(/Sam/)).toBeNull();
    expect(screen.queryByTestId("household-retirement-later-note")).toBeNull();
    expect(screen.getByTestId("household-retirement-target-value").textContent).toContain(
      "Not set",
    );
    expect(screen.queryByRole("button", { name: "Clear target" })).toBeNull();
  });

  it("shows an empty state when neither member shares, while keeping the target form", () => {
    const empty: HouseholdRetirementViewData = {
      withName: "Sam",
      retirement: { members: [], combined: null, target: null },
    };
    render(<HouseholdRetirementView data={empty} onSaveTarget={vi.fn()} />);

    expect(screen.getByText("No shared retirement estimates yet")).toBeDefined();
    expect(screen.queryByTestId("household-retirement-combined-table")).toBeNull();
    expect(screen.getByLabelText("Yearly target after tax, in pounds")).toBeDefined();
  });

  it("submits a new target and clears an existing target", () => {
    const onSaveTarget = vi.fn();
    render(<HouseholdRetirementView data={BOTH_SHARING} onSaveTarget={onSaveTarget} />);

    const input = screen.getByLabelText<HTMLInputElement>("Yearly target after tax, in pounds");
    fireEvent.change(input, { target: { value: "45000" } });
    fireEvent.click(screen.getByRole("button", { name: "Save target" }));
    expect(onSaveTarget).toHaveBeenCalledWith(45_000);

    fireEvent.click(screen.getByRole("button", { name: "Clear target" }));
    expect(onSaveTarget).toHaveBeenCalledWith(null);
  });

  it("submits null when the target input is emptied and saved", () => {
    const onSaveTarget = vi.fn();
    render(<HouseholdRetirementView data={BOTH_SHARING} onSaveTarget={onSaveTarget} />);

    const input = screen.getByLabelText<HTMLInputElement>("Yearly target after tax, in pounds");
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save target" }));
    expect(onSaveTarget).toHaveBeenCalledWith(null);
  });

  it("shows save error alert, save status, and disables buttons while saving", () => {
    const { rerender } = render(
      <HouseholdRetirementView data={BOTH_SHARING} isSavingTarget onSaveTarget={vi.fn()} />,
    );
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Saving…" }).disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Clear target" }).disabled).toBe(
      true,
    );

    rerender(
      <HouseholdRetirementView
        data={BOTH_SHARING}
        targetSaveError="We could not save the household target. Try again."
        onSaveTarget={vi.fn()}
      />,
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "We could not save the household target. Try again.",
    );

    rerender(
      <HouseholdRetirementView
        data={BOTH_SHARING}
        targetSaveSuccess="Household target saved."
        onSaveTarget={vi.fn()}
      />,
    );
    expect(screen.getByRole("status").textContent).toBe("Household target saved.");
  });

  it("shows an error alert when the household retirement data could not be loaded", () => {
    render(<HouseholdRetirementView data={{ withName: "Sam", retirement: null }} />);
    expect(screen.getByRole("alert").textContent).toContain(
      "We could not load the household retirement view.",
    );
  });
});
