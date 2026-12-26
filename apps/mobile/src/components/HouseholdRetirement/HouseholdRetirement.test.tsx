import { HOUSEHOLD_RETIREMENT, HOUSEHOLD_SHARING } from "@flump/copy/household";
import { fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { ShowInPage } from "../../navigation/showInPage";
import { PageLayoutContext } from "../../theme/pageColumn";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HouseholdRetirement } from "./HouseholdRetirement";
import type { HouseholdRetirementProps } from "./HouseholdRetirement";
import { BOTH_SHARING, householdRetirementStates } from "./HouseholdRetirement.states";

const inPage = (props: HouseholdRetirementProps, wide = false) => (
  <ThemeProvider scheme="light">
    <PageLayoutContext.Provider value={{ wide, contentWidth: wide ? 900 : 360, columns: 1 }}>
      <HouseholdRetirement {...props} />
    </PageLayoutContext.Provider>
  </ThemeProvider>
);

async function show(props: HouseholdRetirementProps, wide = false) {
  await render(inPage(props, wide));
}

const card = (who: "you" | "other") => screen.getByTestId(`household-retirement-member-${who}`);

describe("HouseholdRetirement (E34 C7)", () => {
  beforeEach(() => jest.useRealTimers());

  it("shows each sharing member with their own figures, named You and the other's first name", async () => {
    await show(householdRetirementStates.bothSharing);
    expect(screen.getByTestId("household-retirement-notice")).toBeOnTheScreen();
    const you = within(card("you"));
    expect(you.getByText("You")).toBeOnTheScreen();
    expect(you.getByText("Retires at 65")).toBeOnTheScreen();
    expect(you.getByTestId("household-retirement-member-you-basis")).toHaveTextContent(
      "Yearly income after tax once both of you have retired. Includes your State Pension.",
    );
    expect(you.getByText("£18,500 a year")).toBeOnTheScreen();
    expect(you.getByText("£22,000 a year")).toBeOnTheScreen();
    expect(you.getByText("£26,400 a year")).toBeOnTheScreen();
    expect(you.getByText("£11,973 a year")).toBeOnTheScreen();

    const other = within(card("other"));
    expect(other.getByText("Sam")).toBeOnTheScreen();
    expect(other.getByText("Retires at 67")).toBeOnTheScreen();
    expect(other.getByTestId("household-retirement-member-other-basis")).toHaveTextContent(
      "Yearly income after tax once both of you have retired. Does not include their State Pension.",
    );
    expect(other.getByText("£16,200 a year")).toBeOnTheScreen();
    expect(other.getByText(HOUSEHOLD_RETIREMENT.notIncluded)).toBeOnTheScreen();
    expect(screen.getByTestId("household-retirement-per-person-note")).toHaveTextContent(
      HOUSEHOLD_RETIREMENT.perPersonTaxNote,
    );
    expect(screen.getByTestId("household-retirement-pension-access-note")).toHaveTextContent(
      HOUSEHOLD_RETIREMENT.pensionAccessNote,
    );
    expect(screen.getByTestId("household-retirement-kept-figures-note")).toHaveTextContent(
      "Each person's figures here are worked out at most once every 30 days, so a recent change may not show yet.",
    );
  });

  it("names the other person 'The other person' with no first name", async () => {
    await show({ ...householdRetirementStates.bothSharing, withName: null });
    expect(within(card("other")).getByText("The other person")).toBeOnTheScreen();
  });

  it("shows the combined figure per case and its difference from the target, each sign", async () => {
    await show(householdRetirementStates.bothSharing);
    const combined = within(screen.getByTestId("household-retirement-combined"));
    // 18,500 + 16,200 = 34,700, and 34,700 - 40,000 = -5,300: below.
    expect(combined.getByText("£34,700 a year")).toBeOnTheScreen();
    expect(combined.getByText("Compared with target: £5,300 below target")).toBeOnTheScreen();
    // 41,500 - 40,000 = +1,500: above.
    expect(combined.getByText("£41,500 a year")).toBeOnTheScreen();
    expect(combined.getByText("Compared with target: £1,500 above target")).toBeOnTheScreen();
    expect(combined.getByText("Compared with target: £9,500 above target")).toBeOnTheScreen();
    expect(screen.getByTestId("household-retirement-later-note")).toHaveTextContent(
      HOUSEHOLD_RETIREMENT.laterRetirementNote,
    );
    expect(screen.getByTestId("household-retirement-target-value")).toHaveTextContent(
      "Current target: £40,000 a year",
    );
  });

  it("shows the first to retire's own income until both have, with what is left out", async () => {
    await show({ ...householdRetirementStates.bothSharing, countsFinalSalary: true });
    const before = within(screen.getByTestId("household-retirement-before-both"));
    expect(before.getByText("£13,400 a year")).toBeOnTheScreen();
    expect(screen.getByTestId("household-retirement-before-both-pay")).toHaveTextContent(
      "Sam's pay from work is not counted, because pay is not shared here. This is your income only, not your household's.",
    );
    expect(screen.getByTestId("household-retirement-before-both-basis")).toHaveTextContent(
      "Does not include your State Pension. This figure is not compared with the household target.",
    );
    expect(screen.getByTestId("household-retirement-pension-access-note")).toHaveTextContent(
      HOUSEHOLD_RETIREMENT.pensionAccessNoteFinalSalary,
    );
  });

  it("shows no such figure when there is none", async () => {
    await show(householdRetirementStates.onlyMe);
    expect(screen.queryByTestId("household-retirement-before-both")).toBeNull();
  });

  it("says Matches target at a difference of exactly zero", async () => {
    await show({
      ...householdRetirementStates.bothSharing,
      retirement: {
        ...BOTH_SHARING,
        target: { yearlyGbp: 41_500, differenceGbp: { lower: -6800, middle: 0, higher: 8000 } },
      },
    });
    expect(screen.getByText("Compared with target: Matches target")).toBeOnTheScreen();
    expect(screen.getByText("Compared with target: £6,800 below target")).toBeOnTheScreen();
  });

  it("one sharer: from their own retirement, already retired, no later note and no difference", async () => {
    await show(householdRetirementStates.onlyMe);
    expect(screen.queryByTestId("household-retirement-member-other")).toBeNull();
    expect(within(card("you")).getByText(HOUSEHOLD_RETIREMENT.alreadyRetired)).toBeOnTheScreen();
    expect(screen.getByTestId("household-retirement-member-you-basis")).toHaveTextContent(
      "Yearly income after tax from your retirement. Includes your State Pension.",
    );
    expect(screen.queryByTestId("household-retirement-later-note")).toBeNull();
    expect(screen.queryByText(HOUSEHOLD_RETIREMENT.comparedWithTarget)).toBeNull();
    expect(screen.getByTestId("household-retirement-target-value")).toHaveTextContent(
      "Current target: Not set",
    );
    expect(screen.queryByTestId("household-retirement-target-clear")).toBeNull();
  });

  it("unavailable income: the person's own reason names Scotland, the other's never does", async () => {
    await show(householdRetirementStates.unavailable);
    expect(screen.getByTestId("household-retirement-member-you-basis")).toHaveTextContent(
      "Your income after tax could not be worked out, for example because Scottish income tax rates are not covered yet.",
    );
    const otherLine = screen.getByTestId("household-retirement-member-other-basis");
    expect(otherLine).toHaveTextContent(
      "Their income after tax could not be worked out for this plan.",
    );
    expect(within(card("other")).queryByText(/Scot/)).toBeNull();
    expect(within(card("you")).queryByText("Lower")).toBeNull();
    expect(screen.getByTestId("household-retirement-combined-unavailable")).toHaveTextContent(
      HOUSEHOLD_RETIREMENT.combinedUnavailable,
    );
  });

  it("a plan ended: by their retirement for one sharer, by both retiring for two", async () => {
    const ended = {
      addedBy: "other" as const,
      retirementAge: 67,
      alreadyRetired: false,
      includesStatePension: false,
      incomeUnavailable: "planEnded" as const,
      yearlyIncomeAfterTaxGbp: null,
      statePensionYearlyGbp: null,
    };
    await show({
      ...householdRetirementStates.bothSharing,
      retirement: { members: [ended], beforeBothRetired: null, combined: null, target: null },
    });
    expect(screen.getByTestId("household-retirement-member-other-basis")).toHaveTextContent(
      "Their plan has ended by their retirement.",
    );
    await show({
      ...householdRetirementStates.bothSharing,
      retirement: { ...BOTH_SHARING, members: [...BOTH_SHARING.members.slice(0, 1), ended] },
    });
    expect(screen.getByTestId("household-retirement-member-other-basis")).toHaveTextContent(
      "Their plan has ended by the time both of you have retired.",
    );
  });

  it("nobody shares: the empty state and the person's own switch, off, with no figures", async () => {
    await show(householdRetirementStates.nobodyShares);
    expect(screen.getByText(HOUSEHOLD_RETIREMENT.emptyTitle)).toBeOnTheScreen();
    expect(screen.getByText(HOUSEHOLD_RETIREMENT.keptFiguresNote)).toBeOnTheScreen();
    expect(screen.queryByTestId("household-retirement-estimates")).toBeNull();
    expect(screen.queryByTestId("household-retirement-combined")).toBeNull();
    const toggle = screen.getByRole("switch", { name: HOUSEHOLD_SHARING.label });
    expect(toggle.props.accessibilityState.checked).toBe(false);
    expect(toggle.props.accessibilityHint).toBe(HOUSEHOLD_SHARING.hint);
    expect(screen.queryByText(/Settings/)).toBeNull();
  });

  it("the sharing switch asks for the opposite of its state, and says when a change failed", async () => {
    const onShareChange = jest.fn();
    await show({ ...householdRetirementStates.bothSharing, onShareChange, shareFailed: "failed" });
    await userEvent.setup().press(screen.getByRole("switch", { name: HOUSEHOLD_SHARING.label }));
    expect(onShareChange.mock.calls).toEqual([[false]]);
    expect(screen.getByTestId("household-retirement-share-error")).toHaveTextContent(
      HOUSEHOLD_SHARING.failed,
    );
  });

  it("a failed read shows an error with Try again, and the sharing switch still", async () => {
    const onRetry = jest.fn();
    await show({ ...householdRetirementStates.failed, onRetry });
    expect(screen.getByText(HOUSEHOLD_RETIREMENT.loadErrorHeading)).toBeOnTheScreen();
    expect(screen.queryByTestId("household-retirement-target")).toBeNull();
    await fireEvent.press(screen.getByTestId("household-retirement-retry"));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("switch", { name: HOUSEHOLD_SHARING.label })).toBeOnTheScreen();
  });

  it("saves a typed target to the penny, clears it, and saves a blank field as no target", async () => {
    const onSaveTarget = jest.fn();
    await show({ ...householdRetirementStates.bothSharing, onSaveTarget });
    const input = screen.getByTestId("household-retirement-target-input");
    await fireEvent.changeText(input, "36,000.50");
    await fireEvent.press(screen.getByTestId("household-retirement-target-save"));
    await fireEvent.press(screen.getByTestId("household-retirement-target-clear"));
    await fireEvent.changeText(input, "");
    await fireEvent.press(screen.getByTestId("household-retirement-target-save"));
    expect(onSaveTarget.mock.calls).toEqual([[36_000.5], [null], [null]]);
  });

  it("refuses an amount it cannot read, and sends nothing", async () => {
    const onSaveTarget = jest.fn();
    await show({ ...householdRetirementStates.bothSharing, onSaveTarget });
    await fireEvent.changeText(screen.getByTestId("household-retirement-target-input"), "-5");
    await fireEvent.press(screen.getByTestId("household-retirement-target-save"));
    expect(screen.getByTestId("household-retirement-target-error")).toHaveTextContent(
      HOUSEHOLD_RETIREMENT.targetInvalid,
    );
    expect(onSaveTarget).not.toHaveBeenCalled();
    // A valid amount clears the message and saves: 0 is allowed.
    await fireEvent.changeText(screen.getByTestId("household-retirement-target-input"), "0");
    await fireEvent.press(screen.getByTestId("household-retirement-target-save"));
    expect(screen.queryByTestId("household-retirement-target-error")).toBeNull();
    expect(onSaveTarget.mock.calls).toEqual([[0]]);
  });

  it("brings a save's answer or failure into view once, not again when the target changes later", async () => {
    const show = jest.fn();
    const at = (props: Partial<HouseholdRetirementProps>) => (
      <ShowInPage.Provider value={show}>
        {inPage({ ...householdRetirementStates.bothSharing, ...props })}
      </ShowInPage.Provider>
    );
    const view = await render(at({}));
    expect(show).not.toHaveBeenCalled();
    await view.rerender(at({ targetSuccess: HOUSEHOLD_RETIREMENT.targetSaved }));
    expect(show).toHaveBeenCalledTimes(1);
    const answer = screen.getByTestId("household-retirement-target-answer");
    expect(within(answer).getByText(HOUSEHOLD_RETIREMENT.targetSaved)).toBeOnTheScreen();
    await view.rerender(
      at({
        targetSuccess: HOUSEHOLD_RETIREMENT.targetSaved,
        retirement: {
          ...BOTH_SHARING,
          target: { yearlyGbp: 41_500, differenceGbp: { lower: -6800, middle: 0, higher: 8000 } },
        },
      }),
    );
    expect(show).toHaveBeenCalledTimes(1);
    await view.rerender(at({ targetError: HOUSEHOLD_RETIREMENT.targetSaveFailed }));
    expect(show).toHaveBeenCalledTimes(2);
  });

  it("shows the save answer: success, or the error in its place", async () => {
    await show({
      ...householdRetirementStates.bothSharing,
      targetSuccess: HOUSEHOLD_RETIREMENT.targetSaved,
    });
    expect(screen.getByTestId("household-retirement-target-success")).toHaveTextContent(
      HOUSEHOLD_RETIREMENT.targetSaved,
    );
    await show({
      ...householdRetirementStates.bothSharing,
      targetSuccess: HOUSEHOLD_RETIREMENT.targetSaved,
      targetError: HOUSEHOLD_RETIREMENT.targetSaveFailed,
    });
    expect(screen.queryByTestId("household-retirement-target-success")).toBeNull();
    expect(screen.getByTestId("household-retirement-target-error")).toHaveTextContent(
      HOUSEHOLD_RETIREMENT.targetSaveFailed,
    );
  });

  it("puts the two members side by side only on a wide page", async () => {
    await show(householdRetirementStates.bothSharing, true);
    expect(card("you").props.style).toEqual(expect.arrayContaining([{ flexGrow: 1, width: 0 }]));
  });

  it("with two currencies, says why and where to leave, with no figure, target or switch", async () => {
    await show(householdRetirementStates.twoCurrencies);
    expect(screen.getByTestId("household-retirement-currency")).toBeOnTheScreen();
    expect(screen.getByText("Household retirement is not shown")).toBeOnTheScreen();
    expect(
      screen.getByText(/You and Sam use different currencies\. Retirement for two works only when/),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("household-retirement-loading")).toBeNull();
    expect(screen.queryByTestId("household-retirement-target")).toBeNull();
    // The switch was left on, so it can be switched off here.
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    // Turned off, it stays put for the rest of the visit.
    await screen.rerender(
      inPage({ ...householdRetirementStates.twoCurrencies, sharesRetirementEstimate: false }),
    );
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    await screen.unmount();
    // Off from the start, it is not offered.
    await show({ ...householdRetirementStates.twoCurrencies, sharesRetirementEstimate: false });
    expect(screen.queryByRole("switch")).toBeNull();
  });
});
