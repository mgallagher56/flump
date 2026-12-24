import { render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SheetEditContext } from "../SheetModal/sheetEdit";
import { BudgetDatesForm } from "./BudgetDatesForm";
import type { BudgetDatesFormProps } from "./BudgetDatesForm";
import { budgetDatesFormStates } from "./BudgetDatesForm.states";

const draw = (props: BudgetDatesFormProps) =>
  render(
    <ThemeProvider scheme="light">
      <BudgetDatesForm {...props} />
    </ThemeProvider>,
  );
const user = userEvent.setup();
const press = (name: string) => user.press(screen.getByRole("button", { name }));
const pick = async (list: string, option: string) => {
  await user.press(screen.getByTestId(`budget-dates-form-${list}`));
  await user.press(screen.getByRole("radio", { name: option }));
};

describe("BudgetDatesForm", () => {
  it("gives back the dates, with the changes in month order", async () => {
    const onUse = jest.fn();
    await draw({ ...budgetDatesFormStates.filled, onUse });
    await press("Add a change");
    await pick("change-1-from-month", "March");
    await user.type(screen.getByTestId("budget-dates-form-change-1-amount"), "650");
    await press("Use these dates");
    expect(onUse).toHaveBeenCalledWith({
      startMonth: "2026-09",
      endMonth: "2028-08",
      amountChanges: [
        { month: "2027-03", amount: 650 },
        { month: "2027-09", amount: 700 },
      ],
    });
  });

  it.each(["Add a change", "Change 1, Remove this change"])(
    "%s counts as a change to the sheet, so Back asks first",
    async (name) => {
      const edited = jest.fn();
      await render(
        <ThemeProvider scheme="light">
          <SheetEditContext.Provider value={edited}>
            <BudgetDatesForm {...budgetDatesFormStates.filled} />
          </SheetEditContext.Provider>
        </ThemeProvider>,
      );
      expect(edited).not.toHaveBeenCalled();
      await press(name);
      expect(edited).toHaveBeenCalledTimes(1);
    },
  );

  it("clears what is taken out", async () => {
    const onUse = jest.fn();
    await draw({ ...budgetDatesFormStates.filled, onUse });
    await press("Change 1, Remove this change");
    await pick("start-month", "No month");
    await press("Use these dates");
    expect(onUse).toHaveBeenCalledWith({
      startMonth: null,
      endMonth: "2028-08",
      amountChanges: [],
    });
  });

  it("says what is wrong beside each field, and nothing about a change just added", async () => {
    const onUse = jest.fn();
    const onInvalid = jest.fn();
    await draw({ ...budgetDatesFormStates.filled, onUse, onInvalid });
    await pick("end-year", "2025");
    await press("Use these dates");
    expect(onUse).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("budget-dates-form-fix")).toBeOnTheScreen();
    expect(screen.getByText("The last month must be the first month or later.")).toBeOnTheScreen();
    await pick("end-year", "2029");
    expect(screen.queryByTestId("budget-dates-form-fix")).toBeNull();
    await press("Add a change");
    expect(screen.queryByText("Choose a month.")).toBeNull();
    await press("Use these dates");
    expect(screen.getByText("Choose a month.")).toBeOnTheScreen();
    expect(screen.getByText("Enter an amount.")).toBeOnTheScreen();
  });

  it("names each change's controls, and says when one is added or taken out", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    await draw(budgetDatesFormStates.filled);
    await press("Add a change");
    expect(announce).toHaveBeenLastCalledWith("Change 2 added.");
    expect(screen.getByLabelText(/^Change 2, New amount/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Change 2, From, month/)).toBeOnTheScreen();
    await press("Change 1, Remove this change");
    expect(announce).toHaveBeenLastCalledWith("Change 1 removed.");
  });

  it.each(["empty", "filled"] as const)("holds at 200% text: %s", async (state) => {
    await expectHoldsAtDoubleText(<BudgetDatesForm {...budgetDatesFormStates[state]} />);
  });
});
