import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { BudgetOneOffDialog } from "./BudgetOneOffDialog";
import type { BudgetOneOffDialogProps } from "./BudgetOneOffDialog";

const setup = (props: Partial<BudgetOneOffDialogProps> = {}) => {
  const onSave = vi.fn<BudgetOneOffDialogProps["onSave"]>().mockResolvedValue(true);
  const onClose = vi.fn();
  const outerSubmit = vi.fn();
  render(
    <form onSubmit={outerSubmit}>
      <BudgetOneOffDialog
        entryName="Boiler"
        initial={{ amount: 2400, dueMonth: null, fromMonth: "2027-01" }}
        isIncome={false}
        today="2027-01"
        onClose={onClose}
        onSave={onSave}
        {...props}
      />
    </form>,
  );
  return { onSave, onClose, outerSubmit };
};
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));

describe("BudgetOneOffDialog", () => {
  it("saves a cost set aside from one month to the month it is due", async () => {
    const { onSave, onClose, outerSubmit } = setup();
    fireEvent.change(screen.getByLabelText("Due, month"), { target: { value: "08" } });
    // January to August is 8 months: 2,400 / 8 = 300.
    expect(screen.getByTestId("budget-one-off-preview").textContent).toBe(
      "£300 a month counts from January 2027 to August 2027.",
    );
    save();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onSave).toHaveBeenCalledWith({
      amount: 2400,
      frequency: "annual",
      dueMonths: [],
      oneOff: true,
      startMonth: "2027-01",
      endMonth: "2027-08",
      amountChanges: [],
    });
    expect(outerSubmit).not.toHaveBeenCalled();
  });

  it("says what counts at the person's share of a joint cost", () => {
    setup({
      initial: { amount: 1200, dueMonth: "2027-08", fromMonth: "2027-01" },
      share: { ownership: "joint", sharePercent: 50 },
    });
    // 1,200 / 8 / 2 = 75.
    expect(screen.getByTestId("budget-one-off-preview").textContent).toContain("£75 a month");
  });

  it("asks money in only for its amount after tax and the month it arrives", async () => {
    const { onSave } = setup({ isIncome: true, entryName: "Bonus" });
    expect(screen.getByRole("dialog", { name: "Bonus, once" })).toBeDefined();
    expect(screen.getByText("The amount you get, after any tax.")).toBeDefined();
    expect(screen.queryByLabelText("Set aside from, month")).toBeNull();
    fireEvent.change(screen.getByLabelText("Arrives, month"), { target: { value: "03" } });
    save();
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ startMonth: "2027-03", endMonth: "2027-03" }),
      ),
    );
  });

  it("says what is missing, and moves to the first field that is", async () => {
    const { onSave } = setup({ initial: { amount: null, dueMonth: null, fromMonth: "2027-01" } });
    save();
    expect(await screen.findByText("Enter an amount more than £0.")).toBeDefined();
    expect(screen.getByText("Choose a month.")).toBeDefined();
    expect(document.activeElement).toBe(screen.getByLabelText("Total"));
    expect(onSave).not.toHaveBeenCalled();
  });

  it("refuses to start setting aside after it is due", async () => {
    setup({ initial: { amount: 100, dueMonth: "2027-02", fromMonth: "2027-05" } });
    save();
    expect(await screen.findByText("This must be the month it is due or earlier.")).toBeDefined();
  });

  it("stays open when the save fails", async () => {
    const { onClose } = setup({
      initial: { amount: 100, dueMonth: "2027-02", fromMonth: "2027-01" },
      onSave: async () => false,
    });
    save();
    expect(
      await screen.findByText("We could not save this. Nothing has changed. Try again."),
    ).toBeDefined();
    expect(onClose).not.toHaveBeenCalled();
  });
});
