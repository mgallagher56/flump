import { fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { PHONE_TABS } from "../../copy/settings";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PhoneTabsSetting } from "./PhoneTabsSetting";
import type { PhoneTabsSettingProps } from "./PhoneTabsSetting";
import { phoneTabsSettingStates } from "./PhoneTabsSetting.states";

function renderSetting(over: Partial<PhoneTabsSettingProps> = {}) {
  const onChange = over.onChange ?? jest.fn();
  const ui = (
    <ThemeProvider scheme="light">
      <PhoneTabsSetting phoneTabs={null} enabledPages={[]} onChange={onChange} {...over} />
    </ThemeProvider>
  );
  return { onChange, ui };
}

/** The FormField around the nth tab's picker (2 to 4), label and hint included. */
const slot = (n: number) => within(screen.getByTestId(`settings-phone-tab-field-${n}`));

describe("PhoneTabsSetting", () => {
  it("shows Accounts, Budget and Pay by default with the reset button disabled", async () => {
    await render(renderSetting().ui);
    expect(screen.getByRole("button", { name: "Second tab, Accounts" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Third tab, Budget" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Fourth tab, Pay" })).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: PHONE_TABS.defaultButton }).props.accessibilityState,
    ).toMatchObject({ disabled: true });
    expect(screen.queryByText(PHONE_TABS.switchedOffNote)).toBeNull();
  });

  it("offers all nine pages with web's short labels and marks switched-off pages", async () => {
    await render(renderSetting().ui);
    const user = userEvent.setup();
    await user.press(screen.getByTestId("settings-phone-tab-2"));
    expect(screen.getByTestId("settings-phone-tab-2-sheet")).toBeOnTheScreen();
    const expectedLabels = [
      "Accounts",
      "Budget",
      "Pay",
      "Tax (switched off)",
      "Savings",
      "Pension",
      "Retirement",
      "Debt",
      "Mortgage",
    ];
    for (const label of expectedLabels) {
      expect(screen.getByRole("radio", { name: label })).toBeOnTheScreen();
    }
    // Work log is offered only to people who work for themselves.
    expect(screen.queryByRole("radio", { name: /^Work log/ })).toBeNull();
  });

  it("offers Work log to the self-employed and keeps it when already picked", async () => {
    await render(renderSetting(phoneTabsSettingStates.workLog).ui);
    expect(screen.getByRole("button", { name: "Second tab, Work log" })).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("settings-phone-tab-3"));
    expect(screen.getByRole("radio", { name: "Work log" })).toBeOnTheScreen();
    await screen.unmount();
    // Picked, then Self Assessment went off for an employed person: kept, marked switched off.
    await render(
      renderSetting({ phoneTabs: ["invoicing", "accounts", "budget"], enabledPages: [] }).ui,
    );
    expect(
      screen.getByRole("button", { name: "Second tab, Work log (switched off)" }),
    ).toBeOnTheScreen();
  });

  it("calls onChange with the updated three tabs when a new page is picked", async () => {
    const { onChange, ui } = renderSetting();
    await render(ui);
    const user = userEvent.setup();
    await user.press(screen.getByTestId("settings-phone-tab-3"));
    await user.press(screen.getByRole("radio", { name: "Savings" }));
    expect(onChange).toHaveBeenCalledWith(["accounts", "savings", "takeHome"]);
  });

  it("swaps when picking a page already shown in another slot", async () => {
    const { onChange, ui } = renderSetting({ phoneTabs: ["accounts", "budget", "takeHome"] });
    await render(ui);
    const user = userEvent.setup();
    await user.press(screen.getByTestId("settings-phone-tab-2"));
    await user.press(screen.getByRole("radio", { name: "Pay" }));
    expect(onChange).toHaveBeenCalledWith(["takeHome", "budget", "accounts"]);
  });

  it("calls onChange(null) when pressing Use the default tabs", async () => {
    const { onChange, ui } = renderSetting({ phoneTabs: ["debt", "pension", "mortgage"] });
    await render(ui);
    const reset = screen.getByRole("button", { name: PHONE_TABS.defaultButton });
    expect(reset.props.accessibilityState).toMatchObject({ disabled: false });
    await userEvent.setup().press(reset);
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("gives the switched-off note as the hint of the slot holding a switched-off page, and only that slot", async () => {
    await render(
      renderSetting({
        phoneTabs: ["accounts", "tax", "budget"],
        enabledPages: ["accounts", "budget"],
      }).ui,
    );
    expect(slot(3).getByText(PHONE_TABS.switchedOffNote)).toBeOnTheScreen();
    expect(slot(2).queryByText(PHONE_TABS.switchedOffNote)).toBeNull();
    expect(slot(4).queryByText(PHONE_TABS.switchedOffNote)).toBeNull();
    expect(screen.getAllByText(PHONE_TABS.switchedOffNote)).toHaveLength(1);
  });

  it("disables all controls when disabled or busy", async () => {
    for (const state of [{ disabled: true }, { busy: true }] as const) {
      const { onChange, ui } = renderSetting({
        phoneTabs: ["debt", "pension", "mortgage"],
        ...state,
      });
      await render(ui);
      for (const id of ["settings-phone-tab-2", "settings-phone-tab-3", "settings-phone-tab-4"]) {
        const control = screen.getByTestId(id);
        expect(control.props.accessibilityState).toMatchObject({ disabled: true });
        await fireEvent.press(control);
        expect(screen.queryByTestId(`${id}-sheet`)).toBeNull();
      }
      const reset = screen.getByTestId("settings-phone-tabs-default");
      expect(reset.props.accessibilityState).toMatchObject({ disabled: true });
      await fireEvent.press(reset);
      expect(onChange).not.toHaveBeenCalled();
    }
  });

  it.each(Object.entries(phoneTabsSettingStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<PhoneTabsSetting {...props} />);
    },
  );
});
