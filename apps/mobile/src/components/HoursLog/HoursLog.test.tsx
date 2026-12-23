import { act, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo, Alert } from "react-native";
import type { AlertButton } from "react-native";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HoursLog } from "./HoursLog";
import type { HoursLogProps } from "./HoursLog";
import { hoursLogStates } from "./HoursLog.states";

const draw = (props: HoursLogProps) =>
  render(
    <ThemeProvider scheme="light">
      <HoursLog {...props} />
    </ThemeProvider>,
  );

const user = () => userEvent.setup();

/** The confirm the platform would show: its title and buttons. */
interface ShownAlert {
  title: string;
  buttons: Array<AlertButton>;
}

/** Catches the confirm the platform would show. */
function catchAlert() {
  const shown: ShownAlert = { title: "", buttons: [] };
  const spy = jest.spyOn(Alert, "alert").mockImplementation((title, _message, buttons) => {
    shown.title = title ?? "";
    shown.buttons = buttons ?? [];
  });
  return { shown, restore: () => spy.mockRestore() };
}

async function typeDay(day: string, month: string, year: string) {
  await user().type(screen.getByTestId("hours-log-day-day"), day);
  await user().type(screen.getByTestId("hours-log-day-month"), month);
  await user().type(screen.getByTestId("hours-log-day-year"), year);
}

