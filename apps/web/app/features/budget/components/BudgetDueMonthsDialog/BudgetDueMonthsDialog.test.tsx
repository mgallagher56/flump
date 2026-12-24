import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { BudgetDueMonthsDialog } from "./BudgetDueMonthsDialog";
import type { BudgetDueMonthsDialogProps } from "./BudgetDueMonthsDialog";

const setup = (props: Partial<BudgetDueMonthsDialogProps> = {}) => {
  const onSave = vi.fn<BudgetDueMonthsDialogProps["onSave"]>().mockResolvedValue(true);
  const onClose = vi.fn();
  const outerSubmit = vi.fn();
  render(
    <form onSubmit={outerSubmit}>
      <BudgetDueMonthsDialog
        entryName="Car insurance"
        initial={[9]}
        onClose={onClose}
        onSave={onSave}
        {...props}
      />
    </form>,
  );
  return { onSave, onClose, outerSubmit };
};

describe("BudgetDueMonthsDialog", () => {
  it("picks and unpicks months, and saves them in calendar order", async () => {
    const { onSave, onClose, outerSubmit } = setup();
    expect(screen.getByRole("dialog", { name: "When Car insurance is paid" })).toBeDefined();
    expect(screen.getAllByRole("button", { pressed: true })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "December" }));
    fireEvent.click(screen.getByRole("button", { name: "March" }));
    fireEvent.click(screen.getByRole("button", { name: "September" }));
    expect(screen.getByRole("button", { name: "March" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Save months" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onSave).toHaveBeenCalledWith([3, 12]);
    expect(outerSubmit).not.toHaveBeenCalled();
  });

  it("stays open when the save fails", async () => {
    const { onClose } = setup({ onSave: async () => false });
    fireEvent.click(screen.getByRole("button", { name: "Save months" }));
    expect(
      await screen.findByText("We could not save these months. Nothing has changed. Try again."),
    ).toBeDefined();
    expect(onClose).not.toHaveBeenCalled();
  });
});
