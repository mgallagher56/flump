import { NO_BUDGET_DATES } from "@flump/finance-engine";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { EntryDates } from "./EntryDates";
import type { EntryDatesProps } from "./EntryDates";

const plain: EntryDatesProps["entry"] = { name: "Nursery", frequency: "monthly" };
const setup = (props: Partial<EntryDatesProps> = {}) => {
  const onSave = vi.fn<NonNullable<EntryDatesProps["onSave"]>>().mockResolvedValue(true);
  const view = render(
    <EntryDates
      canSetDates
      entry={plain}
      idPrefix="row"
      month="2026-12"
      onSave={onSave}
      {...props}
    />,
  );
  return { onSave, view };
};

function UnsavedRent({ calls, made }: { calls: Array<string>; made: Promise<void> }) {
  const [rowId, setRowId] = useState<string | null>(null);
  const save = async (day: number | null) => {
    calls.push(rowId ? `change ${rowId} to ${day}` : `make a row with ${day}`);
    if (!rowId) {
      await made;
      setRowId("rent");
    }
    return true;
  };
  return <EntryDates canSetDates entry={plain} idPrefix="row" month="2026-12" onSaveDay={save} />;
}

describe("EntryDates", () => {
  it("opens the entry's dates and saves them", async () => {
    const { onSave } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Add dates, Nursery" }));
    expect(screen.getByRole("dialog", { name: "Dates for Nursery" })).toBeDefined();
    fireEvent.change(screen.getByLabelText("Ends, month"), { target: { value: "08" } });
    fireEvent.click(screen.getByRole("button", { name: "Save dates" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(onSave).toHaveBeenCalledWith({ ...NO_BUDGET_DATES, endMonth: "2027-08" });
  });

  it("says the dates an entry has, and offers to change them", () => {
    setup({ entry: { ...plain, endMonth: "2027-08" } });
    expect(screen.getByText("Ends August 2027.")).toBeDefined();
    expect(screen.getByRole("button", { name: "Change dates, Nursery" })).toBeDefined();
  });

  it("with dates switched off, only says and removes the ones already saved", async () => {
    const { view, onSave } = setup({ canSetDates: false });
    expect(view.container.childElementCount).toBe(0);
    view.rerender(
      <EntryDates
        canSetDates={false}
        entry={{ ...plain, endMonth: "2027-08" }}
        idPrefix="row"
        month="2026-12"
        onSave={onSave}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove dates, Nursery" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(NO_BUDGET_DATES));
    expect(screen.queryByRole("dialog")).toBeNull();
    view.rerender(
      <EntryDates
        canSetDates={false}
        entry={plain}
        idPrefix="row"
        month="2026-12"
        onSave={onSave}
      />,
    );
    await waitFor(() => expect(document.activeElement?.textContent).toBe("Dates removed."));
  });

  it("opens the months of a yearly entry, beside its dates", async () => {
    const { onSave } = setup({
      canSetBills: true,
      entry: { ...plain, frequency: "annual", dueMonths: [3] },
    });
    expect(screen.getByText("Paid in March.")).toBeDefined();
    expect(screen.getByRole("button", { name: "Add dates, Nursery" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Change months, Nursery" }));
    fireEvent.click(screen.getByRole("button", { name: "June" }));
    fireEvent.click(screen.getByRole("button", { name: "Save months" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ dueMonths: [3, 6] }));
  });

  it("offers a one-off its own form only", async () => {
    const { onSave } = setup({
      canSetBills: true,
      entry: {
        name: "Boiler",
        frequency: "annual",
        amount: 2400,
        oneOff: true,
        startMonth: "2027-01",
        endMonth: "2027-08",
      },
    });
    expect(screen.getAllByRole("button")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Change, Boiler" }));
    fireEvent.change(screen.getByLabelText("Due, month"), { target: { value: "06" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 2400, startMonth: "2027-01", endMonth: "2027-06" }),
      ),
    );
  });

  it("with bills switched off, only says and removes the months already saved", async () => {
    const { onSave, view } = setup({ entry: { ...plain, frequency: "annual", dueMonths: [3] } });
    fireEvent.click(screen.getByRole("button", { name: "Remove months, Nursery" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ dueMonths: [] }));
    view.rerender(
      <EntryDates canSetDates entry={plain} idPrefix="row" month="2026-12" onSave={onSave} />,
    );
    await waitFor(() => expect(document.activeElement?.textContent).toBe("Months removed."));
  });

  it("offers nothing on a line Flump adds itself, and says when it gives way", () => {
    setup({ entry: { ...plain, endMonth: "2027-08" }, linked: true, onSave: undefined });
    expect(
      screen.getByText("Counts until August 2027, then your own entry takes over."),
    ).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("saves the day a cost comes out, and shows it while it is being saved", async () => {
    const { promise, resolve } = Promise.withResolvers<boolean>();
    const onSaveDay = vi.fn().mockReturnValue(promise);
    setup({ onSaveDay });
    const day = screen.getByRole("combobox", { name: "Payment date, Nursery" });
    expect(day).toHaveProperty("value", "");
    fireEvent.change(day, { target: { value: "14" } });
    expect(onSaveDay).toHaveBeenCalledWith(14);
    expect(day).toHaveProperty("value", "14");
    resolve(false);
    await waitFor(() => expect(day).toHaveProperty("value", ""));
  });

  it("sends quick choices one at a time, and only the last of those waiting", async () => {
    const first = Promise.withResolvers<boolean>();
    const onSaveDay = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValue(new Promise(() => {}));
    setup({ onSaveDay });
    const day = screen.getByRole("combobox");
    for (const value of ["1", "2", "3"]) {
      fireEvent.change(day, { target: { value } });
    }
    expect(onSaveDay.mock.calls).toEqual([[1]]);
    first.resolve(true);
    await waitFor(() => expect(onSaveDay.mock.calls).toEqual([[1], [3]]));
    expect(day).toHaveProperty("value", "3");
  });

  it("sends a waiting day to the row the first save made, never making a second", async () => {
    const calls: Array<string> = [];
    const made = Promise.withResolvers<void>();
    render(<UnsavedRent calls={calls} made={made.promise} />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "1" } });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "2" } });
    made.resolve();
    await waitFor(() => expect(calls).toEqual(["make a row with 1", "change rent to 2"]));
  });

  it("still sends a waiting day when the line goes away", async () => {
    const first = Promise.withResolvers<boolean>();
    const onSaveDay = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue(true);
    const { view } = setup({ onSaveDay });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "1" } });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "2" } });
    view.unmount();
    first.resolve(true);
    await waitFor(() => expect(onSaveDay.mock.calls).toEqual([[1], [2]]));
  });

  it("takes the day off, and says what the 31st means in a shorter month", () => {
    const onSaveDay = vi.fn().mockResolvedValue(true);
    setup({ entry: { ...plain, paymentDay: 31 }, onSaveDay });
    const hint = screen.getByText("In a shorter month this is the last day.");
    expect(screen.getByRole("combobox").getAttribute("aria-describedby")).toBe(hint.id);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "" } });
    expect(onSaveDay).toHaveBeenCalledWith(null);
  });

  it("offers no day on money in, a weekly cost or a yearly one with no months", () => {
    const onSaveDay = vi.fn();
    const entries: Array<EntryDatesProps["entry"]> = [
      { ...plain, isIncome: true },
      { ...plain, frequency: "weekly" },
      { ...plain, frequency: "annual" },
    ];
    for (const entry of entries) {
      const { view } = setup({ entry, onSaveDay });
      expect(screen.queryByRole("combobox")).toBeNull();
      view.unmount();
    }
    setup({ entry: { ...plain, frequency: "annual", dueMonths: [3] }, onSaveDay });
    expect(screen.getByRole("combobox")).toBeDefined();
  });
});
