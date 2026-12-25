import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { GoalForm } from "./GoalForm";
import type { GoalFormProps } from "./GoalForm";
import { goalFormStates } from "./GoalForm.states";

const draw = (props: GoalFormProps) =>
  render(
    <ThemeProvider scheme="light">
      <GoalForm {...props} />
    </ThemeProvider>,
  );

async function typeDate(user: ReturnType<typeof userEvent.setup>, d: string, m: string, y: string) {
  for (const [part, value] of [
    ["day", d],
    ["month", m],
    ["year", y],
  ] as const) {
    await user.clear(screen.getByTestId(`goal-form-date-${part}`));
    if (value !== "") {
      await user.type(screen.getByTestId(`goal-form-date-${part}`), value);
    }
  }
}

describe("GoalForm", () => {
  beforeEach(() => jest.useRealTimers());

  it("shows web's labels, and asks for the account with two or more", async () => {
    await draw(goalFormStates.create);
    expect(screen.getByRole("header", { name: "Add a goal" })).toBeOnTheScreen();
    expect(screen.getAllByText("What are you saving for?").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Amount").length).toBeGreaterThan(0);
    expect(screen.getAllByText("By when (optional)").length).toBeGreaterThan(0);
    expect(screen.getByTestId("goal-form-account")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Save goal" })).toBeOnTheScreen();
  });

  it("does not ask for the account when it is known", async () => {
    await draw(goalFormStates.createOnAccount);
    expect(screen.queryByTestId("goal-form-account")).toBeNull();
  });

  it("refuses an empty goal, says why on the field and sends nothing", async () => {
    const onSave = jest.fn();
    const onInvalid = jest.fn();
    await draw({ ...goalFormStates.createOnAccount, onSave, onInvalid });
    await userEvent.setup().press(screen.getByTestId("goal-form-save"));
    expect(screen.getByText("Enter what you are saving for or an amount.")).toBeOnTheScreen();
    expect(screen.getByTestId("goal-form-fix")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledTimes(1);
  });

  it("asks for the account when there are several and none is chosen", async () => {
    const onSave = jest.fn();
    await draw({ ...goalFormStates.create, onSave });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("goal-form-label"), "Holiday");
    await user.press(screen.getByTestId("goal-form-save"));
    expect(screen.getByText("Choose the account you are saving in.")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("sends a label alone, trimmed, with the known account", async () => {
    const onSave = jest.fn();
    await draw({ ...goalFormStates.createOnAccount, onSave });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("goal-form-label"), "  Holiday  ");
    await user.press(screen.getByTestId("goal-form-save"));
    expect(onSave).toHaveBeenCalledWith({
      accountId: "easy",
      label: "Holiday",
      targetAmount: null,
      targetDate: null,
    });
  });

  it("sends an amount alone, with no label", async () => {
    const onSave = jest.fn();
    await draw({ ...goalFormStates.createOnAccount, onSave });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("goal-form-amount"), "2500");
    await user.press(screen.getByTestId("goal-form-save"));
    expect(onSave).toHaveBeenCalledWith({
      accountId: "easy",
      label: null,
      targetAmount: 2500,
      targetDate: null,
    });
  });

  it("refuses a label over 120 characters, and takes one of exactly 120", async () => {
    const onSave = jest.fn();
    await draw({
      ...goalFormStates.change,
      initial: { ...goalFormStates.change.initial, label: "a".repeat(121) },
      onSave,
    });
    const user = userEvent.setup();
    await user.press(screen.getByTestId("goal-form-save"));
    expect(screen.getByText("Use 120 characters or fewer.")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    await user.clear(screen.getByTestId("goal-form-label"));
    await user.paste(screen.getByTestId("goal-form-label"), "b".repeat(120));
    await user.press(screen.getByTestId("goal-form-save"));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ label: "b".repeat(120) }));
  });

  it("uses the caller's amount check", async () => {
    const onSave = jest.fn();
    await draw({
      ...goalFormStates.change,
      checkAmount: () => "That amount is over the limit.",
      onSave,
    });
    await userEvent.setup().press(screen.getByTestId("goal-form-save"));
    expect(screen.getByText("That amount is over the limit.")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("a change keeps the saved date, and clearing the boxes sends no date", async () => {
    const onSave = jest.fn();
    await draw({ ...goalFormStates.change, onSave });
    const user = userEvent.setup();
    await user.press(screen.getByTestId("goal-form-save"));
    expect(onSave).toHaveBeenLastCalledWith({
      accountId: "easy",
      label: "Holiday",
      targetAmount: 3000,
      targetDate: "2027-08-01",
    });
    await typeDate(user, "", "", "");
    await user.press(screen.getByTestId("goal-form-save"));
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ targetDate: null }));
  });

  it("refuses date boxes that do not make a date", async () => {
    const onSave = jest.fn();
    await draw({ ...goalFormStates.change, onSave });
    const user = userEvent.setup();
    await typeDate(user, "31", "4", "2027");
    await user.press(screen.getByTestId("goal-form-save"));
    expect(screen.getByText("Enter a real date, such as 31 3 2027.")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("shows the save's error", async () => {
    await draw(goalFormStates.failed);
    expect(screen.getByTestId("goal-form-error")).toHaveTextContent(
      "We could not reach Flump. Check your connection and try again.",
    );
  });

  it("offline turns Save and Remove off", async () => {
    const onSave = jest.fn();
    await draw({ ...goalFormStates.offline, onSave });
    expect(screen.getByTestId("goal-form-offline")).toBeOnTheScreen();
    expect(screen.getByTestId("goal-form-remove")).toBeDisabled();
    await userEvent.setup().press(screen.getByTestId("goal-form-save"));
    expect(onSave).not.toHaveBeenCalled();
  });

  it("Remove and Cancel call their own handlers", async () => {
    const onRemove = jest.fn();
    const onCancel = jest.fn();
    await draw({ ...goalFormStates.change, onRemove, onCancel });
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Remove goal" }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    await user.press(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it.each(Object.entries(goalFormStates))("%s holds at double text size", async (_name, props) => {
    await expectHoldsAtDoubleText(<GoalForm {...props} />);
  });
});
