import { SELF_ASSESSMENT_DATES_HINT } from "@flump/copy/dateReminders";
import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { DateReminderRow } from "./DateReminderRow";
import type { DateReminderRowProps } from "./DateReminderRow";
import { dateReminderRowStates } from "./DateReminderRow.states";

async function show(state: DateReminderRowProps) {
  const onToggle = jest.fn();
  const onLead = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <DateReminderRow {...state} onToggle={onToggle} onLead={onLead} />
    </ThemeProvider>,
  );
  return { onToggle, onLead, user: userEvent.setup() };
}

describe("DateReminderRow", () => {
  beforeEach(() => jest.useRealTimers());

  it("off: the switch alone, and turning it on asks for on", async () => {
    const { onToggle, user } = await show(dateReminderRowStates.off);
    const toggle = screen.getByRole("switch", { name: "When a fixed mortgage rate ends" });
    expect(toggle.props.accessibilityState.checked).toBe(false);
    expect(screen.queryByText(/31 March 2027/)).toBeNull();
    await user.press(toggle);
    expect(onToggle.mock.calls).toEqual([[true]]);
  });

  it("on: names the date and the reminder's day, and the time before can be changed", async () => {
    const { onLead, onToggle, user } = await show(dateReminderRowStates.on);
    expect(screen.getByText("Ends 31 March 2027. Reminder on 28 February 2027.")).toBeOnTheScreen();
    await user.press(screen.getByTestId("settings-date-reminder-fixedRate-lead"));
    await user.press(screen.getByRole("radio", { name: "3 months before" }));
    expect(onLead.mock.calls).toEqual([["3m"]]);
    await user.press(screen.getByRole("switch"));
    expect(onToggle.mock.calls).toEqual([[false]]);
  });

  it("a reminder day gone by says so; a later date keeps its reminder", async () => {
    await show(dateReminderRowStates.passed);
    expect(
      screen.getByText("Ends 10 February 2027. The reminder day, 10 August 2026, has passed."),
    ).toBeOnTheScreen();
    expect(screen.getByText("Ends 1 September 2027. Reminder on 1 March 2027.")).toBeOnTheScreen();
  });

  it("on with no date saved: says so, with no time to choose", async () => {
    await show(dateReminderRowStates.noDate);
    expect(screen.getByTestId("settings-date-reminder-zeroPercent-none")).toHaveTextContent(
      "No end date ahead is saved. You can add one when you edit the card.",
    );
    expect(screen.queryByTestId("settings-date-reminder-zeroPercent-lead")).toBeNull();
  });

  it("Self Assessment: the hint says the dates are the same whether or not tax is due", async () => {
    await show(dateReminderRowStates.selfAssessment);
    expect(screen.getByRole("switch").props.accessibilityHint).toBe(SELF_ASSESSMENT_DATES_HINT);
    expect(
      screen.getByText("Payment date 31 January 2027. Reminder on 17 January 2027."),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Payment date 31 July 2027. Reminder on 17 July 2027."),
    ).toBeOnTheScreen();
  });

  it("saving: a press asks nothing", async () => {
    const { onToggle, user } = await show(dateReminderRowStates.saving);
    await user.press(screen.getByRole("switch"));
    expect(onToggle).not.toHaveBeenCalled();
  });

  it.each(Object.entries(dateReminderRowStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<DateReminderRow {...props} />);
  });
});
