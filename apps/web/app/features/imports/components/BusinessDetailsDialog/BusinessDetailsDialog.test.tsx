import type { ChangeRow } from "@flump/finance-engine/imports";
import { BUSINESS_DETAILS_ROW } from "@flump/finance-engine/imports-fixtures";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { BusinessDetailsDialog } from "./BusinessDetailsDialog";

const must = <T,>(value: T | undefined): T => {
  if (value === undefined) {
    throw new Error("missing");
  }
  return value;
};

const renderDialog = (error: string | null = null, row: ChangeRow = BUSINESS_DETAILS_ROW) => {
  const onConfirm = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <BusinessDetailsDialog
      changes={[row]}
      error={error}
      onConfirm={onConfirm}
      onOpenChange={onOpenChange}
      open
    />,
  );
  return { onConfirm, onOpenChange };
};

describe("BusinessDetailsDialog", () => {
  it("says every invoice prints the new details and that an AI connection proposed them", () => {
    renderDialog();
    const dialog = screen.getByRole("alertdialog", { name: "Change your business details?" });
    expect(
      within(dialog).getByText(
        "An AI connection proposed new business details. Once saved, every invoice, including ones already issued or sent, prints the new business name, email, address or VAT number.",
      ),
    ).toBeDefined();
    // Its own undo line: undo puts the details back but cannot recall a printed invoice.
    expect(
      within(dialog).getByText(
        "You can undo this for 30 days. Undo cannot recall invoices already printed or sent.",
      ),
    ).toBeDefined();
    expect(within(dialog).queryByText(/undo the whole change/)).toBeNull();
  });

  it("repeats the payment details note when a staged value looks like bank details", () => {
    renderDialog();
    expect(
      within(screen.getByRole("alertdialog")).getByText(
        "The business address looks like it has bank details in it. Check any payment details carefully before you save.",
      ),
    ).toBeDefined();
  });

  it("gives no payment details note when no staged value looks like bank details", () => {
    renderDialog(null, {
      ...BUSINESS_DETAILS_ROW,
      fields: [
        { name: "businessName", before: "Studio Ltd", after: "North Studio Ltd", format: "text" },
      ],
    });
    expect(screen.queryByText(/bank details/)).toBeNull();
  });

  it("shows each business detail now and after, and leaves out the other settings", () => {
    // Staging refuses business details sent with another setting; the dialog still shows only
    // the business details of a row from an older backend that mixed them.
    renderDialog(null, {
      ...BUSINESS_DETAILS_ROW,
      fields: [
        ...BUSINESS_DETAILS_ROW.fields,
        { name: "invoicePrefix", before: "INV-", after: "NS-", format: "text" },
      ],
    });
    const list = within(
      screen.getByRole("list", { name: "Business details now and after the change" }),
    );
    const items = list.getAllByRole("listitem");
    expect(items.map((item) => item.querySelector("p")?.textContent)).toEqual([
      "Business name",
      "Business address",
      "VAT number",
    ]);
    const cells = (i: number) =>
      within(must(items[i]))
        .getAllByRole("definition")
        .map((d) => d.textContent);
    expect(cells(0)).toEqual(["Studio Ltd", "North Studio Ltd"]);
    expect(cells(1)).toEqual([
      "1 Mill Lane\nLeeds LS1 4AB",
      "2 Canal Street\nLeeds LS1 4DL\nPay to sort code 12-34-56, account 12345678",
    ]);
    // A cleared VAT number reads as not set.
    expect(cells(2)).toEqual(["GB123456789", "Not set"]);
    expect(list.queryByText("Invoice prefix")).toBeNull();
  });

  it("confirms only from its own button, and Cancel closes it", async () => {
    const user = userEvent.setup();
    const { onConfirm, onOpenChange } = renderDialog();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onConfirm).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Change and save" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("shows a failed save inside the dialog", () => {
    renderDialog("The changes could not be saved.");
    expect(
      within(screen.getByRole("alert")).getByText("The changes could not be saved."),
    ).toBeDefined();
  });
});
