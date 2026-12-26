import { NO_BUDGET_DATES } from "@flump/finance-engine/budget";
import { act, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { amountProblem, amountProblemMessage } from "../../features/accounts/accountFormModel";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BudgetEntryForm } from "./BudgetEntryForm";
import type { BudgetEntryFormProps } from "./BudgetEntryForm";
import { budgetEntryFormStates } from "./BudgetEntryForm.states";

const draw = (props: BudgetEntryFormProps) =>
  render(
    <ThemeProvider scheme="light">
      <BudgetEntryForm {...props} />
    </ThemeProvider>,
  );

const amountBox = () => screen.getByLabelText(/^Amount/);

/** The account forms' check, as the Budget screen gives it. */
const accountsCheck = (value: number | null, text: string) => {
  const problem = amountProblem(value, text);
  return problem ? amountProblemMessage(problem, false) : null;
};

const pick = async (list: string, option: string) => {
  const user = userEvent.setup();
  await user.press(screen.getByTestId(`budget-entry-form-${list}`));
  await user.press(screen.getByRole("radio", { name: option }));
};

describe("BudgetEntryForm", () => {
  it("offline: what was typed stays editable, Save and Delete are off, and one line says why", async () => {
    const onSave = jest.fn();
    const onDelete = jest.fn();
    await draw({ ...budgetEntryFormStates.offline, onSave, onDelete });
    expect(screen.getByTestId("budget-entry-form-offline")).toHaveTextContent(
      SAVE_NEEDS_CONNECTION,
    );
    expect(screen.getByLabelText(/^Name/).props.value).toBe("Energy");
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/^Name/), " bill");
    expect(screen.getByLabelText(/^Name/).props.value).toBe("Energy bill");
    const save = screen.getByRole("button", { name: "Save" });
    expect(save.props.accessibilityState).toMatchObject({ disabled: true });
    await user.press(save);
    expect(onSave).not.toHaveBeenCalled();
    const remove = screen.getByRole("button", { name: "Delete entry" });
    expect(remove.props.accessibilityState).toMatchObject({ disabled: true });
    await user.press(remove);
    expect(onDelete).not.toHaveBeenCalled();
    // Cancel still closes the sheet.
    expect(
      screen.getByRole("button", { name: "Cancel" }).props.accessibilityState,
    ).not.toMatchObject({ disabled: true });
  });

  it("online: no offline line, and Save is on", async () => {
    await draw(budgetEntryFormStates.edit);
    expect(screen.queryByTestId("budget-entry-form-offline")).toBeNull();
    expect(screen.getByRole("button", { name: "Save" }).props.accessibilityState).not.toMatchObject(
      { disabled: true },
    );
  });

  it("adds with web's labels, sending the typed values", async () => {
    const onSave = jest.fn();
    await draw({ ...budgetEntryFormStates.add, onSave });
    expect(screen.getByRole("header", { name: "Add to bills" })).toBeOnTheScreen();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/^Name/), "  Water  ");
    await user.type(screen.getByLabelText(/^Amount/), "32.50");
    await user.press(screen.getByRole("radio", { name: /Yearly/ }));
    await user.press(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({
      name: "Water",
      amount: 32.5,
      frequency: "annual",
      category: "bills",
      isEssential: true,
      dates: NO_BUDGET_DATES,
      paymentDay: null,
    });
  });

  it("sends a payment date, and drops it from a cost that cannot have one", async () => {
    const onSave = jest.fn();
    await draw({ ...budgetEntryFormStates.add, onSave });
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/^Name/), "Water");
    await user.type(screen.getByLabelText(/^Amount/), "32.50");
    await user.press(screen.getByTestId("budget-entry-form-payment-day"));
    await user.press(screen.getByRole("radio", { name: "Comes out on the 14th" }));
    await user.press(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ paymentDay: 14 }));
    await user.press(screen.getByRole("radio", { name: /Weekly/ }));
    expect(screen.queryByTestId("budget-entry-form-payment-day")).toBeNull();
    await user.press(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ paymentDay: null }));
  });

  it("a missing name or amount says what is needed and sends nothing", async () => {
    const onSave = jest.fn();
    await draw({ ...budgetEntryFormStates.add, onSave });
    // Nothing is said before a save is tried.
    expect(screen.queryByText("Enter a name")).toBeNull();
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Enter a name")).toBeOnTheScreen();
    expect(screen.getByText("Enter an amount")).toBeOnTheScreen();
    await user.type(screen.getByLabelText(/^Name/), "Water");
    await user.press(screen.getByRole("button", { name: "Save" }));
    expect(screen.queryByText("Enter a name")).toBeNull();
    expect(screen.getByText("Enter an amount")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("an amount at or over the backend's limit names the field and sends nothing; just below goes", async () => {
    // Device check: 99999999999999 sent nothing and said only "We could not add that entry".
    // The contract's Money is below 10 billion: 10,000,000,000 is on the limit, 9,999,999,999.99 under it.
    const onSave = jest.fn();
    const onTry = jest.fn();
    await draw({ ...budgetEntryFormStates.add, onSave, onTry, checkAmount: accountsCheck });
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/^Name/), "Water");
    const amount = screen.getByLabelText(/^Amount/);
    for (const typed of ["99999999999999", "10000000000"]) {
      await user.clear(amount);
      await user.type(amount, typed);
      await user.press(screen.getByRole("button", { name: "Save" }));
      expect(screen.getByText("Enter an amount below £10,000,000,000.")).toBeOnTheScreen();
    }
    expect(onSave).not.toHaveBeenCalled();
    await user.clear(amount);
    await user.type(amount, "9999999999.99");
    await user.press(screen.getByRole("button", { name: "Save" }));
    expect(screen.queryByText("Enter an amount below £10,000,000,000.")).toBeNull();
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ amount: 9_999_999_999.99 }));
    // Every press told the screen, so it can clear the last save's error first.
    expect(onTry).toHaveBeenCalledTimes(3);
  });

  it("a minus amount says it cannot be below £0, in the account forms' words, and the top says to fix", async () => {
    // Device re-check: "-5" said only "Enter an amount".
    const onSave = jest.fn();
    const onInvalid = jest.fn();
    await draw({ ...budgetEntryFormStates.add, onSave, onInvalid, checkAmount: accountsCheck });
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/^Name/), "Refund");
    await user.type(screen.getByLabelText(/^Amount/), "-5");
    await user.press(screen.getByRole("button", { name: "Save" }));
    expect(
      screen.getByText("This amount cannot be below £0. Enter it without a minus sign."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Enter an amount")).toBeNull();
    expect(
      screen.getByText("Some details need changing. Each one says what to change."),
    ).toBeOnTheScreen();
    expect(onInvalid).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("stops a new name at 64 characters", async () => {
    await draw(budgetEntryFormStates.add);
    expect(screen.getByLabelText(/^Name/)).toHaveProp("maxLength", 64);
  });

  it("keeps a longer name saved before the limit, and asks for a shorter one once it is changed", async () => {
    const onSave = jest.fn();
    const old = "x".repeat(80);
    await draw({
      ...budgetEntryFormStates.add,
      initial: { ...budgetEntryFormStates.add.initial, name: old, amount: 5 },
      onSave,
    });
    const name = screen.getByLabelText(/^Name/);
    expect(name).toHaveProp("maxLength", 80);
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: old }));
    onSave.mockClear();
    await user.clear(name);
    await user.type(name, "y".repeat(65));
    await user.press(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Use 64 characters or fewer")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("a name of spaces only is no name", async () => {
    const onSave = jest.fn();
    await draw({ ...budgetEntryFormStates.add, onSave });
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/^Name/), "   ");
    await user.type(screen.getByLabelText(/^Amount/), "10");
    await user.press(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Enter a name")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("edits: starts from the entry, changes the category and Essential, and offers Delete", async () => {
    const onSave = jest.fn();
    const onDelete = jest.fn();
    await draw({ ...budgetEntryFormStates.edit, onSave, onDelete });
    expect(screen.getByRole("header", { name: "Edit entry" })).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Name/).props.value).toBe("Energy");
    const user = userEvent.setup();
    await user.press(screen.getByRole("radio", { name: /Expenses/ }));
    await user.press(screen.getByRole("switch", { name: "Essential spending" }));
    await user.press(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({
      name: "Energy",
      amount: 80,
      frequency: "monthly",
      category: "expenses",
      isEssential: false,
      dates: NO_BUDGET_DATES,
      paymentDay: null,
    });
    await user.press(screen.getByRole("button", { name: "Delete entry" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("income has no Essential switch, and adding offers no Delete", async () => {
    await draw(budgetEntryFormStates.income);
    expect(screen.getByRole("header", { name: "Add income" })).toBeOnTheScreen();
    expect(screen.queryByRole("switch", { name: "Essential spending" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete entry" })).toBeNull();
  });

  it("while saving ignores presses", async () => {
    const onSave = jest.fn();
    const onCancel = jest.fn();
    await draw({ ...budgetEntryFormStates.saving, onSave, onCancel });
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Save" }));
    await user.press(screen.getByRole("button", { name: "Cancel" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });

  // The save sends what was there when Save was pressed and the sheet then closes, so a change made
  // while it saves was lost: the fields are locked until it ends (10 Dec 2026).
  it("while saving locks every field, so nothing changed then is lost", async () => {
    const onSave = jest.fn();
    await draw({ ...budgetEntryFormStates.saving, onSave });
    expect(screen.getByLabelText(/^Name/).props.editable).toBe(false);
    expect(screen.getByLabelText(/^Amount/).props.editable).toBe(false);
    const essential = screen.getByRole("switch", { name: "Essential spending" });
    expect(essential).toBeDisabled();
    expect(screen.getByRole("radio", { name: /Expenses/ })).toBeDisabled();
    const user = userEvent.setup();
    await user.press(essential);
    await user.press(screen.getByRole("radio", { name: /Expenses/ }));
    expect(essential).toBeChecked();
    expect(screen.getByRole("radio", { name: /Bills/ })).toBeChecked();
  });

  it("an amount typed before the dates are changed is the one in force, and both are saved", async () => {
    const onSave = jest.fn();
    const onStep = jest.fn();
    await draw({ ...budgetEntryFormStates.dated, onSave, onStep });
    const user = userEvent.setup();
    // £650 is the entry's own; £700 has counted since September.
    expect(amountBox().props.value).toBe("700");
    await user.clear(amountBox());
    await user.type(amountBox(), "705");
    await user.press(screen.getByRole("button", { name: "Change dates" }));
    expect(screen.getByRole("header", { name: "Dates for Nursery" })).toBeOnTheScreen();
    expect(screen.getByTestId("budget-entry-form-dates-form-change-0-amount").props.value).toBe(
      "705",
    );
    await user.press(screen.getByTestId("budget-entry-form-dates-form-change-1-remove"));
    await user.press(screen.getByRole("button", { name: "Use these dates" }));
    expect(onStep).toHaveBeenCalledTimes(2);
    expect(amountBox().props.value).toBe("705");
    await user.press(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 650,
        dates: {
          startMonth: null,
          endMonth: "2028-08",
          amountChanges: [{ month: "2026-09", amount: 705 }],
        },
      }),
    );
  });

  it("Cancel in the dates leaves the entry as it was", async () => {
    await draw(budgetEntryFormStates.dated);
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Change dates" }));
    await user.press(screen.getByTestId("budget-entry-form-dates-form-change-0-remove"));
    await user.press(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByLabelText(/^Amount/).props.value).toBe("700");
    expect(
      screen.getByText(/^Ends August 2028\. £700 a month from September 2026\./),
    ).toBeOnTheScreen();
  });

  it("taking the dates out keeps the amount in the box, and says they have gone", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    const onSave = jest.fn();
    await draw({ ...budgetEntryFormStates.dated, canSetDates: false, onSave });
    const user = userEvent.setup();
    await user.clear(amountBox());
    await user.type(amountBox(), "705");
    // The line below follows the box.
    expect(
      screen.getByText(/^Ends August 2028\. £705 a month from September 2026\./),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Remove dates" }));
    expect(announce).toHaveBeenLastCalledWith("Dates removed.");
    expect(amountBox().props.value).toBe("705");
    await user.press(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 705, dates: NO_BUDGET_DATES }),
    );
  });

  it("an amount it cannot read is said before the dates open, and is not lost", async () => {
    const onInvalid = jest.fn();
    await draw({
      ...budgetEntryFormStates.add,
      canSetDates: true,
      checkAmount: accountsCheck,
      onInvalid,
    });
    const user = userEvent.setup();
    await user.type(amountBox(), "-5");
    await user.press(screen.getByRole("button", { name: "Add dates" }));
    expect(screen.queryByTestId("budget-entry-form-dates-form")).toBeNull();
    expect(
      screen.getByText("This amount cannot be below £0. Enter it without a minus sign."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Enter a name")).toBeNull();
    expect(amountBox().props.value).toBe("-5");
    expect(onInvalid).toHaveBeenCalledTimes(1);
    // A blank one is not needed yet.
    await user.clear(amountBox());
    expect(screen.queryByTestId("budget-entry-form-fix")).toBeNull();
    await user.press(screen.getByRole("button", { name: "Add dates" }));
    expect(screen.getByTestId("budget-entry-form-dates-form")).toBeOnTheScreen();
  });

  it("gives the screen a way back from the dates, and says where it is", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    const onStep = jest.fn((_back: (() => void) | null) => undefined);
    await draw({ ...budgetEntryFormStates.dated, onStep });
    await userEvent.setup().press(screen.getByRole("button", { name: "Change dates" }));
    expect(announce).toHaveBeenLastCalledWith("Dates for Nursery");
    await act(async () => onStep.mock.calls[0]?.[0]?.());
    expect(amountBox().props.value).toBe("700");
    expect(announce).toHaveBeenLastCalledWith("Edit entry");
    expect(onStep).toHaveBeenLastCalledWith(null);
  });

  it("left open into the month of a change, still saves the amount as the one it showed", async () => {
    const onSave = jest.fn();
    const props = { ...budgetEntryFormStates.dated, onSave };
    const { rerender } = await draw(props);
    await rerender(
      <ThemeProvider scheme="light">
        <BudgetEntryForm {...props} month="2027-09" />
      </ThemeProvider>,
    );
    await userEvent.setup().press(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 650, dates: props.initial.dates }),
    );
  });

  describe("yearly and one-off entries", () => {
    it("offers Once only while the area is open, or on an entry that already is one", async () => {
      const { unmount } = await draw(budgetEntryFormStates.add);
      expect(screen.queryByRole("radio", { name: "Once" })).toBeNull();
      await unmount();
      await draw({ ...budgetEntryFormStates.oneOff, canSetBills: false });
      expect(screen.getByRole("radio", { name: "Once" }).props.accessibilityState).toMatchObject({
        checked: true,
      });
      expect(screen.queryByTestId("budget-entry-form-due")).toBeNull();
      expect(screen.getByTestId("budget-entry-form-once-text")).toHaveTextContent(/Due/);
    });

    it("counts a joint cost at the person's share, and refuses a total of £0", async () => {
      const onSave = jest.fn();
      const ownership = { ownership: "joint", sharePercent: 50 } as const;
      const { initial } = budgetEntryFormStates.oneOff;
      await draw({
        ...budgetEntryFormStates.oneOff,
        initial: {
          ...initial,
          amount: 1200,
          dates: { startMonth: "2027-01", endMonth: "2027-08", amountChanges: [] },
          ownership,
        },
        checkAmount: () => null,
        onSave,
      });
      // 1,200 / 8 / 2 = 75.
      expect(screen.getByTestId("budget-entry-form-once-preview")).toHaveTextContent(
        /^£75 a month/,
      );
      const user = userEvent.setup();
      await user.clear(screen.getByLabelText("Total"));
      await user.type(screen.getByLabelText("Total"), "0");
      await user.press(screen.getByRole("button", { name: "Save" }));
      expect(onSave).not.toHaveBeenCalled();
      expect(screen.getByText("Enter an amount more than £0.")).toBeOnTheScreen();
    });

    it("adds a cost set aside from this month, not essential until the person says so", async () => {
      const onSave = jest.fn();
      await draw({ ...budgetEntryFormStates.add, canSetBills: true, month: "2027-01", onSave });
      const user = userEvent.setup();
      await user.press(screen.getByRole("radio", { name: "Once" }));
      await user.type(screen.getByLabelText(/^Name/), "Boiler");
      await user.type(screen.getByLabelText("Total"), "2400");
      await user.press(screen.getByRole("button", { name: "Save" }));
      expect(screen.getByText("Choose a month.")).toBeOnTheScreen();
      expect(onSave).not.toHaveBeenCalled();
      await pick("due-month", "August");
      // January to August is 8 months: 2,400 / 8 = 300.
      expect(screen.getByTestId("budget-entry-form-once-preview")).toHaveTextContent(
        "£300 a month counts from January 2027 to August 2027.",
      );
      await user.press(screen.getByRole("button", { name: "Save" }));
      expect(onSave).toHaveBeenCalledWith({
        name: "Boiler",
        amount: 2400,
        frequency: "annual",
        oneOff: true,
        category: "bills",
        isEssential: false,
        dates: { startMonth: "2027-01", endMonth: "2027-08", amountChanges: [] },
        paymentDay: null,
      });
    });

    it("asks money in only for the month it arrives", async () => {
      const onSave = jest.fn();
      await draw({ ...budgetEntryFormStates.income, canSetBills: true, onSave });
      const user = userEvent.setup();
      await user.press(screen.getByRole("radio", { name: "Once" }));
      expect(screen.getByText("The amount you get after any tax.")).toBeOnTheScreen();
      expect(screen.queryByTestId("budget-entry-form-from")).toBeNull();
      await user.type(screen.getByLabelText(/^Name/), "Bonus");
      await user.type(screen.getByLabelText("Total"), "1500");
      await pick("due-month", "March");
      await user.press(screen.getByRole("button", { name: "Save" }));
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          dates: { startMonth: "2027-03", endMonth: "2027-03", amountChanges: [] },
        }),
      );
    });

    it("clears a one-off's months when it becomes monthly", async () => {
      const onSave = jest.fn();
      await draw({ ...budgetEntryFormStates.oneOff, onSave });
      const user = userEvent.setup();
      await user.press(screen.getByRole("radio", { name: "Monthly" }));
      await user.press(screen.getByRole("button", { name: "Save" }));
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          frequency: "monthly",
          oneOff: undefined,
          dates: NO_BUDGET_DATES,
        }),
      );
    });

    it("saves the months a yearly entry is paid in, and none once it is monthly", async () => {
      const onSave = jest.fn();
      await draw({ ...budgetEntryFormStates.yearly, onSave });
      const user = userEvent.setup();
      await user.press(screen.getByRole("checkbox", { name: "Paid in September" }));
      await user.press(screen.getByRole("button", { name: "Save" }));
      expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ dueMonths: [3, 9] }));
      await user.press(screen.getByRole("radio", { name: "Monthly" }));
      expect(screen.queryByRole("checkbox", { name: "Paid in March" })).toBeNull();
      await user.press(screen.getByRole("button", { name: "Save" }));
      expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ dueMonths: undefined }));
    });

    it("with the area closed, only says and removes the months already saved", async () => {
      const onSave = jest.fn();
      await draw({ ...budgetEntryFormStates.yearly, canSetBills: false, onSave });
      expect(screen.getByText("Paid in March.")).toBeOnTheScreen();
      const user = userEvent.setup();
      await user.press(screen.getByRole("button", { name: "Remove months" }));
      expect(screen.queryByText("Paid in March.")).toBeNull();
      await user.press(screen.getByRole("button", { name: "Save" }));
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ dueMonths: undefined }));
    });
  });

  it("shows what went wrong with the last save", async () => {
    await draw(budgetEntryFormStates.failed);
    expect(
      screen.getByText("We could not save your changes. Nothing has changed. Try again."),
    ).toBeOnTheScreen();
  });

  it.each(Object.entries(budgetEntryFormStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<BudgetEntryForm {...props} />);
  });
});
