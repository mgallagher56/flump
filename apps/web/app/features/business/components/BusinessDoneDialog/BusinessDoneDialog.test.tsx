import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { ACME, IDLE, TODAY } from "../../business.fixtures";
import { BusinessDoneDialog } from "./BusinessDoneDialog";
import type { BusinessDoneDialogProps } from "./BusinessDoneDialog";

const show = (date: BusinessDoneDialogProps["date"]) => {
  const onSave = vi.fn<BusinessDoneDialogProps["onSave"]>();
  render(
    <BusinessDoneDialog
      open
      date={date}
      formKey="a"
      state={IDLE}
      today={TODAY}
      onCancel={vi.fn<() => void>()}
      onSave={onSave}
    />,
  );
  return { onSave, user: userEvent.setup() };
};
const save = () => screen.getByRole("button", { name: "Mark as done" });

describe("BusinessDoneDialog", () => {
  it("suggests the next date of one that repeats, and only takes a later one", async () => {
    const { onSave, user } = show(ACME.dates[0]);
    const next = screen.getByLabelText(/^Next date it is due/);
    expect(next).toHaveProperty("value", "2027-12-20");
    fireEvent.change(next, { target: { value: "2026-12-20" } });
    await user.click(save());
    expect(screen.getByText("Enter a date after 20 Dec 2026.")).toBeDefined();
    fireEvent.change(next, { target: { value: "" } });
    await user.click(save());
    expect(screen.getByText("Enter the full date it is next due.")).toBeDefined();
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.change(next, { target: { value: "2027-12-31" } });
    await user.click(save());
    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      name: "Company Tax Return",
      dueOn: "2027-12-31",
      repeats: "yearly",
      doneOn: TODAY,
      notes: null,
    });
  });

  it("asks a one-off only when it was done, and keeps the day it was due", async () => {
    const { onSave, user } = show({ ...ACME.dates[2], doneOn: null });
    expect(screen.queryByLabelText(/^Next date it is due/)).toBeNull();
    const done = screen.getByLabelText(/^Date it was done/);
    fireEvent.change(done, { target: { value: "" } });
    await user.click(save());
    expect(screen.getByText("Enter the full date it was done.")).toBeDefined();
    fireEvent.change(done, { target: { value: "2026-12-23" } });
    await user.click(save());
    expect(screen.getByText("Enter today's date or an earlier one.")).toBeDefined();
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.change(done, { target: { value: "2026-12-21" } });
    await user.click(save());
    expect(onSave.mock.lastCall?.[0]).toMatchObject({ dueOn: "2026-11-01", doneOn: "2026-12-21" });
  });
});
