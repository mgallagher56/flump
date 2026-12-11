import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { BUSINESS_DETAILS_ROW } from "../../fixtures";
import { BusinessDetailsDialog } from "./BusinessDetailsDialog";

const must = <T,>(value: T | undefined): T => {
  if (value === undefined) {
    throw new Error("missing");
  }
  return value;
};

const renderDialog = (error: string | null = null) => {
  const onConfirm = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <BusinessDetailsDialog
      changes={[BUSINESS_DETAILS_ROW]}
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
    expect(within(dialog).getByText(/undo the whole change for 30 days/)).toBeDefined();
  });

  it("shows each business detail now and after, and leaves out the other settings", () => {
    renderDialog();
    const table = within(screen.getByRole("table", { name: "Business details, now and after" }));
    const rows = table.getAllByRole("row").slice(1);
    expect(rows.map((r) => within(r).getByRole("rowheader").textContent)).toEqual([
      "Business name",
      "Business address",
      "VAT number",
    ]);
    const cells = (i: number) =>
      within(must(rows[i]))
        .getAllByRole("cell")
        .map((c) => c.textContent);
    expect(cells(0)).toEqual(["Studio Ltd", "North Studio Ltd"]);
    expect(cells(1)).toEqual([
      "1 Mill Lane\nLeeds LS1 4AB",
      "2 Canal Street\nLeeds LS1 4DL\nPay to sort code 12-34-56, account 12345678",
    ]);
    // A cleared VAT number reads as not set.
    expect(cells(2)).toEqual(["GB123456789", "Not set"]);
    expect(table.queryByText("Invoice prefix")).toBeNull();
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
