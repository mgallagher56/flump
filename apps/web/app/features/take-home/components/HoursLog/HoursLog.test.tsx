import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { hoursLogSummaryText, hoursText } from "../../hoursLogCopy";
import { HoursLog } from "./HoursLog";
import type { HoursLogProps } from "./HoursLog";

const TODAY = "2026-12-18";

const twoWeeks = {
  entries: [
    {
      id: "a",
      periodStart: "2026-12-07",
      periodEnd: "2026-12-13",
      hours: 40.5,
      createdAt: "2026-12-14T09:00:00.000Z",
      updatedAt: "2026-12-14T09:00:00.000Z",
    },
    {
      id: "b",
      periodStart: "2026-11-01",
      periodEnd: "2026-11-30",
      hours: 120,
      createdAt: "2026-12-01T09:00:00.000Z",
      updatedAt: "2026-12-01T09:00:00.000Z",
    },
  ],
  loggedHoursAWeek: 30.25,
};

function setup(props: Partial<HoursLogProps> = {}) {
  const onAdd = vi.fn<HoursLogProps["onAdd"]>().mockResolvedValue(undefined);
  const onRemove = vi.fn<HoursLogProps["onRemove"]>().mockResolvedValue(undefined);
  render(
    <HoursLog
      list={{ entries: [], loggedHoursAWeek: null }}
      loadError={null}
      today={TODAY}
      usualHoursAWeek={20}
      onAdd={onAdd}
      onRemove={onRemove}
      {...props}
    />,
  );
  return { onAdd, onRemove };
}

const pickTab = (name: string) => {
  fireEvent.mouseDown(screen.getByRole("tab", { name }));
  fireEvent.click(screen.getByRole("tab", { name }));
};

const hoursInput = () => screen.getByLabelText<HTMLInputElement>(/Hours worked/);

describe("hoursLogSummaryText", () => {
  it("names the logged average, else the usual hours", () => {
    expect(hoursLogSummaryText(30.25, 20)).toBe(
      "Your pay is worked out from 30.25 hours a week, the average of the hours you logged.",
    );
    expect(hoursLogSummaryText(null, 37.5)).toBe(
      "Your pay is worked out from your usual 37.5 hours a week until you log some hours.",
    );
    expect(hoursLogSummaryText(null, null)).toBe("Log your hours to see your pay.");
  });

  it("says hour for one and hours for any other figure", () => {
    expect(hoursText(1)).toBe("1 hour");
    expect(hoursText(0)).toBe("0 hours");
    expect(hoursText(1.5)).toBe("1.5 hours");
  });
});

