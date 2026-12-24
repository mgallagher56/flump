import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { offersDate, pickDate } from "~/testUtils/pickDate";
import { MarkPaidDialog } from "./MarkPaidDialog";

const invoice = { invoiceNumber: "INV-0007", issueDate: "2026-03-30" };

function renderDialog(overrides: Partial<Parameters<typeof MarkPaidDialog>[0]> = {}) {
  const onCancel = vi.fn();
  const onConfirm = vi.fn();
  render(
    <MarkPaidDialog
      open
      invoice={invoice}
      otherIncomeTaxYears={[]}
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
        "You can change the paid date later, or mark the invoice as not paid.",
      ),
    ).toBeTruthy();
    expect(within(dialog).getByText("The date the money reached you.")).toBeTruthy();
    expect(field.textContent).toBe("10 Apr 2026");
    expect(screen.getByTestId("mark-paid-tax-year").textContent).toBe(
      "It will count as paid in the 2026/27 tax year.",
    );
  });

  it("moves the tax year line across 5 and 6 April", () => {
    const { field } = renderDialog();
    pickDate(field, "2026-04-05");
    expect(screen.getByTestId("mark-paid-tax-year").textContent).toBe(
      "It will count as paid in the 2025/26 tax year.",
    );
    pickDate(field, "2026-04-06");
    expect(screen.getByTestId("mark-paid-tax-year").textContent).toBe(
      "It will count as paid in the 2026/27 tax year.",
    );
  });

  it("offers no date before the issue date or after today", () => {
    const { field } = renderDialog();
    expect(offersDate(field, "2026-03-29")).toBe(false);
    expect(offersDate(field, "2026-03-30")).toBe(true);
    expect(offersDate(field, "2026-04-10")).toBe(true);
    expect(offersDate(field, "2026-04-11")).toBe(false);
  });

  it("shows the field line on a submit, and sends nothing, for an invoice dated ahead of today", () => {
    const { dialog, field, onConfirm } = renderDialog({
      invoice: { invoiceNumber: "INV-0007", issueDate: "2026-04-12" },
    });
    const line = "The paid date cannot be before the issue date, 12 Apr 2026.";
    expect(within(dialog).queryByText(line)).toBeNull();
    expect(field.getAttribute("aria-invalid")).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark as paid" }));
    expect(within(dialog).getByText(line)).toBeTruthy();
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(onConfirm).not.toHaveBeenCalled();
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
    pickDate(field, "2026-03-30");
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
        otherIncomeTaxYears={[]}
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

const box = () => screen.getByTestId<HTMLInputElement>("mark-paid-add-to-tax");
const warning = () => screen.queryByTestId("mark-paid-other-income");

const change = (recordDate: string | null, otherIncomeTaxYears: Array<string> | null = []) => {
  const onConfirm = vi.fn();
  render(
    <MarkPaidDialog
      open
      invoice={invoice}
      payment={{ paidDate: "2026-04-10", recordDate }}
      otherIncomeTaxYears={otherIncomeTaxYears}
      todayIso="2026-04-12"
      onCancel={vi.fn()}
      onConfirm={onConfirm}
    />,
  );
  const dialog = screen.getByRole("dialog", { name: "Change the paid date of INV-0007" });
  return { dialog, onConfirm, field: within(dialog).getByLabelText("Paid date") };
};
const submit = (dialog: HTMLElement) =>
  fireEvent.click(within(dialog).getByRole("button", { name: "Change paid date" }));

describe("MarkPaidDialog when Self Assessment already has other self-employed income", () => {
  it("starts unticked, says why and sends false", () => {
    const { dialog, onConfirm } = renderDialog({ otherIncomeTaxYears: ["2026/27"] });
    expect(box().checked).toBe(false);
    expect(warning()?.textContent).toContain(
      "Self Assessment already has other self-employed income in 2026/27.",
    );
    expect(warning()?.textContent).toContain("will not be added to Self Assessment");
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark as paid" }));
    expect(onConfirm).toHaveBeenCalledWith("2026-04-10", false);
  });

  it("follows the paid date's tax year until it is ticked by hand", () => {
    const { field } = renderDialog({ otherIncomeTaxYears: ["2025/26"] });
    expect(box().checked).toBe(true);
    expect(warning()).toBeNull();
    pickDate(field, "2026-04-05");
    expect(box().checked).toBe(false);
    pickDate(field, "2026-04-06");
    expect(box().checked).toBe(true);
    pickDate(field, "2026-04-05");
    fireEvent.click(box());
    expect(box().checked).toBe(true);
    expect(warning()?.textContent).not.toContain("will not be added");
    pickDate(field, "2026-04-06");
    pickDate(field, "2026-04-05");
    expect(box().checked).toBe(true);
  });

  it("starts unticked and says so when Self Assessment could not be read", () => {
    renderDialog({ otherIncomeTaxYears: null });
    expect(box().checked).toBe(false);
    expect(warning()?.textContent).toContain("We could not check Self Assessment");
  });
});

describe("MarkPaidDialog changing a paid date", () => {
  it("starts on the date it has, and refuses to send that one again", () => {
    const { dialog, field, onConfirm } = change("2026-04-10");
    expect(field.textContent).toBe("10 Apr 2026");
    submit(dialog);
    expect(
      within(dialog).getByText("That is already the paid date. Choose a different one."),
    ).toBeTruthy();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("warns only when the income moves into a tax year that has other income", () => {
    const { field } = change("2026-04-10", ["2025/26", "2026/27"]);
    expect(screen.queryByTestId("mark-paid-other-income")).toBeNull();
    pickDate(field, "2026-04-05");
    expect(screen.getByTestId("mark-paid-other-income").textContent).toContain("in 2025/26");
  });

  it("names no UK tax year outside the UK", () => {
    render(
      <MarkPaidDialog
        open
        invoice={invoice}
        payment={{ paidDate: "2026-04-10", recordDate: "2026-04-10" }}
        otherIncomeTaxYears={null}
        ukRules={false}
        selfAssessmentOn={false}
        todayIso="2026-04-12"
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    pickDate(screen.getByLabelText("Paid date"), "2026-04-05");
    expect(screen.queryByText(/tax year|Self Assessment/)).toBeNull();
  });

  it("says nothing of Self Assessment for an invoice that added nothing to it", () => {
    const { dialog, field, onConfirm } = change(null, ["2025/26"]);
    pickDate(field, "2026-04-05");
    expect(within(dialog).queryByText(/Self Assessment/)).toBeNull();
    submit(dialog);
    expect(onConfirm).toHaveBeenCalledWith("2026-04-05", false);
  });
});
