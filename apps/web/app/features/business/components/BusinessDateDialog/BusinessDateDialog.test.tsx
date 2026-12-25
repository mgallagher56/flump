import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { ACME, IDLE } from "../../business.fixtures";
import { BusinessDateDialog } from "./BusinessDateDialog";
import type { BusinessDateDialogProps } from "./BusinessDateDialog";

const show = (over: Partial<BusinessDateDialogProps> = {}) => {
  const onSave = vi.fn<BusinessDateDialogProps["onSave"]>();
  const at = (next: Partial<BusinessDateDialogProps>) => (
    <BusinessDateDialog
      open
      date="new"
      formKey="a"
      state={IDLE}
      onCancel={vi.fn<() => void>()}
      onDelete={vi.fn<() => void>()}
      onSave={onSave}
      {...over}
      {...next}
    />
  );
  const { rerender } = render(at({}));
  return {
    onSave,
    change: (date: BusinessDateDialogProps["date"]) => rerender(at({ date })),
    user: userEvent.setup(),
  };
};
const due = () => screen.getByLabelText(/^Date it is due/);
const repeats = () => screen.getByRole("combobox", { name: "Does it repeat?" });
const save = () => screen.getByRole("button", { name: "Save" });

describe("BusinessDateDialog", () => {
  it("needs a name and a full date, and never fills the date in", async () => {
    const { onSave, user } = show({
      starter: { name: "VAT Return", repeats: "quarterly", about: "" },
    });
    expect(due()).toHaveProperty("value", "");
    await user.click(save());
    expect(screen.getByText("Enter the full date it is due.")).toBeDefined();
    fireEvent.change(due(), { target: { value: "2027-02-07" } });
    await user.click(save());
    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      name: "VAT Return",
      dueOn: "2027-02-07",
      repeats: "quarterly",
      doneOn: null,
      notes: null,
    });
    cleanup();
    const empty = show();
    fireEvent.change(due(), { target: { value: "2027-02-07" } });
    await empty.user.click(save());
    expect(screen.getByText("Enter what is due.")).toBeDefined();
    expect(empty.onSave).not.toHaveBeenCalled();
  });

  it("puts a done one-off back when its done date is cleared", async () => {
    const { onSave, user } = show({ date: ACME.dates[2] });
    const done = screen.getByLabelText(/^Date it was done/);
    expect(done).toHaveProperty("value", "2026-10-28");
    fireEvent.change(done, { target: { value: "" } });
    await user.click(save());
    expect(onSave.mock.lastCall?.[0]).toMatchObject({ repeats: "never", doneOn: null });
  });

  it("drops a typed done day once the saved one changed somewhere else", async () => {
    const { onSave, change, user } = show({ date: ACME.dates[2] });
    fireEvent.change(screen.getByLabelText(/^Date it was done/), {
      target: { value: "2026-10-30" },
    });
    change({ ...ACME.dates[2], doneOn: null });
    expect(screen.queryByLabelText(/^Date it was done/)).toBeNull();
    await user.click(save());
    expect(onSave.mock.lastCall?.[0]).toMatchObject({ doneOn: null });
  });

  it("remembers when a repeating one was last done, but not once it no longer repeats", async () => {
    const { onSave, user } = show({ date: ACME.dates[1] });
    expect(screen.queryByLabelText(/^Date it was done/)).toBeNull();
    await user.click(save());
    expect(onSave.mock.lastCall?.[0]).toMatchObject({ repeats: "yearly", doneOn: "2026-01-02" });
    await user.selectOptions(repeats(), "Does not repeat");
    await user.click(save());
    expect(onSave.mock.lastCall?.[0]).toMatchObject({ repeats: "never", doneOn: null });
  });
});
