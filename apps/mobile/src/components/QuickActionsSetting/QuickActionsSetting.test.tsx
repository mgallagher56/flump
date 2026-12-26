import { QUICK_ACTIONS } from "@flump/copy/settings";
import { fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { QuickActionsSetting } from "./QuickActionsSetting";
import type { QuickActionsSettingProps } from "./QuickActionsSetting";
import { quickActionsSettingStates } from "./QuickActionsSetting.states";

function renderSetting(over: Partial<QuickActionsSettingProps> = {}) {
  const onChange = over.onChange ?? jest.fn();
  const ui = (
    <ThemeProvider scheme="light">
      <QuickActionsSetting quickActions={null} enabledPages={[]} onChange={onChange} {...over} />
    </ThemeProvider>
  );
  return { onChange, ui };
}

const slot = (n: number) => within(screen.getByTestId(`settings-quick-action-field-${n}`));

async function choose(slotNumber: number, optionName: string) {
  const user = userEvent.setup();
  await user.press(screen.getByTestId(`settings-quick-action-${slotNumber}`));
  await user.press(screen.getByRole("radio", { name: optionName }));
}

describe("QuickActionsSetting", () => {
  it("shows the three default actions and an empty fourth slot, with the reset disabled", async () => {
    await render(renderSetting().ui);
    expect(
      screen.getByRole("button", { name: "First action, Add a budget expense" }),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Second action, Add an account" })).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Third action, Start monthly check-in" }),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Fourth action, None" })).toBeOnTheScreen();
    expect(screen.getByText(QUICK_ACTIONS.choiceLine)).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Use the default actions" }).props.accessibilityState,
    ).toMatchObject({ disabled: true });
  });

  it("offers None and every action but Log work, with the contract's labels", async () => {
    await render(renderSetting().ui);
    await userEvent.setup().press(screen.getByTestId("settings-quick-action-1"));
    for (const label of [
      "None",
      "Add an account",
      "Add a budget expense",
      "Start monthly check-in",
      "Add a debt",
      "Add a pension pot",
      "Add a savings account",
    ]) {
      expect(screen.getByRole("radio", { name: label })).toBeOnTheScreen();
    }
    expect(screen.queryByRole("radio", { name: /^Log work/ })).toBeNull();
  });

  it("offers Log work with the invoicing switch on and to anyone who already picked it", async () => {
    await render(
      renderSetting({
        quickActions: ["logWork"],
        enabledPages: ["accounts", "budget", "debt", "savings", "pension", "mortgage", "invoicing"],
      }).ui,
    );
    expect(screen.getByRole("button", { name: "First action, Log work" })).toBeOnTheScreen();
    await render(renderSetting({ quickActions: ["logWork"], selfEmployed: true }).ui);
    // Picked, switch off (self-employed main work no longer decides it): kept, marked switched off.
    expect(
      screen.getByRole("button", { name: "First action, Log work (switched off)" }),
    ).toBeOnTheScreen();
    expect(slot(1).getByText(QUICK_ACTIONS.switchedOffNote)).toBeOnTheScreen();
  });

  it("marks an action whose page is switched off and notes it under its slot only", async () => {
    await render(
      renderSetting({
        quickActions: ["addDebt", "addAccount"],
        enabledPages: ["accounts", "budget"],
      }).ui,
    );
    expect(
      screen.getByRole("button", { name: "First action, Add a debt (switched off)" }),
    ).toBeOnTheScreen();
    expect(slot(1).getByText(QUICK_ACTIONS.switchedOffNote)).toBeOnTheScreen();
    expect(slot(2).queryByText(QUICK_ACTIONS.switchedOffNote)).toBeNull();
  });

  it("saves a new action in an empty slot after the others, in order", async () => {
    const { onChange, ui } = renderSetting();
    await render(ui);
    await choose(4, "Add a debt");
    expect(onChange).toHaveBeenCalledWith(["addExpense", "addAccount", "checkIn", "addDebt"]);
  });

  it("swaps an action already in another slot, so none repeats", async () => {
    const { onChange, ui } = renderSetting();
    await render(ui);
    await choose(1, "Start monthly check-in");
    expect(onChange).toHaveBeenCalledWith(["checkIn", "addAccount", "addExpense"]);
  });

  it("empties a slot with None and closes the gap", async () => {
    const { onChange, ui } = renderSetting();
    await render(ui);
    await choose(2, "None");
    expect(onChange).toHaveBeenCalledWith(["addExpense", "checkIn"]);
  });

  it("shows an empty pick as four empty slots, with the reset on", async () => {
    const { onChange, ui } = renderSetting({ quickActions: [] });
    await render(ui);
    for (const name of ["First", "Second", "Third", "Fourth"]) {
      expect(screen.getByRole("button", { name: `${name} action, None` })).toBeOnTheScreen();
    }
    await fireEvent.press(screen.getByTestId("settings-quick-actions-default"));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("ignores the reset while offline or saving", async () => {
    for (const over of [{ disabled: true }, { busy: true }]) {
      const { onChange, ui } = renderSetting({ quickActions: ["checkIn"], ...over });
      await render(ui);
      const reset = screen.getByTestId("settings-quick-actions-default");
      expect(reset.props.accessibilityState).toMatchObject({ disabled: true });
      await fireEvent.press(reset);
      expect(onChange).not.toHaveBeenCalled();
    }
  });

  it.each(Object.entries(quickActionsSettingStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<QuickActionsSetting {...props} />);
    },
  );
});

describe("QuickActionsSetting outside the UK", () => {
  it("offers no pension pot, even when one was saved", async () => {
    await render(renderSetting({ country: "IE", quickActions: ["addPensionPot", "checkIn"] }).ui);
    expect(
      screen.getByRole("button", { name: "First action, Start monthly check-in" }),
    ).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("settings-quick-action-1"));
    expect(screen.queryByRole("radio", { name: /pension/i })).toBeNull();
    expect(screen.getByRole("radio", { name: /debt/i })).toBeOnTheScreen();
  });
});
