import { NO_BUDGET_DATES } from "@flump/finance-engine";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { BudgetDatesDialog } from "./BudgetDatesDialog";
import type { BudgetDatesDialogProps } from "./BudgetDatesDialog";

const setup = (props: Partial<BudgetDatesDialogProps> = {}) => {
  const onSave = vi.fn<BudgetDatesDialogProps["onSave"]>().mockResolvedValue(true);
  const onClose = vi.fn();
  render(
    <BudgetDatesDialog
      allowChanges
      entryName="Nursery"
      initial={NO_BUDGET_DATES}
      today="2026-12"
      onClose={onClose}
      onSave={onSave}
      {...props}
    />,
  );
  return { onSave, onClose };
};
const choose = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save dates" }));
const addChange = () => fireEvent.click(screen.getByRole("button", { name: "Add a change" }));

describe("BudgetDatesDialog", () => {
  it("saves a first month, a last month and changes of amount, earliest first", async () => {
    const { onSave, onClose } = setup();
    // It is December 2026: January is next year's, December this year's.
    choose("Starts, month", "01");
    expect(screen.getByLabelText("Starts, year")).toHaveProperty("value", "2027");
    choose("Ends, month", "12");
    expect(screen.getByLabelText("Ends, year")).toHaveProperty("value", "2026");
    choose("Ends, year", "2028");
    addChange();
    choose("From, month", "09");
    fireEvent.change(screen.getByLabelText("New amount"), { target: { value: "700" } });
    addChange();
    fireEvent.change(screen.getAllByLabelText("From, month")[1], { target: { value: "04" } });
    fireEvent.change(screen.getAllByLabelText("New amount")[1], { target: { value: "650" } });
    save();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onSave).toHaveBeenCalledWith({
      startMonth: "2027-01",
      endMonth: "2028-12",
      amountChanges: [
        { month: "2027-04", amount: 650 },
        { month: "2027-09", amount: 700 },
      ],
    });
  });

  it("clears a month and its year together, and takes a change out", async () => {
    const { onSave } = setup({
      initial: {
        startMonth: "2025-03",
        endMonth: null,
        amountChanges: [{ month: "2026-04", amount: 90 }],
      },
    });
    expect(screen.getByLabelText("Starts, year")).toHaveProperty("value", "2025");
    choose("Starts, month", "");
    expect(screen.getByLabelText("Starts, year")).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "Remove this change" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Add a change" }));
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(NO_BUDGET_DATES));
  });

  it("says what is wrong beside the field it is about, and saves nothing", () => {
    const { onSave } = setup({
      initial: { startMonth: "2027-06", endMonth: "2027-05", amountChanges: [] },
    });
    save();
    expect(screen.getByRole("alert").textContent).toContain(
      "The last month must be the first month or later",
    );
    expect(screen.getByLabelText("Ends, month").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByLabelText("Starts, month").getAttribute("aria-invalid")).toBeNull();
    // Focus goes to it, and putting it right clears the message.
    expect(document.activeElement).toBe(screen.getByLabelText("Ends, month"));
    choose("Ends, year", "2028");
    expect(screen.queryByRole("alert")).toBeNull();

    // A change added since the last try is not told off before it is filled in.
    addChange();
    expect(screen.queryByRole("alert")).toBeNull();
    save();
    expect(document.activeElement).toBe(screen.getByLabelText("From, month"));
    expect(screen.getAllByRole("alert").map((alert) => alert.textContent)).toEqual([
      "Choose a month.",
      "Enter an amount.",
    ]);
    // The first month itself: the entry's own amount would never count.
    choose("From, month", "06");
    choose("From, year", "2027");
    // The month is still wrong, so it still says so while the amount is put right.
    fireEvent.change(screen.getByLabelText("New amount"), { target: { value: "10" } });
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    save();
    expect(screen.getByRole("alert").textContent).toContain(
      "This must be after the first month and no later than the last month",
    );
    choose("From, month", "07");
    addChange();
    const [, month] = screen.getAllByLabelText("From, month");
    fireEvent.change(month, { target: { value: "07" } });
    fireEvent.change(screen.getAllByLabelText("New amount")[1], { target: { value: "20" } });
    save();
    expect(screen.getByRole("alert").textContent).toContain(
      "There is already a change in this month",
    );
    expect(onSave).not.toHaveBeenCalled();
  });

  it("stays open with what was chosen when the save fails", async () => {
    const { onClose } = setup({ onSave: vi.fn().mockResolvedValue(false) });
    choose("Ends, month", "03");
    save();
    expect(await screen.findByText(/We could not save these dates/)).toBeDefined();
    expect(screen.getByLabelText("Ends, month")).toHaveProperty("value", "03");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("offers no change of amount on a line that reads a saved figure", () => {
    setup({ allowChanges: false });
    expect(screen.queryByRole("button", { name: "Add a change" })).toBeNull();
    expect(screen.getByText(/The amount comes from your saved details/)).toBeDefined();
  });
});
