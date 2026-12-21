import type { WorkTimerDto } from "@flump/api-contract";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { WorkTimerCard } from "./WorkTimerCard";
import type { WorkTimerCardProps } from "./WorkTimerCard";

const NOW = new Date("2026-12-21T10:00:00.000Z");
const ENTRY = {
  id: "11111111-1111-4111-8111-111111111111",
  date: "2026-12-20",
  description: "Logo design",
  clientName: "Acme",
};
const RUNNING: WorkTimerDto = {
  id: "22222222-2222-4222-8222-222222222222",
  // 1 h 5 m 9 s before NOW
  startedAt: "2026-12-21T08:54:51.000Z",
  description: "Website copy",
  clientName: "Acme",
  hourlyRate: 36,
  workLogEntryId: null,
  createdAt: "2026-12-21T08:54:51.000Z",
  updatedAt: "2026-12-21T08:54:51.000Z",
};

function renderCard(overrides: Partial<WorkTimerCardProps> = {}) {
  const props: WorkTimerCardProps = {
    timer: null,
    entries: [ENTRY],
    defaultRateText: "36",
    now: () => new Date(Date.now()),
    onStart: vi.fn(),
    onStop: vi.fn(),
    onDiscard: vi.fn(),
    ...overrides,
  };
  render(<WorkTimerCard {...props} />);
  return props;
}

const openStart = () => {
  fireEvent.click(screen.getByRole("button", { name: "Start timer" }));
  return screen.getByRole("dialog", { name: "Start a timer" });
};

describe("WorkTimerCard", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts a new task with the default rate, sending no start time for now", () => {
    const { onStart } = renderCard();
    const dialog = openStart();
    fireEvent.change(within(dialog).getByLabelText(/What are you working on/), {
      target: { value: " Website copy " },
    });
    fireEvent.change(within(dialog).getByLabelText("Client (optional)"), {
      target: { value: "Acme" },
    });
    expect(within(dialog).getByLabelText(/Hourly rate/)).toHaveProperty("value", "36");
    fireEvent.click(within(dialog).getByRole("button", { name: "Start timer" }));
    expect(onStart).toHaveBeenCalledWith({
      description: "Website copy",
      clientName: "Acme",
      hourlyRate: 36,
    });
  });

  it("shows the field line and sends nothing without a description", () => {
    const { onStart } = renderCard();
    const dialog = openStart();
    fireEvent.click(within(dialog).getByRole("button", { name: "Start timer" }));
    expect(within(dialog).getByText("Enter a work description.")).toBeTruthy();
    expect(onStart).not.toHaveBeenCalled();
  });

  it("adds time to an unbilled entry, started 15 minutes ago", () => {
    const { onStart } = renderCard();
    const dialog = openStart();
    const choice = within(dialog).getByLabelText("Time for");
    expect(
      within(choice).getByRole("option", { name: "Logo design, Acme (20 Dec 2026)" }),
    ).toBeTruthy();
    fireEvent.change(choice, { target: { value: ENTRY.id } });
    expect(within(dialog).queryByLabelText(/What are you working on/)).toBeNull();
    fireEvent.change(within(dialog).getByLabelText("Started"), { target: { value: "15" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Start timer" }));
    // The server counts the 15 minutes back from its own clock.
    expect(onStart).toHaveBeenCalledWith({ workLogEntryId: ENTRY.id, startedMinutesAgo: 15 });
  });

  it("offers no entry choice when nothing is unbilled", () => {
    renderCard({ entries: [] });
    const dialog = openStart();
    expect(within(dialog).queryByLabelText("Time for")).toBeNull();
  });

  it("shows the running time from the start and ticks each second", () => {
    renderCard({ timer: RUNNING });
    expect(screen.getByRole("timer").textContent).toBe("1:05:09");
    expect(screen.getByTestId("work-timer-task").textContent).toBe("Website copy for Acme");
    expect(screen.getByText("Saves as a new work log entry.")).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByRole("timer").textContent).toBe("1:05:11");
    expect(screen.queryByRole("button", { name: "Start timer" })).toBeNull();
  });

  it("names the entry a running timer adds to", () => {
    renderCard({ timer: { ...RUNNING, workLogEntryId: ENTRY.id } });
    expect(screen.getByText("Adds to the entry from 20 Dec 2026.")).toBeTruthy();
  });

  it("asks whether a timer was left on after 10 hours, and not before", () => {
    const tenHoursBefore = new Date(NOW.getTime() - 10 * 3_600_000).toISOString();
    renderCard({ timer: { ...RUNNING, startedAt: tenHoursBefore } });
    expect(screen.queryByTestId("work-timer-long-run")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId("work-timer-long-run").textContent).toContain(
      "running for over 10 hours",
    );
  });

  it("stops at once, and discards only after the confirm", () => {
    const { onStop, onDiscard } = renderCard({ timer: RUNNING });
    fireEvent.click(screen.getByRole("button", { name: "Stop and save" }));
    expect(onStop).toHaveBeenCalledExactlyOnceWith(RUNNING.id);
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(onDiscard).not.toHaveBeenCalled();
    const confirm = screen.getByRole("alertdialog", { name: "Discard this timer?" });
    fireEvent.click(within(confirm).getByRole("button", { name: "Discard timer" }));
    expect(onDiscard).toHaveBeenCalledExactlyOnceWith(RUNNING.id);
  });

  it("moves focus to the heading when the timer starts and when it stops", () => {
    const props: WorkTimerCardProps = {
      timer: null,
      entries: [ENTRY],
      defaultRateText: "36",
      now: () => new Date(Date.now()),
      onStart: vi.fn(),
      onStop: vi.fn(),
      onDiscard: vi.fn(),
    };
    const { rerender } = render(<WorkTimerCard {...props} />);
    expect(document.activeElement).toBe(document.body);
    rerender(<WorkTimerCard {...props} timer={RUNNING} />);
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Timer running" }));
    rerender(<WorkTimerCard {...props} timer={null} />);
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Timer" }));
  });

  it("holds the buttons while a write is on its way", () => {
    renderCard({ timer: RUNNING, pending: true });
    expect(screen.getByRole("button", { name: "Stop and save" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Discard" })).toHaveProperty("disabled", true);
  });

  it("shows the saved line once the timer has stopped", () => {
    renderCard({ savedLine: "Saved 1.25 hours to Website copy." });
    expect(screen.getByTestId("work-timer-saved").textContent).toBe(
      "Saved 1.25 hours to Website copy.",
    );
  });
});
