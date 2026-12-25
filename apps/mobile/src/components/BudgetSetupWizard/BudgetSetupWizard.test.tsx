import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Alert } from "react-native";
import { doubleTap } from "../../testing/doubleTap";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BudgetSetupWizard } from "./BudgetSetupWizard";
import type { BudgetSetupWizardProps } from "./BudgetSetupWizard";
import { budgetSetupWizardStates as states } from "./BudgetSetupWizard.states";

type AddEntry = BudgetSetupWizardProps["onAddEntry"];

function ui(p: BudgetSetupWizardProps) {
  return (
    <ThemeProvider scheme="light">
      <BudgetSetupWizard {...p} />
    </ThemeProvider>
  );
}

function setup(over: Partial<BudgetSetupWizardProps> = {}) {
  let n = 0;
  const onAddEntry = jest.fn<ReturnType<AddEntry>, Parameters<AddEntry>>(async () => "saved");
  const props: BudgetSetupWizardProps = {
    ...states.setup,
    onAddEntry,
    onComplete: jest.fn(),
    onCancel: jest.fn(),
    makeKey: () => `key-${++n}`,
    ...over,
  };
  return { props, ui, onAddEntry };
}

const tick = async (...labels: Array<string>) => {
  for (const label of labels) {
    await fireEvent.press(screen.getByRole("checkbox", { name: label }));
  }
};
const openBills = () => fireEvent.press(screen.getByRole("button", { name: /^Bills/ }));
const FAILED = "Some items were not added. They are still ticked, so you can try again.";

const names = (fn: jest.Mock<ReturnType<AddEntry>, Parameters<AddEntry>>) =>
  fn.mock.calls.map(([entry]) => entry.name);