describe("HoursLog", () => {
  beforeEach(() => {
    // The calendar opens on today when no day is picked.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-18T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("logs a week: 7 days from the day picked", async () => {
    const { onAdd } = setup();
    fireEvent.click(screen.getByRole("button", { name: /^First day/ }));
    fireEvent.click(screen.getByRole("button", { name: "7 Dec 2026" }));
    fireEvent.change(hoursInput(), { target: { value: "37.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Log hours" }));
    await waitFor(() =>
      expect(onAdd).toHaveBeenCalledWith({
        periodStart: "2026-12-07",
        periodEnd: "2026-12-13",
        hours: 37.5,
      }),
    );
    // The form empties for the next week.
    await waitFor(() => expect(hoursInput().value).toBe(""));
  });

  it("logs a whole calendar month", async () => {
    const { onAdd } = setup();
    pickTab("A month");
    fireEvent.change(screen.getByLabelText("Month"), { target: { value: "2026-11-01" } });
    fireEvent.change(hoursInput(), { target: { value: "140" } });
    fireEvent.click(screen.getByRole("button", { name: "Log hours" }));
    await waitFor(() =>
      expect(onAdd).toHaveBeenCalledWith({
        periodStart: "2026-11-01",
        periodEnd: "2026-11-30",
        hours: 140,
      }),
    );
  });

  it("says the hours were logged once the save goes through, and moves focus to it", async () => {
    // Phone device check (20 Dec 2026): the form only emptied, where "Paid off by" says "Month saved.".
    setup();
    pickTab("A month");
    fireEvent.change(hoursInput(), { target: { value: "140" } });
    fireEvent.click(screen.getByRole("button", { name: "Log hours" }));
    const status = await screen.findByRole("status");
    expect(status.textContent).toBe("Hours logged.");
    await waitFor(() => expect(document.activeElement).toBe(status));
  });

  it("says nothing was logged when the save fails", async () => {
    const onAdd = vi.fn<HoursLogProps["onAdd"]>().mockRejectedValue(new Error("Not saved."));
    setup({ onAdd });
    pickTab("A month");
    fireEvent.change(hoursInput(), { target: { value: "140" } });
    fireEvent.click(screen.getByRole("button", { name: "Log hours" }));
    expect(await screen.findByText("Not saved.")).toBeDefined();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("offers the 12 months that have ended, not this one still under way", () => {
    setup();
    pickTab("A month");
    const options = Array.from(
      screen.getByLabelText<HTMLSelectElement>("Month").options,
      (o) => o.textContent,
    );
    expect(options).toHaveLength(12);
    expect(options[0]).toBe("November 2026");
    expect(options[11]).toBe("December 2025");
  });

  it("asks for the day and the hours before saving", async () => {
    const { onAdd } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Log hours" }));
    expect(await screen.findByText("Enter the first day of the week.")).toBeDefined();
    expect(screen.getByText("Enter hours worked.")).toBeDefined();
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("refuses more hours than a week holds: 7 x 24 = 168", async () => {
    const { onAdd } = setup();
    pickTab("A month");
    // November: 30 days x 24 = 720 hours at most.
    fireEvent.change(screen.getByLabelText("Month"), { target: { value: "2026-11-01" } });
    fireEvent.change(hoursInput(), { target: { value: "720.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Log hours" }));
    expect(await screen.findByText("Enter hours worked between 0 and 720.")).toBeDefined();
    expect(onAdd).not.toHaveBeenCalled();
    fireEvent.change(hoursInput(), { target: { value: "720" } });
    fireEvent.click(screen.getByRole("button", { name: "Log hours" }));
    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1));
  });

  it("shows why a save failed and keeps what was typed", async () => {
    const onAdd = vi
      .fn<HoursLogProps["onAdd"]>()
      .mockRejectedValue(new Error("These dates overlap hours you already logged."));
    setup({ onAdd });
    pickTab("A month");
    fireEvent.change(hoursInput(), { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "Log hours" }));
    expect(await screen.findByText("These dates overlap hours you already logged.")).toBeDefined();
    expect(hoursInput().value).toBe("100");
  });

  it("lists logged stretches and removes one", async () => {
    const { onRemove } = setup({ list: twoWeeks });
    expect(screen.getByTestId("hours-log-summary").textContent).toBe(
      "Your pay is worked out from 30.25 hours a week, the average of the hours you logged.",
    );
    fireEvent.click(screen.getByRole("button", { name: /Show logged hours/ }));
    expect(screen.getByText("7 Dec to 13 Dec 2026")).toBeDefined();
    expect(screen.getByText("40.5 hours")).toBeDefined();
    expect(screen.getByText("November 2026")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Remove hours for November 2026" }));
    // A confirm first: nothing is removed until it is accepted.
    const dialog = await screen.findByRole("alertdialog", {
      name: "Remove hours for November 2026?",
    });
    expect(onRemove).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove hours" }));
    await waitFor(() => expect(onRemove).toHaveBeenCalledWith("b"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    const removed = await screen.findByRole("status");
    expect(removed.textContent).toBe("Hours removed.");
    // The removed row's button went with it: focus lands on the words, not lost to the page.
    await waitFor(() => expect(document.activeElement).toBe(removed));
  });

  it("keeps the stretch when the remove is cancelled", async () => {
    const { onRemove } = setup({ list: twoWeeks });
    fireEvent.click(screen.getByRole("button", { name: /Show logged hours/ }));
    fireEvent.click(screen.getByRole("button", { name: "Remove hours for 7 Dec to 13 Dec 2026" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(onRemove).not.toHaveBeenCalled();
  });

  it("says in the confirm when a remove failed", async () => {
    const onRemove = vi
      .fn<HoursLogProps["onRemove"]>()
      .mockRejectedValue(new Error("Those hours were not removed. Try again."));
    setup({ list: twoWeeks, onRemove });
    fireEvent.click(screen.getByRole("button", { name: /Show logged hours/ }));
    fireEvent.click(screen.getByRole("button", { name: "Remove hours for November 2026" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove hours" }));
    expect(
      await within(dialog).findByText("Those hours were not removed. Try again."),
    ).toBeDefined();
  });

  it("says when the log did not load", () => {
    setup({ list: null, loadError: "Your logged hours did not load. Try again later." });
    expect(screen.getByText("Your logged hours did not load. Try again later.")).toBeDefined();
    expect(screen.queryByTestId("hours-log-summary")).toBeNull();
  });
});
