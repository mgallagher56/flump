import { act, render, screen, userEvent } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { WorkTimerCard } from "./WorkTimerCard";
import type { WorkTimerCardProps } from "./WorkTimerCard";
import { workTimerCardStates } from "./WorkTimerCard.states";

async function renderCard(props: WorkTimerCardProps) {
  await render(
    <ThemeProvider scheme="light">
      <WorkTimerCard {...props} />
    </ThemeProvider>,
  );
}

describe("WorkTimerCard", () => {
  beforeEach(() => jest.useRealTimers());

  it("starts a new task with the saved default rate, sending no start time for now", async () => {
    const onStart = jest.fn();
    await renderCard({ ...workTimerCardStates.notRunning, onStart });
    const user = userEvent.setup();
    await user.press(screen.getByTestId("work-timer-start"));
    await user.type(screen.getByTestId("work-timer-description"), " Website copy ");
    await user.type(screen.getByTestId("work-timer-client"), "Acme");
    expect(screen.getByTestId("work-timer-rate").props.value).toBe("36");
    await user.press(screen.getByTestId("work-timer-confirm"));
    expect(onStart).toHaveBeenCalledWith({
      description: "Website copy",
      clientName: "Acme",
      hourlyRate: 36,
    });
  });

  it("shows the field line and sends nothing without a description", async () => {
    const onStart = jest.fn();
    await renderCard({ ...workTimerCardStates.notRunning, onStart });
    const user = userEvent.setup();
    await user.press(screen.getByTestId("work-timer-start"));
    await user.press(screen.getByTestId("work-timer-confirm"));
    expect(screen.getByText("Enter a work description.")).toBeOnTheScreen();
    expect(onStart).not.toHaveBeenCalled();
  });

  it("adds time to an unbilled entry, with no task fields", async () => {
    const onStart = jest.fn();
    await renderCard({ ...workTimerCardStates.notRunning, onStart });
    const user = userEvent.setup();
    await user.press(screen.getByTestId("work-timer-start"));
    await user.press(screen.getByTestId("work-timer-task-choice"));
    await user.press(
      screen.getByTestId("work-timer-task-choice-option-11111111-1111-4111-8111-111111111111"),
    );
    expect(screen.queryByTestId("work-timer-description")).toBeNull();
    await user.press(screen.getByTestId("work-timer-confirm"));
    expect(onStart).toHaveBeenCalledWith({
      workLogEntryId: "11111111-1111-4111-8111-111111111111",
    });
  });

  it("shows the running time from the start and ticks each second", async () => {
    jest.useFakeTimers({ now: new Date("2026-12-21T10:00:00.000Z") });
    await renderCard({ ...workTimerCardStates.running, now: () => new Date() });
    expect(screen.getByTestId("work-timer-elapsed")).toHaveTextContent("1:05:09");
    expect(screen.getByTestId("work-timer-task")).toHaveTextContent("Website copy for Acme Studio");
    expect(screen.getByText("Saves as a new work log entry.")).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(screen.getByTestId("work-timer-elapsed")).toHaveTextContent("1:05:11");
  });

  it("names the entry a timer adds to, and notes a long run", async () => {
    await renderCard(workTimerCardStates.addingToEntry);
    expect(screen.getByText("Adds to the entry from 20 Dec 2026.")).toBeOnTheScreen();
    expect(screen.queryByTestId("work-timer-long-run")).toBeNull();
  });

  it("notes a timer left on for over 10 hours", async () => {
    await renderCard(workTimerCardStates.runningLong);
    expect(screen.getByTestId("work-timer-long-run")).toBeOnTheScreen();
  });

  it("stops at once and discards only after the confirm", async () => {
    const onStop = jest.fn();
    const onDiscard = jest.fn();
    await renderCard({ ...workTimerCardStates.running, onStop, onDiscard });
    const user = userEvent.setup();
    await user.press(screen.getByTestId("work-timer-stop"));
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(onStop).toHaveBeenCalledWith(workTimerCardStates.running.timer?.id);
    await user.press(screen.getByTestId("work-timer-discard"));
    expect(onDiscard).not.toHaveBeenCalled();
  });

  it("offline, says the timer needs a connection and holds the buttons", async () => {
    const onStop = jest.fn();
    await renderCard({ ...workTimerCardStates.offline, onStop });
    expect(screen.getByTestId("work-timer-offline")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("work-timer-stop"));
    expect(onStop).not.toHaveBeenCalled();
  });

  it("shows a refusal line", async () => {
    await renderCard(workTimerCardStates.stoppedElsewhere);
    expect(screen.getByTestId("work-timer-error")).toHaveTextContent(
      "This timer was already stopped or discarded, perhaps on another device.",
    );
  });
});