describe("HoursLog", () => {
  it("names the usual hours until some are logged", async () => {
    await draw(hoursLogStates.nothingLogged);
    expect(
      screen.getByText(
        "Your pay is worked out from your usual 20 hours a week until you log some hours.",
      ),
    ).toBeOnTheScreen();
  });

  it("names the logged average once there is one", async () => {
    await draw(hoursLogStates.withLoggedHours);
    expect(
      screen.getByText(
        "Your pay is worked out from 30.25 hours a week, the average of the hours you logged.",
      ),
    ).toBeOnTheScreen();
  });

  it("logs a week: 7 days from the day typed", async () => {
    const onAdd = jest.fn().mockResolvedValue(undefined);
    await draw({ ...hoursLogStates.nothingLogged, onAdd });
    await typeDay("28", "11", "2026");
    await user().type(screen.getByLabelText("Hours worked"), "37.5");
    await user().press(screen.getByRole("button", { name: "Log hours" }));
    expect(onAdd).toHaveBeenCalledWith({
      periodStart: "2026-11-28",
      periodEnd: "2026-12-04",
      hours: 37.5,
    });
  });

  it("says the hours were logged once the save goes through, and reads it out", async () => {
    // Device check (20 Dec 2026): the form only emptied, where "Paid off by" says "Month saved.".
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    const onAdd = jest.fn().mockResolvedValue(undefined);
    await draw({ ...hoursLogStates.nothingLogged, onAdd });
    await user().press(screen.getByRole("radio", { name: /^A month/ }));
    await user().type(screen.getByLabelText("Hours worked"), "150");
    await user().press(screen.getByRole("button", { name: "Log hours" }));
    expect(screen.getByTestId("hours-log-toast")).toHaveTextContent("Hours logged.");
    expect(announce).toHaveBeenCalledWith("Hours logged.");
    announce.mockRestore();
  });

  it("says nothing was logged when the save fails", async () => {
    const onAdd = jest.fn().mockRejectedValue(new Error("Your hours were not saved. Try again."));
    await draw({ ...hoursLogStates.nothingLogged, onAdd });
    await user().press(screen.getByRole("radio", { name: /^A month/ }));
    await user().type(screen.getByLabelText("Hours worked"), "150");
    await user().press(screen.getByRole("button", { name: "Log hours" }));
    expect(screen.queryByTestId("hours-log-toast")).toBeNull();
  });

  it("refuses a week that has not ended yet (today is 18 Dec 2026)", async () => {
    const onAdd = jest.fn().mockResolvedValue(undefined);
    await draw({ ...hoursLogStates.nothingLogged, onAdd });
    // 13 Dec to 19 Dec: one day still to come.
    await typeDay("13", "12", "2026");
    await user().type(screen.getByLabelText("Hours worked"), "20");
    await user().press(screen.getByRole("button", { name: "Log hours" }));
    expect(
      screen.getByText("Pick a week that has ended. Log hours once the week is over."),
    ).toBeOnTheScreen();
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("logs a whole month, the last one that has ended by default", async () => {
    const onAdd = jest.fn().mockResolvedValue(undefined);
    await draw({ ...hoursLogStates.nothingLogged, onAdd });
    await user().press(screen.getByRole("radio", { name: /^A month/ }));
    await user().type(screen.getByLabelText("Hours worked"), "150");
    await user().press(screen.getByRole("button", { name: "Log hours" }));
    expect(onAdd).toHaveBeenCalledWith({
      periodStart: "2026-11-01",
      periodEnd: "2026-11-30",
      hours: 150,
    });
  });

  it("asks for the day and hours, and refuses more than the days hold (7 x 24 = 168)", async () => {
    const onAdd = jest.fn().mockResolvedValue(undefined);
    await draw({ ...hoursLogStates.nothingLogged, onAdd });
    await user().press(screen.getByRole("button", { name: "Log hours" }));
    expect(screen.getByText("Enter the first day of the week.")).toBeOnTheScreen();
    expect(screen.getByText("Enter hours worked.")).toBeOnTheScreen();
    await typeDay("7", "12", "2026");
    await user().type(screen.getByTestId("hours-log-hours"), "168.5");
    await user().press(screen.getByRole("button", { name: "Log hours" }));
    expect(screen.getByText("Enter hours worked between 0 and 168.")).toBeOnTheScreen();
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("shows why a save failed", async () => {
    const onAdd = jest
      .fn()
      .mockRejectedValue(new Error("These dates overlap hours you already logged."));
    await draw({ ...hoursLogStates.nothingLogged, onAdd });
    await user().press(screen.getByRole("radio", { name: /^A month/ }));
    await user().type(screen.getByLabelText("Hours worked"), "100");
    await user().press(screen.getByRole("button", { name: "Log hours" }));
    expect(screen.getByText("These dates overlap hours you already logged.")).toBeOnTheScreen();
  });

  it("lists logged stretches and removes one", async () => {
    const onRemove = jest.fn().mockResolvedValue(undefined);
    await draw({ ...hoursLogStates.withLoggedHours, onRemove });
    await user().press(screen.getByRole("button", { name: "Show logged hours" }));
    expect(screen.getByText("7 Dec to 13 Dec 2026")).toBeOnTheScreen();
    expect(screen.getByText("40.5 hours")).toBeOnTheScreen();
    const alert = catchAlert();
    await user().press(screen.getByRole("button", { name: "Remove hours for November 2026" }));
    // A confirm first: nothing is removed until it is accepted.
    expect(onRemove).not.toHaveBeenCalled();
    expect(alert.shown.title).toBe("Remove hours for November 2026?");
    await act(async () => {
      alert.shown.buttons.find((b) => b.text === "Remove hours")?.onPress?.();
    });
    expect(onRemove).toHaveBeenCalledWith("b");
    expect(screen.getByTestId("hours-log-toast")).toHaveTextContent("Hours removed.");
    alert.restore();
  });

  it("keeps the stretch when the remove is cancelled", async () => {
    const onRemove = jest.fn().mockResolvedValue(undefined);
    await draw({ ...hoursLogStates.withLoggedHours, onRemove });
    await user().press(screen.getByRole("button", { name: "Show logged hours" }));
    const alert = catchAlert();
    await user().press(screen.getByRole("button", { name: "Remove hours for November 2026" }));
    expect(alert.shown.buttons.map((b) => b.text)).toContain("Remove hours");
    await act(async () => {
      alert.shown.buttons.find((b) => b.style === "cancel")?.onPress?.();
    });
    expect(onRemove).not.toHaveBeenCalled();
    alert.restore();
  });

  it("offline, says logging needs a connection and sends nothing", async () => {
    const onAdd = jest.fn();
    await draw({ ...hoursLogStates.offline, onAdd });
    expect(screen.getByText("Logging hours needs a connection.")).toBeOnTheScreen();
    await user().press(screen.getByRole("radio", { name: /^A month/ }));
    await user().type(screen.getByLabelText("Hours worked"), "100");
    await user().press(screen.getByRole("button", { name: "Log hours" }));
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("says when the log did not load", async () => {
    await draw(hoursLogStates.loadFailed);
    expect(screen.getByText("Your logged hours did not load. Try again later.")).toBeOnTheScreen();
  });

  it.each([
    [1.4, "row"],
    [1.5, "column"],
  ])("at %s times text Remove and the dates are laid out: %s", async (scale, direction) => {
    await render(
      <ThemeProvider scheme="light" textScale={scale}>
        <HoursLog {...hoursLogStates.withLoggedHours} />
      </ThemeProvider>,
    );
    await user().press(screen.getByRole("button", { name: "Show logged hours" }));
    const row = screen.getByTestId("hours-log-entry-a");
    expect(viewStyle(row.props.style).flexDirection).toBe(direction);
  });
});
