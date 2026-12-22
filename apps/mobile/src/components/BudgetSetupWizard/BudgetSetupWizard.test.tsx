import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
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

  it("setup: the welcome, then the choice; adding puts in every common item with no amount", async () => {
    const { props, ui, onAddEntry } = setup();
    await render(ui(props));
    expect(screen.getByText("Set up your budget")).toBeOnTheScreen();
    expect(screen.getByText("Budget setup. Step 1 of 2")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Start with common entries")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Add common entries" }));
    expect(names(onAddEntry)).toEqual([
      "Rent / Mortgage",
      "Council Tax",
      "Gas & Electricity",
      "Water",
      "Broadband",
      "Groceries",
    ]);
    expect(onAddEntry.mock.calls.every(([e]) => e.amount === 0)).toBe(true);
    expect(props.onComplete).toHaveBeenCalledTimes(1);
  });

  it("every way on waits for a child cost on its way, so a failed one is seen", async () => {
    let finish: ((result: "failed") => void) | undefined;
    const { props, ui } = setup({
      onAddEntry: jest.fn(
        () =>
          new Promise<"failed">((resolve) => {
            finish = resolve;
          }),
      ),
    });
    await render(ui(props));
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));
    await fireEvent.press(screen.getByRole("button", { name: "Costs for children" }));
    await fireEvent.press(screen.getByRole("button", { name: "Add pocket money" }));
    for (const name of ["Start blank", "Add common entries", "Back to budget", "Back"]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
    }
    await act(async () => finish?.("failed"));
    expect(
      screen.getByText("We could not add that item. Nothing has changed. Try again."),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Start blank" })).toBeEnabled();
  });

  it("the housing item is linked to the known housing payment, named as the linked line", async () => {
    const { props, ui, onAddEntry } = setup({
      mode: "add",
      housingPayment: { kind: "rent", monthly: 1100, paymentEstimated: false },
    });
    await render(ui(props));
    await fireEvent.press(screen.getByRole("button", { name: "Add these items" }));
    expect(onAddEntry.mock.calls[0]?.[0]).toMatchObject({
      name: "Rent",
      linkKind: "housing",
      isEssential: true,
      amount: 0,
    });
  });

  it("Start blank adds nothing and goes on", async () => {
    const { props, ui } = setup();
    await render(ui(props));
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));
    await fireEvent.press(screen.getByRole("button", { name: "Start blank" }));
    expect(props.onAddEntry).not.toHaveBeenCalled();
    expect(props.onComplete).toHaveBeenCalledTimes(1);
  });

  it("add: lists what the budget has and adds only the missing items", async () => {
    const { props, ui, onAddEntry } = setup({ mode: "add", entries: states.addSome.entries });
    await render(ui(props));
    expect(screen.getByText("Groceries: already in your budget")).toBeOnTheScreen();
    expect(screen.queryByText("Set up your budget")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Add these items" }));
    expect(names(onAddEntry)).toEqual([
      "Rent / Mortgage",
      "Gas & Electricity",
      "Water",
      "Broadband",
    ]);
  });

  it("add with one missing says this item; with none, says so and offers no add", async () => {
    const one = setup({ mode: "add", entries: states.addOne.entries });
    const view = await render(one.ui(one.props));
    expect(screen.getByRole("button", { name: "Add this item" })).toBeOnTheScreen();
    const all = setup({ mode: "add", entries: states.allPresent.entries });
    await view.rerender(all.ui(all.props));
    expect(screen.getByText("Your budget already has all of these.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /^Add th/ })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));
    expect(all.props.onComplete).toHaveBeenCalledTimes(1);
  });

  it("a failed add says so, stays, and the retry reuses the same key for the same item", async () => {
    const onAddEntry = jest
      .fn()
      .mockResolvedValueOnce("saved")
      .mockResolvedValueOnce("failed")
      .mockResolvedValue("saved");
    const { props, ui } = setup({ mode: "add", onAddEntry });
    await render(ui(props));
    await fireEvent.press(screen.getByRole("button", { name: "Add these items" }));
    expect(
      screen.getByText("We could not add these items. Nothing has changed. Try again."),
    ).toBeOnTheScreen();
    expect(props.onComplete).not.toHaveBeenCalled();
    const firstCouncil = onAddEntry.mock.calls[1];
    await fireEvent.press(screen.getByRole("button", { name: "Add these items" }));
    const retryCouncil = onAddEntry.mock.calls.find(
      ([entry], i) => i > 1 && entry.name === "Council Tax",
    );
    expect(retryCouncil?.[1]).toBe(firstCouncil?.[1]);
    expect(props.onComplete).toHaveBeenCalledTimes(1);
  });

  it("an item kept on this phone (Flump could not be reached) counts as added and goes on", async () => {
    const onAddEntry = jest
      .fn<ReturnType<AddEntry>, Parameters<AddEntry>>()
      .mockResolvedValueOnce("kept")
      .mockResolvedValue("saved");
    const { props, ui } = setup({ mode: "add", onAddEntry });
    await render(ui(props));
    await fireEvent.press(screen.getByRole("button", { name: "Add these items" }));
    expect(
      screen.queryByText("We could not add these items. Nothing has changed. Try again."),
    ).toBeNull();
    // Every missing item is added once, the kept one not again.
    expect(new Set(names(onAddEntry)).size).toBe(onAddEntry.mock.calls.length);
    expect(onAddEntry.mock.calls.length).toBeGreaterThan(1);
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
    const { props, ui } = setup({ mode: "add", entries: states.addOne.entries, onAddEntry });
    await render(ui(props));
    const add = screen.getByTestId("budget-wizard-add");
    await doubleTap(add);
    expect(onAddEntry).toHaveBeenCalledTimes(1);
    await act(async () => release?.("saved"));
  });

  it("the new step is said without moving focus, never on first open", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    announce.mockClear();
    const { props, ui } = setup();
    await render(ui(props));
    expect(announce).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));
    expect(announce).toHaveBeenCalledWith("Step 2 of 2: Start with common entries");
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

  it.each(Object.entries(states))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<BudgetSetupWizard {...props} />);
  });

  it("outside the UK, neither names nor adds council tax", async () => {
    const { props, ui, onAddEntry } = setup({ ukRules: false });
    await render(ui(props));
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));
    expect(
      screen.getByText(
        "Rent or mortgage, gas and electricity, water, broadband and groceries, with the amounts left for you to fill in. You can change or remove each one in the next steps.",
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Add common entries" }));
    expect(names(onAddEntry)).toEqual([
      "Rent / Mortgage",
      "Gas & Electricity",
      "Water",
      "Broadband",
      "Groceries",
    ]);
  });
});
