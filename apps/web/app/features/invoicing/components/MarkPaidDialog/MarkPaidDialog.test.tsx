import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { MarkPaidDialog } from "./MarkPaidDialog";

const invoice = { invoiceNumber: "INV-0007", issueDate: "2026-03-30" };

function renderDialog(overrides: Partial<Parameters<typeof MarkPaidDialog>[0]> = {}) {
  const onCancel = vi.fn();
  const onConfirm = vi.fn();
  render(
    <MarkPaidDialog
      open
      invoice={invoice}
      todayIso="2026-04-10"
      onCancel={onCancel}
      onConfirm={onConfirm}
      {...overrides}
    />,
  );
  const dialog = screen.getByRole("dialog", { name: "Mark INV-0007 as paid?" });
  return { dialog, onCancel, onConfirm, field: within(dialog).getByLabelText("Paid date") };
}

describe("MarkPaidDialog", () => {
  it("shows the ruled copy and starts on today", () => {
    const { dialog, field } = renderDialog();
    expect(
      within(dialog).getByText(
        "This cannot be undone, and the paid date cannot be changed afterwards.",
      ),
    ).toBeTruthy();
    expect(within(dialog).getByText("The date the money reached you.")).toBeTruthy();
    expect(field).toHaveProperty("value", "2026-04-10");
    expect(field.getAttribute("min")).toBe("2026-03-30");
    expect(field.getAttribute("max")).toBe("2026-04-10");
    expect(screen.getByTestId("mark-paid-tax-year").textContent).toBe(
      "It will count as paid in the 2026/27 tax year.",
    );
  });

  it("moves the tax year line across 5 and 6 April", () => {
    const { field } = renderDialog();
    fireEvent.change(field, { target: { value: "2026-04-05" } });
    expect(screen.getByTestId("mark-paid-tax-year").textContent).toBe(
      "It will count as paid in the 2025/26 tax year.",
    );
    fireEvent.change(field, { target: { value: "2026-04-06" } });
    expect(screen.getByTestId("mark-paid-tax-year").textContent).toBe(
      "It will count as paid in the 2026/27 tax year.",
    );
  });

  it("shows the field line and sends nothing for a date after today", () => {
    const { dialog, field, onConfirm } = renderDialog();
    fireEvent.change(field, { target: { value: "2026-04-11" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark as paid" }));
    expect(within(dialog).getByText("The paid date cannot be after today.")).toBeTruthy();
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("shows the field line only on a submit, and clears it on the next edit", () => {
    const { dialog, field } = renderDialog();
    fireEvent.change(field, { target: { value: "2026-04-11" } });
    expect(within(dialog).queryByText("The paid date cannot be after today.")).toBeNull();
    expect(field.getAttribute("aria-invalid")).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark as paid" }));
    expect(within(dialog).getByText("The paid date cannot be after today.")).toBeTruthy();
    fireEvent.change(field, { target: { value: "2026-03-29" } });
    expect(within(dialog).queryByText("The paid date cannot be after today.")).toBeNull();
    expect(
      within(dialog).queryByText("The paid date cannot be before the issue date, 30 Mar 2026."),
    ).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark as paid" }));
    expect(
      within(dialog).getByText("The paid date cannot be before the issue date, 30 Mar 2026."),
    ).toBeTruthy();
  });

  it("Escape and the close button cancel without sending anything", () => {
    const { dialog, onCancel, onConfirm } = renderDialog();
    fireEvent.keyDown(dialog, { key: "Escape", code: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("sends the date picked, and Cancel sends nothing", () => {
    const { dialog, field, onConfirm, onCancel } = renderDialog();
    fireEvent.change(field, { target: { value: "2026-03-30" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark as paid" }));
    expect(onConfirm).toHaveBeenCalledWith("2026-03-30", true);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("adds to Self Assessment by default, and sends false once unticked", () => {
    const { dialog, onConfirm } = renderDialog();
    const box = within(dialog).getByRole("checkbox", { name: "Add to Self Assessment" });
    expect(box).toHaveProperty("checked", true);
    expect(
      within(dialog).getByText(
        "Adds the subtotal before VAT to Self Assessment as one-off self-employed income.",
      ),
    ).toBeTruthy();
    fireEvent.click(box);
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark as paid" }));
    expect(onConfirm).toHaveBeenCalledWith("2026-04-10", false);
  });

  it("renders nothing while closed", () => {
    render(
      <MarkPaidDialog
        open={false}
        invoice={null}
        todayIso="2026-04-10"
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("MarkPaidDialog outside the UK", () => {
  it("shows no tax year or Self Assessment, and never asks to add the income there", () => {
    const { dialog, onConfirm } = renderDialog({ ukRules: false, selfAssessmentOn: false });
    expect(screen.queryByTestId("mark-paid-tax-year")).toBeNull();
    expect(within(dialog).queryByText(/tax year|Self Assessment/)).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark as paid" }));
    expect(onConfirm).toHaveBeenCalledWith("2026-04-10", false);
  });
});

describe("MarkPaidDialog while Self Assessment is closed", () => {
  it("keeps the tax year line, and never asks to add the income to Self Assessment", () => {
    const { dialog, onConfirm } = renderDialog({ selfAssessmentOn: false });
    expect(screen.getByTestId("mark-paid-tax-year").textContent).toContain("2026/27");
    expect(within(dialog).queryByText(/Self Assessment/)).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark as paid" }));
    expect(onConfirm).toHaveBeenCalledWith("2026-04-10", false);
  });
});
