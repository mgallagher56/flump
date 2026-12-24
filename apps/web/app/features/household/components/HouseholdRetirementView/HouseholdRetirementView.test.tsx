import { HOUSEHOLD_RETIREMENT } from "@flump/copy/household";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import type { HouseholdRetirementViewData } from "../../household";
import { HouseholdRetirementView } from "./HouseholdRetirementView";

const BOTH_SHARING: HouseholdRetirementViewData = {
  withName: "Sam",
  retirement: {
    members: [
      {
        addedBy: "you",
        retirementAge: 65,
        alreadyRetired: false,
        includesStatePension: true,
        incomeUnavailable: null,
        yearlyIncomeAfterTaxGbp: { lower: 18_500, middle: 22_000, higher: 26_400 },
        statePensionYearlyGbp: 11_973,
      },
      {
        addedBy: "other",
        retirementAge: 67,
        alreadyRetired: false,
        includesStatePension: false,
        incomeUnavailable: null,
        yearlyIncomeAfterTaxGbp: { lower: 16_200, middle: 19_500, higher: 23_100 },
        statePensionYearlyGbp: null,
      },
    ],
    beforeBothRetired: null,
    combined: {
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
  it("shows both shared estimates side by side, summing to the combined totals, with State Pension wording, target comparison and notes", () => {
    // Hand-worked fixture sums (you + other = combined):
    // lower: 18,500 + 16,200 = 34,700; middle: 22,000 + 19,500 = 41,500; higher: 26,400 + 23,100 = 49,500.
    render(<HouseholdRetirementView data={BOTH_SHARING} onSaveTarget={vi.fn()} />);

    const youCard = screen.getByTestId("household-retirement-member-you");
    expect(within(youCard).getByText("You")).toBeDefined();
    expect(within(youCard).getByText("Retires at 65")).toBeDefined();
    expect(
      within(youCard).getByText(
        "Yearly income after tax once both of you have retired. Includes your State Pension.",
      ),
    ).toBeDefined();
    expect(within(youCard).getByText("£18,500")).toBeDefined();
    expect(within(youCard).getByText("£22,000")).toBeDefined();
    expect(within(youCard).getByText("£26,400")).toBeDefined();
    expect(within(youCard).getByText("£11,973")).toBeDefined();

    const otherCard = screen.getByTestId("household-retirement-member-other");
    expect(within(otherCard).getByText("Sam")).toBeDefined();
    expect(within(otherCard).getByText("Retires at 67")).toBeDefined();
    expect(
      within(otherCard).getByText(
        "Yearly income after tax once both of you have retired. Does not include their State Pension.",
      ),
    ).toBeDefined();
    expect(within(otherCard).getByText("£16,200")).toBeDefined();
    expect(within(otherCard).getByText("£19,500")).toBeDefined();
    expect(within(otherCard).getByText("£23,100")).toBeDefined();
    expect(within(otherCard).getByText("Not included")).toBeDefined();

    expect(screen.getByTestId("household-retirement-per-person-note").textContent).toBe(
      HOUSEHOLD_RETIREMENT.perPersonTaxNote,
    );
    expect(screen.getByTestId("household-retirement-pension-access-note").textContent).toBe(
      HOUSEHOLD_RETIREMENT.pensionAccessNote,
    );
    expect(screen.getByTestId("household-retirement-kept-figures-note").textContent).toBe(
      "Each person's figures here are worked out at most once every 30 days, so a recent change may not show yet.",
    );
    expect(screen.getByTestId("household-retirement-later-note").textContent).toBe(
      HOUSEHOLD_RETIREMENT.laterRetirementNote,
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

  it("shows the first to retire's own income until both have, with what is left out", () => {
    const retirement = BOTH_SHARING.retirement;
    if (!retirement) {
      throw new Error("expected a retirement view");
    }
    const data = {
      ...BOTH_SHARING,
      retirement: {
        ...retirement,
        beforeBothRetired: {
          retiredFirst: "other" as const,
          yearlyIncomeAfterTaxGbp: { lower: 12_100, middle: 14_300, higher: 17_600 },
          includesStatePension: false,
        },
      },
    };
    const { rerender } = render(<HouseholdRetirementView data={data} />);
    const card = within(screen.getByTestId("household-retirement-before-both-card"));
    expect(card.getByText("£14,300")).toBeDefined();
    expect(card.getByText(/^Your pay from work is not counted/)).toBeDefined();
    expect(
      card.getByText(/^Does not include Sam's State Pension\. This figure is not compared/),
    ).toBeDefined();
    expect(screen.getByText(/in the first year of their retirement/)).toBeDefined();
    expect(screen.getByText(HOUSEHOLD_RETIREMENT.combinedTitle)).toBeDefined();

    rerender(<HouseholdRetirementView data={BOTH_SHARING} />);
    expect(screen.queryByTestId("household-retirement-before-both-card")).toBeNull();
  });

  it.each([
    [["retirement"], HOUSEHOLD_RETIREMENT.pensionAccessNote],
    [["retirement", "retirementFinalSalary"], HOUSEHOLD_RETIREMENT.pensionAccessNoteFinalSalary],
  ] as const)("the pension age note follows the areas on: %j", (features, note) => {
    render(
      <RolloutFeaturesContext.Provider value={[...features]}>
        <HouseholdRetirementView data={BOTH_SHARING} />
      </RolloutFeaturesContext.Provider>,
    );
    expect(screen.getByTestId("household-retirement-pension-access-note").textContent).toBe(note);
  });

  it("shows State Pension included or not included for either member", () => {
    const flipped: HouseholdRetirementViewData = {
      withName: "Sam",
      retirement: {
        members: [
          {
            addedBy: "you",
            retirementAge: 65,
            alreadyRetired: false,
            includesStatePension: false,
            incomeUnavailable: null,
            yearlyIncomeAfterTaxGbp: { lower: 18_500, middle: 22_000, higher: 26_400 },
            statePensionYearlyGbp: 11_973,
          },
          {
            addedBy: "other",
            retirementAge: 67,
            alreadyRetired: false,
            includesStatePension: true,
            incomeUnavailable: null,
            yearlyIncomeAfterTaxGbp: { lower: 16_200, middle: 19_500, higher: 23_100 },
            statePensionYearlyGbp: 11_973,
          },
        ],
        beforeBothRetired: null,
        combined: {
          fromLaterRetirement: true,
          yearlyIncomeAfterTaxGbp: { lower: 34_700, middle: 41_500, higher: 49_500 },
        },
        target: null,
      },
    };
    render(<HouseholdRetirementView data={flipped} onSaveTarget={vi.fn()} />);

    const youCard = screen.getByTestId("household-retirement-member-you");
    expect(
      within(youCard).getByText(
        "Yearly income after tax once both of you have retired. Does not include your State Pension.",
      ),
    ).toBeDefined();

    const otherCard = screen.getByTestId("household-retirement-member-other");
    expect(
      within(otherCard).getByText(
        "Yearly income after tax once both of you have retired. Includes their State Pension.",
      ),
    ).toBeDefined();
  });

  it("shows 'Already retired' and plain plan-ended wording when a member's income is null", () => {
    const ended: HouseholdRetirementViewData = {
      withName: "Sam",
      retirement: {
        members: [
          {
            addedBy: "you",
            retirementAge: null,
            alreadyRetired: true,
            includesStatePension: false,
            incomeUnavailable: "planEnded",
            yearlyIncomeAfterTaxGbp: null,
            statePensionYearlyGbp: null,
          },
          {
            addedBy: "other",
            retirementAge: 67,
            alreadyRetired: false,
            includesStatePension: false,
            incomeUnavailable: "planEnded",
            yearlyIncomeAfterTaxGbp: null,
            statePensionYearlyGbp: null,
          },
        ],
        beforeBothRetired: null,
        combined: null,
        target: null,
      },
    };
    render(<HouseholdRetirementView data={ended} onSaveTarget={vi.fn()} />);

    const youCard = screen.getByTestId("household-retirement-member-you");
    expect(within(youCard).getByText("Already retired")).toBeDefined();
    expect(
      within(youCard).getByText("Your plan has ended by the time both of you have retired."),
    ).toBeDefined();
    expect(within(youCard).queryByText(/could not be worked out/i)).toBeNull();

    const otherCard = screen.getByTestId("household-retirement-member-other");
    expect(
      within(otherCard).getByText("Their plan has ended by the time both of you have retired."),
    ).toBeDefined();
    expect(within(otherCard).queryByText(/could not be worked out/i)).toBeNull();
  });

  it("shows tax-not-worked-out wording for either member when incomeUnavailable is taxNotWorkedOut", () => {
    const taxUnavailable: HouseholdRetirementViewData = {
      withName: "Sam",
      retirement: {
        members: [
          {
            addedBy: "you",
            retirementAge: 65,
            alreadyRetired: false,
            includesStatePension: true,
            incomeUnavailable: "taxNotWorkedOut",
            yearlyIncomeAfterTaxGbp: null,
            statePensionYearlyGbp: 11_973,
          },
          {
            addedBy: "other",
            retirementAge: 67,
            alreadyRetired: false,
            includesStatePension: false,
            incomeUnavailable: "taxNotWorkedOut",
            yearlyIncomeAfterTaxGbp: null,
            statePensionYearlyGbp: null,
          },
        ],
        beforeBothRetired: null,
        combined: null,
        target: null,
      },
    };
    render(<HouseholdRetirementView data={taxUnavailable} onSaveTarget={vi.fn()} />);

    const youCard = screen.getByTestId("household-retirement-member-you");
    expect(
      within(youCard).getByText(
        "Your income after tax could not be worked out, for example because Scottish income tax rates are not covered yet.",
      ),
    ).toBeDefined();
    expect(within(youCard).queryByText(/plan has ended/i)).toBeNull();

    const otherCard = screen.getByTestId("household-retirement-member-other");
    expect(
      within(otherCard).getByText("Their income after tax could not be worked out for this plan."),
    ).toBeDefined();
    expect(within(otherCard).queryByText(/plan has ended/i)).toBeNull();
  });

  it("uses single-sharer wording for planEnded when only one member shares", () => {
    const onlyYouEnded: HouseholdRetirementViewData = {
      withName: "Sam",
      retirement: {
        members: [
          {
            addedBy: "you",
            retirementAge: null,
            alreadyRetired: true,
            includesStatePension: false,
            incomeUnavailable: "planEnded",
            yearlyIncomeAfterTaxGbp: null,
            statePensionYearlyGbp: null,
          },
        ],
        beforeBothRetired: null,
        combined: null,
        target: null,
      },
    };
    const { rerender } = render(
      <HouseholdRetirementView data={onlyYouEnded} onSaveTarget={vi.fn()} />,
    );

    const youCard = screen.getByTestId("household-retirement-member-you");
    expect(within(youCard).getByText("Your plan has ended by your retirement.")).toBeDefined();
    expect(within(youCard).queryByText(/both of you/i)).toBeNull();

    const onlyOtherEnded: HouseholdRetirementViewData = {
      withName: "Sam",
      retirement: {
        members: [
          {
            addedBy: "other",
            retirementAge: 67,
            alreadyRetired: false,
            includesStatePension: false,
            incomeUnavailable: "planEnded",
            yearlyIncomeAfterTaxGbp: null,
            statePensionYearlyGbp: null,
          },
        ],
        beforeBothRetired: null,
        combined: null,
        target: null,
      },
    };
    rerender(<HouseholdRetirementView data={onlyOtherEnded} onSaveTarget={vi.fn()} />);

    const otherCard = screen.getByTestId("household-retirement-member-other");
    expect(within(otherCard).getByText("Their plan has ended by their retirement.")).toBeDefined();
    expect(within(otherCard).queryByText(/both of you/i)).toBeNull();
  });

  it("sets scope='col' or scope='row' on every th in the combined table", () => {
    render(<HouseholdRetirementView data={BOTH_SHARING} onSaveTarget={vi.fn()} />);

    const table = screen.getByTestId("household-retirement-combined-table");
    const headerThs = Array.from(table.querySelectorAll("thead th"));
    const bodyThs = Array.from(table.querySelectorAll("tbody th"));
    const allThs = Array.from(table.querySelectorAll("th"));

    expect(headerThs.length).toBe(3);
    expect(bodyThs.length).toBe(3);
    expect(allThs.length).toBe(6);
    for (const th of headerThs) {
      expect(th.getAttribute("scope")).toBe("col");
    }
    for (const th of bodyThs) {
      expect(th.getAttribute("scope")).toBe("row");
    }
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
            retirementAge: 65,
            alreadyRetired: false,
            includesStatePension: false,
            incomeUnavailable: null,
            yearlyIncomeAfterTaxGbp: { lower: 18_500, middle: 22_000, higher: 26_400 },
            statePensionYearlyGbp: 11_973,
          },
        ],
        beforeBothRetired: null,
        combined: {
          fromLaterRetirement: false,
          yearlyIncomeAfterTaxGbp: { lower: 18_500, middle: 22_000, higher: 26_400 },
        },
        target: null,
      },
    };
    render(<HouseholdRetirementView data={onlyYou} onSaveTarget={vi.fn()} />);

    const youCard = screen.getByTestId("household-retirement-member-you");
    expect(youCard).toBeDefined();
    expect(
      within(youCard).getByText(
        "Yearly income after tax from your retirement. Does not include your State Pension.",
      ),
    ).toBeDefined();
    expect(within(youCard).queryByText(/both of you/i)).toBeNull();
    expect(screen.queryByTestId("household-retirement-member-other")).toBeNull();
    expect(screen.queryByText(/Sam/)).toBeNull();
    expect(screen.queryByTestId("household-retirement-later-note")).toBeNull();
    expect(screen.getByTestId("household-retirement-target-value").textContent).toContain(
      "Not set",
    );
    expect(screen.queryByRole("button", { name: "Clear target" })).toBeNull();
  });

  it("uses single-sharer basis wording when only the other member shares", () => {
    const onlyOther: HouseholdRetirementViewData = {
      withName: "Sam",
      retirement: {
        members: [
          {
            addedBy: "other",
            retirementAge: 67,
            alreadyRetired: false,
            includesStatePension: true,
            incomeUnavailable: null,
            yearlyIncomeAfterTaxGbp: { lower: 16_200, middle: 19_500, higher: 23_100 },
            statePensionYearlyGbp: 11_973,
          },
        ],
        beforeBothRetired: null,
        combined: {
          fromLaterRetirement: false,
          yearlyIncomeAfterTaxGbp: { lower: 16_200, middle: 19_500, higher: 23_100 },
        },
        target: null,
      },
    };
    render(<HouseholdRetirementView data={onlyOther} onSaveTarget={vi.fn()} />);

    const otherCard = screen.getByTestId("household-retirement-member-other");
    expect(
      within(otherCard).getByText(
        "Yearly income after tax from their retirement. Includes their State Pension.",
      ),
    ).toBeDefined();
    expect(within(otherCard).queryByText(/both of you/i)).toBeNull();
  });

  it("shows an empty state when neither member shares, while keeping the target form", () => {
    const empty: HouseholdRetirementViewData = {
      withName: "Sam",
      retirement: { members: [], beforeBothRetired: null, combined: null, target: null },
    };
    render(<HouseholdRetirementView data={empty} onSaveTarget={vi.fn()} />);
    expect(screen.getByTestId("household-retirement-kept-figures-note").textContent).toBe(
      HOUSEHOLD_RETIREMENT.keptFiguresNote,
    );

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

  it("says why no figures show when the two people use different currencies, not that a load failed", () => {
    render(
      <MemoryRouter>
        <HouseholdRetirementView
          data={{ withName: "Sam", retirement: null, currenciesDiffer: true }}
        />
      </MemoryRouter>,
    );
    expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual([
      "Household retirement is not shown",
    ]);
    expect(
      screen.getAllByText(
        /You and Sam use different currencies\. Retirement for two works only when/,
      ),
    ).toHaveLength(1);
    expect(screen.getAllByText("Manage your household")).toHaveLength(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
