import { SAVE } from "@flump/copy/settings";
import { act, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo, Linking } from "react-native";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SavingOffContext } from "../SheetModal/savingOff";
import { ChildBenefit } from "./ChildBenefit";
import type { ChildBenefitProps } from "./ChildBenefit";
import { childBenefitStates } from "./ChildBenefit.states";

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const ui = (props: ChildBenefitProps) => (
  <ThemeProvider scheme="light">
    <ChildBenefit {...props} />
  </ThemeProvider>
);

/** Draws the section and opens it. */
async function show(props: ChildBenefitProps) {
  const view = await render(ui(props));
  await user().press(screen.getByRole("button", { name: "Child Benefit" }));
  return view;
}
async function choose(value: string) {
  await user().press(screen.getByTestId("child-benefit-children"));
  await user().press(screen.getByTestId(`child-benefit-children-option-${value}`));
}
const row = (id: string) => screen.getByTestId(`child-benefit-rows-row-${id}`);

describe("ChildBenefit", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("starts closed, naming the saved number", async () => {
    await render(ui(childBenefitStates.withCharge));
    expect(screen.getByRole("button", { name: "Child Benefit" })).toBeCollapsed();
    expect(
      screen.getByText("Saved for 2 children", { includeHiddenElements: true }),
    ).toBeOnTheScreen();
  });

  it("asks for no income and shows no figure until children are chosen", async () => {
    await show(childBenefitStates.nothingSaved);
    expect(screen.queryByTestId("child-benefit-income")).toBeNull();
    expect(screen.queryByTestId("child-benefit-rows")).toBeNull();
    expect(screen.queryByTestId("child-benefit-notice")).toBeNull();
    expect(screen.queryByTestId("child-benefit-save")).toBeNull();
  });

  it("works out the benefit, the charge and what is left from the saved pay", async () => {
    await show(childBenefitStates.withCharge);
    // £44.95 x 53 = £2,382.35. 50 steps of £200 over £60,000: 50% of £2,382 is £1,191.
    expect(row("benefit")).toHaveAccessibleName(
      "Child Benefit a year, £2,382, £44.95 a week for 53 weeks",
    );
    expect(row("charge")).toHaveAccessibleName(
      "Child Benefit charge a year, £1,191, 50% of Child Benefit, about £99 a month",
    );
    expect(row("left")).toHaveAccessibleName("Left after the charge each year, £1,191");
    expect(screen.getByTestId("child-benefit-income")).toHaveDisplayValue("70,000");
    expect(screen.getByTestId("child-benefit-income-note")).toHaveTextContent(
      /^This starts from your saved salary/,
    );
    expect(screen.getByTestId("child-benefit-notice")).toHaveTextContent(/^Unverified estimate\./);
  });

  it("self-employed: says the starting income has no pension payments taken off", async () => {
    await show({ ...childBenefitStates.withCharge, startsBeforePension: true });
    expect(screen.getByTestId("child-benefit-income-note")).toHaveTextContent(
      "This starts from your saved income before any pension payments. Take off what goes into your pension in a year and include the top-up. Add other taxable income, such as interest or rent.",
    );
  });

  it("leaves its notice to the page where the page has one, and carries web's stamp", async () => {
    await show({ ...childBenefitStates.withCharge, showNotice: false });
    expect(screen.getByTestId("child-benefit-rows")).toBeOnTheScreen();
    expect(screen.queryByTestId("child-benefit-notice")).toBeNull();
    expect(screen.getByTestId("child-benefit-tile", { includeHiddenElements: true })).toBeTruthy();
  });

  it("says None where there is no charge", async () => {
    await show(childBenefitStates.noCharge);
    expect(row("charge")).toHaveAccessibleName(
      "Child Benefit charge a year, None, 1% for each full £200 of income over £60,000",
    );
    expect(screen.queryByTestId("child-benefit-rows-row-left")).toBeNull();
  });

  it("asks for the other member's income when theirs is higher, and works from what is typed", async () => {
    await show(childBenefitStates.otherMemberHigher);
    expect(screen.getByTestId("child-benefit-income")).toHaveDisplayValue("");
    expect(screen.getByTestId("child-benefit-income-note")).toHaveTextContent(
      /If they are your partner, any charge falls on them/,
    );
    expect(screen.queryByTestId("child-benefit-income-needed")).toBeNull();
    expect(screen.queryByTestId("child-benefit-rows-row-charge")).toBeNull();
    await user().type(screen.getByTestId("child-benefit-income"), "80000");
    // £27.05 x 53 = £1,433.65; all of £1,433 is charged.
    expect(row("charge")).toHaveAccessibleName(
      "Child Benefit charge a year, £1,433, 100% of Child Benefit, about £119 a month",
    );
    // Whose charge it is stays said, with how old the answer can be.
    expect(screen.getByTestId("child-benefit-income-note")).toHaveTextContent(
      /at most once every 30 days\.$/,
    );
  });

  it("asks for an income once the starting one is cleared, never a £0 charge", async () => {
    await show(childBenefitStates.withCharge);
    await user().clear(screen.getByTestId("child-benefit-income"));
    expect(screen.getByTestId("child-benefit-income-needed")).toHaveTextContent(
      "Add the higher income to see whether there is a charge.",
    );
    expect(screen.queryByTestId("child-benefit-rows-row-charge")).toBeNull();
  });

  it("shows no charge while the household is being asked, then uses the answer", async () => {
    const checking = {
      ...childBenefitStates.withCharge,
      householdHigherIncome: "checking",
    } as const;
    const { rerender } = await show(checking);
    expect(screen.getByTestId("child-benefit-income")).toHaveDisplayValue("");
    expect(screen.getByTestId("child-benefit-income-note")).toHaveTextContent(
      "Checking whose saved income is higher in your household.",
    );
    expect(screen.queryByTestId("child-benefit-rows-row-charge")).toBeNull();
    await rerender(ui({ ...checking, householdHigherIncome: "you" }));
    expect(row("charge")).toHaveAccessibleName(/£1,191/);
  });

  it("says it is open only once someone opens it", async () => {
    const onOpened = jest.fn();
    await render(ui({ ...childBenefitStates.withCharge, onOpened }));
    expect(onOpened).not.toHaveBeenCalled();
    await user().press(screen.getByRole("button", { name: "Child Benefit" }));
    expect(onOpened).toHaveBeenCalledTimes(1);
  });

  it("saves the number on Save only, then says so", async () => {
    const onSave = jest.fn().mockResolvedValue("saved");
    await show({ ...childBenefitStates.nothingSaved, onSave });
    await choose("3");
    expect(onSave).not.toHaveBeenCalled();
    await user().press(screen.getByRole("button", { name: "Save number" }));
    expect(onSave.mock.calls).toEqual([[3]]);
    expect(screen.getByTestId("child-benefit-toast")).toHaveTextContent("Number saved");
  });

  it("removes a saved number with None, saved as null", async () => {
    const onSave = jest.fn().mockResolvedValue("saved");
    await show({ ...childBenefitStates.withCharge, onSave });
    await choose("0");
    await user().press(screen.getByRole("button", { name: "Remove saved number" }));
    expect(onSave.mock.calls).toEqual([[null]]);
    expect(screen.getByTestId("child-benefit-toast")).toHaveTextContent("Number removed");
  });

  it("says so instead of saving where nothing can be saved", async () => {
    const onSave = jest.fn();
    const say = jest.fn();
    await render(
      <SavingOffContext.Provider value={say}>
        {ui({ ...childBenefitStates.withCharge, onSave })}
      </SavingOffContext.Provider>,
    );
    await user().press(screen.getByRole("button", { name: "Child Benefit" }));
    await choose("0");
    await user().press(screen.getByRole("button", { name: "Remove saved number" }));
    expect(say).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.queryByTestId("child-benefit-error")).toBeNull();
  });

  it("says a number kept on the phone is sent later, never that it is saved", async () => {
    const onSave = jest.fn().mockResolvedValue("kept");
    await show({ ...childBenefitStates.nothingSaved, onSave });
    await choose("1");
    await user().press(screen.getByRole("button", { name: "Save number" }));
    expect(screen.getByTestId("child-benefit-toast")).toHaveTextContent(OFFLINE_EDITS.kept);
  });

  it.each([
    ["failed", "We could not save that change. Nothing has changed. Try again."],
    ["conflict", SAVE.conflict],
  ] as const)("keeps the choice when the save is %s", async (result, words) => {
    const onSave = jest.fn().mockResolvedValue(result);
    await show({ ...childBenefitStates.nothingSaved, onSave });
    await choose("1");
    await user().press(screen.getByRole("button", { name: "Save number" }));
    expect(screen.getByTestId("child-benefit-error")).toHaveTextContent(words);
    expect(screen.queryByTestId("child-benefit-toast")).toBeNull();
    expect(screen.getByRole("button", { name: "Save number" })).toBeEnabled();
  });

  it("works offline, with Save waiting for the connection", async () => {
    await show(childBenefitStates.offline);
    expect(screen.queryByTestId("child-benefit-offline")).toBeNull();
    await choose("2");
    expect(row("benefit")).toHaveAccessibleName(/£2,382/);
    expect(screen.getByRole("button", { name: "Save number" })).toBeDisabled();
    expect(screen.getByTestId("child-benefit-offline")).toHaveTextContent(SAVE_NEEDS_CONNECTION);
  });

  it("follows a number saved elsewhere, but keeps a choice not saved yet", async () => {
    const { rerender } = await show(childBenefitStates.noCharge);
    await rerender(ui({ ...childBenefitStates.noCharge, savedChildren: 2 }));
    expect(row("benefit")).toHaveAccessibleName(/£2,382/);
    expect(screen.queryByTestId("child-benefit-save")).toBeNull();
    await choose("1");
    await rerender(ui({ ...childBenefitStates.noCharge, savedChildren: 3 }));
    expect(row("benefit")).toHaveAccessibleName(/£1,434/);
    expect(screen.getByTestId("child-benefit-save")).toBeOnTheScreen();
  });

  it("explains the rules and opens GOV.UK", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await show(childBenefitStates.noCharge);
    // In view beside the figures, before the working is opened (advice policy R3).
    expect(
      screen.getByText("Flump does not check whether you can get Child Benefit."),
    ).toBeOnTheScreen();
    await user().press(screen.getByRole("button", { name: "How this is worked out" }));
    await user().press(screen.getByRole("link", { name: "Child Benefit on GOV.UK" }));
    expect(openURL.mock.calls).toEqual([["https://www.gov.uk/child-benefit"]]);
  });

  it("reads out the result once a change settles, and nothing on arrival", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockClear();
    await show(childBenefitStates.noCharge);
    await act(async () => jest.advanceTimersByTimeAsync(600));
    expect(announce).not.toHaveBeenCalled();
    await choose("2");
    await act(async () => jest.advanceTimersByTimeAsync(600));
    expect(announce.mock.calls).toEqual([
      ["Child Benefit for 2 children: £2,382 a year. No charge."],
    ]);
  });
});