describe("BudgetSetupWizard", () => {
  it("keeps to web's 720 in the middle, so a wide page's steps stay one column", async () => {
    const { props, ui } = setup();
    await render(ui(props));
    expect(viewStyle(screen.getByTestId("budget-wizard").props.style)).toMatchObject({
      alignSelf: "center",
      width: "100%",
      maxWidth: 720,
    });
  });

  it("setup: the welcome, then the list; adds only what is ticked, with no amount", async () => {
    const { props, ui, onAddEntry } = setup();
    await render(ui(props));
    expect(screen.getByText("Set up your budget")).toBeOnTheScreen();
    expect(screen.getByText("Budget setup. Step 1 of 2")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("What do you pay for?")).toBeOnTheScreen();
    await openBills();
    await tick("Home insurance", "Water");
    await fireEvent.press(screen.getByRole("button", { name: "Add 2 items" }));
    expect(onAddEntry.mock.calls.map(([e]) => [e.name, e.amount, e.frequency])).toEqual([
      ["Home insurance", 0, "annual"],
      ["Water", 0, "monthly"],
    ]);
    expect(props.onComplete).toHaveBeenCalledTimes(1);
  });

  it("the housing item is linked to the known housing payment, named as the linked line", async () => {
    const { props, ui, onAddEntry } = setup({
      mode: "add",
      housingPayment: { kind: "rent", monthly: 1100, paymentEstimated: false },
    });
    await render(ui(props));
    await tick("Rent or mortgage");
    await fireEvent.press(screen.getByRole("button", { name: "Add 1 item" }));
    expect(onAddEntry.mock.calls[0]?.[0]).toMatchObject({
      name: "Rent",
      linkKind: "housing",
      isEssential: true,
      amount: 0,
    });
  });

  it("Next with nothing ticked adds nothing and goes on", async () => {
    const { props, ui } = setup();
    await render(ui(props));
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));
    expect(props.onAddEntry).not.toHaveBeenCalled();
    expect(props.onComplete).toHaveBeenCalledTimes(1);
  });

  it("add: says saved entries stay, and shows what the budget has as ticked and fixed", async () => {
    const { props, ui, onAddEntry } = setup({
      mode: "add",
      entries: [{ name: "Rent", category: "housing" }],
    });
    await render(ui(props));
    expect(screen.getByText(/Your saved entries stay as they are\./)).toBeOnTheScreen();
    expect(screen.queryByText("Set up your budget")).toBeNull();
    const rent = screen.getByRole("checkbox", { name: /^Rent or mortgage/ });
    expect(rent).toBeChecked();
    expect(rent).toBeDisabled();
    await fireEvent.press(screen.getByRole("button", { name: "Select all in Home" }));
    await fireEvent.press(screen.getByRole("button", { name: "Add 1 item" }));
    expect(names(onAddEntry)).toEqual(["Home insurance"]);
  });

  it("a failed add says so, keeps the ticks, and the retry reuses the same key", async () => {
    const onAddEntry = jest
      .fn<ReturnType<AddEntry>, Parameters<AddEntry>>()
      .mockResolvedValueOnce("saved")
      .mockResolvedValueOnce("failed")
      .mockResolvedValue("saved");
    const { props, ui } = setup({ mode: "add", onAddEntry });
    await render(ui(props));
    await tick("Rent or mortgage", "Home insurance");
    await fireEvent.press(screen.getByRole("button", { name: "Add 2 items" }));
    expect(screen.getByText(FAILED)).toBeOnTheScreen();
    expect(props.onComplete).not.toHaveBeenCalled();
    expect(screen.getByRole("checkbox", { name: "Home insurance" })).toBeChecked();
    await fireEvent.press(screen.getByRole("button", { name: "Add 2 items" }));
    const keys = onAddEntry.mock.calls
      .filter(([entry]) => entry.name === "Home insurance")
      .map(([, key]) => key);
    expect(keys).toHaveLength(2);
    expect(new Set(keys).size).toBe(1);
    expect(props.onComplete).toHaveBeenCalledTimes(1);
  });

  it("an item kept on this phone (Flump could not be reached) counts as added and goes on", async () => {
    const onAddEntry = jest
      .fn<ReturnType<AddEntry>, Parameters<AddEntry>>()
      .mockResolvedValueOnce("kept")
      .mockResolvedValue("saved");
    const { props, ui } = setup({ mode: "add", onAddEntry });
    await render(ui(props));
    await tick("Rent or mortgage", "Home insurance");
    await fireEvent.press(screen.getByRole("button", { name: "Add 2 items" }));
    expect(screen.queryByText(FAILED)).toBeNull();
    expect(names(onAddEntry)).toEqual(["Rent / Mortgage", "Home insurance"]);
    expect(props.onComplete).toHaveBeenCalledTimes(1);
  });

  it("a second tap while adding adds nothing twice", async () => {
    let release: ((v: "saved") => void) | undefined;
    const onAddEntry = jest.fn(
      () =>
        new Promise<"saved">((resolve) => {
          release = resolve;
        }),
    );
    const { props, ui } = setup({ mode: "add", onAddEntry });
    await render(ui(props));
    await tick("Home insurance");
    const add = screen.getByTestId("budget-wizard-add");
    await doubleTap(add);
    expect(onAddEntry).toHaveBeenCalledTimes(1);
    await act(async () => release?.("saved"));
  });

  it("nothing can be left or changed while the ticked costs are being added", async () => {
    let release: ((v: "saved") => void) | undefined;
    const onAddEntry = jest.fn(
      () =>
        new Promise<"saved">((resolve) => {
          release = resolve;
        }),
    );
    const { props, ui } = setup({ mode: "add", onAddEntry });
    await render(ui(props));
    await tick("Home insurance");
    await fireEvent.press(screen.getByTestId("budget-wizard-add"));
    expect(screen.getByRole("button", { name: "Back to budget" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Rent or mortgage" })).toBeDisabled();
    await act(async () => release?.("saved"));
    expect(props.onComplete).toHaveBeenCalledTimes(1);
  });

  it("adds what is typed but not put on the list, and asks before leaving it", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const { props, ui, onAddEntry } = setup({ mode: "add" });
    await render(ui(props));
    await fireEvent.press(screen.getByRole("button", { name: "Add something else" }));
    await fireEvent.changeText(screen.getByTestId("budget-wizard-picks-own-name"), "Cello hire");
    await fireEvent.press(screen.getByRole("button", { name: "Back to budget" }));
    expect(alert.mock.lastCall?.[0]).toBe("Leave without adding?");
    expect(props.onCancel).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Add 1 item" }));
    expect(names(onAddEntry)).toEqual(["Cello hire"]);
    alert.mockRestore();
  });

  it("each step asks the page to go to its top", async () => {
    const onStepShown = jest.fn();
    const { props, ui } = setup({ onStepShown });
    await render(ui(props));
    expect(onStepShown).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));
    expect(onStepShown).toHaveBeenCalledTimes(2);
  });

  it("the new step is said without moving focus, never on first open", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    announce.mockClear();
    const { props, ui } = setup();
    await render(ui(props));
    expect(announce).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));
    expect(announce).toHaveBeenCalledWith("Step 2 of 2: What do you pay for?");
    announce.mockRestore();
  });

  it("Cancel on the first step, Back after it", async () => {
    const { props, ui } = setup();
    await render(ui(props));
    await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByText("Set up your budget")).toBeOnTheScreen();
  });

  it("Back to budget leaves from the second step, where there is no Cancel", async () => {
    const { props, ui } = setup();
    await render(ui(props));
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Back to budget" }));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onComplete).not.toHaveBeenCalled();
  });

  it("leaving with something ticked asks first; Stay keeps the ticks", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const answer = (text: string) =>
      act(() => {
        alert.mock.lastCall?.[2]?.find((button) => button.text === text)?.onPress?.();
      });
    const { props, ui } = setup({ mode: "add" });
    await render(ui(props));
    await tick("Home insurance");
    await fireEvent.press(screen.getByRole("button", { name: "Back to budget" }));
    expect(alert.mock.lastCall?.[0]).toBe("Leave without adding?");
    expect(props.onCancel).not.toHaveBeenCalled();
    await answer("Stay");
    expect(screen.getByRole("checkbox", { name: "Home insurance" })).toBeChecked();
    await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
    await answer("Leave without adding");
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onAddEntry).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it.each(Object.entries(states))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<BudgetSetupWizard {...props} />);
  });

  it("outside the UK, neither names nor adds council tax", async () => {
    const { props, ui, onAddEntry } = setup({ ukRules: false, mode: "add" });
    await render(ui(props));
    await openBills();
    expect(screen.queryByRole("checkbox", { name: "Council tax" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Select all in Bills" }));
    await fireEvent.press(screen.getByRole("button", { name: "Add 5 items" }));
    expect(names(onAddEntry)).toEqual([
      "Gas & Electricity",
      "Water",
      "Broadband",
      "Mobile phone",
      "Streaming and subscriptions",
    ]);
  });
});
