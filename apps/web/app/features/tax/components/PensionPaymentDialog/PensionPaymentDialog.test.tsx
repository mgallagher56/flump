import type { TaxAccount } from "@flump/finance-engine";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import type { TaxRecordDraft } from "../TaxRecordDialog/TaxRecordDialog";
import { PensionPaymentDialog } from "./PensionPaymentDialog";

const draft: TaxRecordDraft = {
  name: "Pension payment",
  source: "savings",
  type: "expense",
  category: "personal_pension",
  amount: null,
  date: "2026-04-06",
  frequency: "monthly",
  endDate: "",
  notes: "",
  receiptFilename: null,
  receiptMimeType: null,
  receiptFile: null,
  receiptCleared: false,
  accountId: null,
};

const accounts: Array<TaxAccount> = [
  { id: "sipp", name: "My SIPP", type: "Pension" },
  { id: "saver", name: "Easy saver", type: "Saving" },
];

const setup = (props: Partial<Parameters<typeof PensionPaymentDialog>[0]> = {}) => {
  const onSave = vi.fn();
  render(
    <PensionPaymentDialog
      open
      mode="add"
      initial={draft}
      accounts={accounts}
      onOpenChange={vi.fn()}
      onSave={onSave}
      {...props}
    />,
  );
  return { onSave };
};

describe("PensionPaymentDialog", () => {
  it("says what the provider adds as the amount is typed", async () => {
    setup();
    await userEvent.type(screen.getByLabelText(/^Amount you paid/), "8000");
    // 8,000 / 0.8 = 10,000.
    const line = screen.getByText(
      "If this payment gets tax relief, your provider adds £2,000, so £10,000 goes into your pension.",
    );
    // A screen reader hears it change.
    expect(line.getAttribute("aria-live")).toBe("polite");
  });

  it("offers only pension accounts and saves the one chosen", async () => {
    const { onSave } = setup();
    const account = screen.getByLabelText("Pension account");
    expect([...account.querySelectorAll("option")].map((o) => o.textContent)).toEqual([
      "Not linked",
      "My SIPP",
    ]);
    await userEvent.selectOptions(account, "My SIPP");
    await userEvent.type(screen.getByLabelText(/^Amount you paid/), "80");
    await userEvent.click(screen.getByRole("button", { name: "Add payment" }));
    expect(onSave).toHaveBeenCalledWith({ ...draft, amount: 80, accountId: "sipp" });
  });

  it("asks for an amount above £0 and does not save without one", async () => {
    const { onSave } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Add payment" }));
    expect(screen.getByText("Enter an amount above £0.")).toBeDefined();
    expect(screen.queryByText(/your provider adds/)).toBeNull();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("drops an end date when the payment becomes a one-off", async () => {
    const { onSave } = setup({
      mode: "edit",
      initial: { ...draft, amount: 200, endDate: "2026-12-31" },
    });
    await userEvent.selectOptions(screen.getByLabelText("How often"), "One-off");
    expect(screen.queryByLabelText(/^End date/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ frequency: "one-off", endDate: "" }),
    );
  });

  it("shows why a save failed and cannot save again over one that landed", async () => {
    const { onSave } = setup({
      initial: { ...draft, amount: 200 },
      saveError: "We could not save.",
      saveBlocked: true,
    });
    expect(screen.getByRole("alert").textContent).toBe("We could not save.");
    await userEvent.click(screen.getByRole("button", { name: "Add payment" }));
    expect(onSave).not.toHaveBeenCalled();
  });
});
