import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { NO_BUDGET_DATES } from "../BudgetDatesDialog/BudgetDatesDialog";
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

  it("offers nothing on a line Flump adds itself, and says when it gives way", () => {
    setup({ entry: { ...plain, endMonth: "2027-08" }, linked: true, onSave: undefined });
    expect(
      screen.getByText("Counts until August 2027, then your own entry takes over."),
    ).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
