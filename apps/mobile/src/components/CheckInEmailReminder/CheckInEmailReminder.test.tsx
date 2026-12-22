import { CHECK_IN_REMINDER_CONSENT } from "@flump/api-contract";
import { SAVE } from "@flump/copy/settings";
import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { CheckInEmailReminder } from "./CheckInEmailReminder";
import type { CheckInEmailReminderProps } from "./CheckInEmailReminder";
import { checkInEmailReminderStates } from "./CheckInEmailReminder.states";

async function show(props: Partial<CheckInEmailReminderProps> = {}) {
  const onChange = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <CheckInEmailReminder value={false} onChange={onChange} {...props} />
    </ThemeProvider>,
  );
  return onChange;
}

const toggle = () => screen.getByRole("switch", { name: CHECK_IN_REMINDER_CONSENT.label });

describe("CheckInEmailReminder (E30 PR3)", () => {
  beforeEach(() => jest.useRealTimers());

  it("off: named by the consent wording, its hint says no figures; turning it on asks for true", async () => {
    const onChange = await show();
    expect(toggle().props.accessibilityState.checked).toBe(false);
    expect(toggle().props.accessibilityHint).toBe(CHECK_IN_REMINDER_CONSENT.hint);
    expect(screen.queryByTestId("settings-check-in-email-reminder-error")).toBeNull();
    await userEvent.setup().press(toggle());
    expect(onChange.mock.calls).toEqual([[true]]);
  });

  it("on: turning it off asks for false", async () => {
    const onChange = await show({ value: true });
    expect(toggle().props.accessibilityState.checked).toBe(true);
    await userEvent.setup().press(toggle());
    expect(onChange.mock.calls).toEqual([[false]]);
  });

  it("saving: announced busy and a press asks nothing", async () => {
    const onChange = await show({ busy: true });
    expect(toggle().props.accessibilityState.busy).toBe(true);
    await userEvent.setup().press(toggle());
    expect(onChange).not.toHaveBeenCalled();
  });

  it("offline: disabled and a press asks nothing", async () => {
    const onChange = await show({ value: true, disabled: true });
    expect(toggle().props.accessibilityState.disabled).toBe(true);
    await userEvent.setup().press(toggle());
    expect(onChange).not.toHaveBeenCalled();
  });

  it("a failed change says so under the switch", async () => {
    await show({ failed: true });
    expect(screen.getByTestId("settings-check-in-email-reminder-error")).toHaveTextContent(
      SAVE.failed,
    );
  });

  it.each(Object.entries(checkInEmailReminderStates))(
    "%s holds at 200%% text",
    async (_n, props) => {
      await expectHoldsAtDoubleText(<CheckInEmailReminder {...props} />);
    },
  );
});
