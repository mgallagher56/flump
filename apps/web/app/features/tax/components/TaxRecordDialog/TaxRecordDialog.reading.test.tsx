import type { ReceiptReading } from "@flump/api-contract";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import type { ReceiptReadingClient } from "../../receiptReading";
import { TaxRecordDialog } from "./TaxRecordDialog";
import type { TaxRecordDialogProps, TaxRecordDraft } from "./TaxRecordDialog";

// jsdom opens no images, so the photo is ready as it is.
vi.mock(import("~/containers/tax/receipt-file"), async (actual) => ({
  ...(await actual()),
  prepareReceiptFile: async (file) => ({ kind: "ready", file }),
}));

const draft: TaxRecordDraft = {
  name: "",
  source: "self-employed",
  type: "expense",
  category: "office_costs",
  amount: null,
  date: "2026-04-06",
  frequency: "monthly",
  endDate: "",
  notes: "",
  receiptFilename: null,
  receiptMimeType: null,
  receiptFile: null,
  receiptCleared: false,
};
const READING: ReceiptReading = {
  merchant: "Bell Hardware",
  date: "2026-07-14",
  amount: 29.74,
  currency: "GBP",
  category: "travel_costs",
};
const FILL = { name: "Fill in from receipt" };
const PHOTO = new File([new Uint8Array(16)], "till.jpg", { type: "image/jpeg" });

function setup(props: Partial<TaxRecordDialogProps> = {}) {
  let finish: ((reading: ReceiptReading) => void) | undefined;
  const client = {
    status: async () => ({ enabled: true, optedIn: true }),
    setConsent: vi.fn<ReceiptReadingClient["setConsent"]>(),
    read: vi.fn<ReceiptReadingClient["read"]>(
      () =>
        new Promise((resolve) => {
          finish = (reading) => resolve({ status: "read", reading });
        }),
    ),
  };
  const onSave = vi.fn<(saved: TaxRecordDraft) => void>();
  const dialogWith = (over: Partial<TaxRecordDialogProps>) => (
    <TaxRecordDialog
      open
      initial={draft}
      mode="add"
      receiptReading={client}
      onOpenChange={vi.fn()}
      onSave={onSave}
      {...over}
    />
  );
  const view = render(dialogWith(props));
  const dialog = within(screen.getByRole("dialog"));
  return {
    client,
    dialog,
    onSave,
    finish: (reading = READING) => finish?.(reading),
    rerender: (over: Partial<TaxRecordDialogProps>) => view.rerender(dialogWith(over)),
  };
}

describe("TaxRecordDialog, filled in from a receipt", () => {
  it("fills in the form for the person to check, saves nothing itself, and keeps the file", async () => {
    const { client, dialog, onSave, finish } = setup();
    await userEvent.upload(dialog.getByLabelText("Upload a file"), PHOTO);
    await userEvent.click(await dialog.findByRole("button", FILL));
    expect(client.read).toHaveBeenCalledExactlyOnceWith(
      PHOTO,
      "self-employed",
      expect.any(AbortSignal),
    );
    finish();
    await dialog.findByText(
      "Filled in the name, amount, date and category. Check them before you save.",
    );
    // "Category and notes" opens to show the category it chose.
    expect(dialog.getByLabelText<HTMLSelectElement>("Category").value).toBe("travel_costs");
    expect(onSave).not.toHaveBeenCalled();

    await userEvent.click(dialog.getByRole("button", { name: /^Add (income|expense)$/ }));
    expect(onSave).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        name: "Bell Hardware",
        amount: 29.74,
        date: "2026-07-14",
        frequency: "one-off",
        category: "travel_costs",
        receiptFile: PHOTO,
      }),
    );
  });

  it("keeps a PDF with the expense, and does not send it to be read", async () => {
    const { client, dialog, onSave } = setup({ initial: { ...draft, name: "Bill", amount: 25 } });
    const pdf = new File([new Uint8Array(16)], "bill.pdf", { type: "application/pdf" });
    await userEvent.upload(dialog.getByLabelText("Upload a file"), pdf);
    await dialog.findByText("AI reads photos of receipts, not PDFs. Fill in the form yourself.");
    expect(dialog.queryByRole("button", FILL)).toBeNull();
    await userEvent.click(dialog.getByRole("button", { name: /^Add (income|expense)$/ }));
    expect(onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ receiptFile: pdf }));
    expect(client.read).not.toHaveBeenCalled();
  });

  it("keeps a name typed while the receipt is read", async () => {
    const { dialog, finish } = setup();
    await userEvent.upload(dialog.getByLabelText("Upload a file"), PHOTO);
    await userEvent.click(await dialog.findByRole("button", FILL));
    await userEvent.type(dialog.getByLabelText(/^Name/), "Shelves");
    finish();
    await dialog.findByText("Filled in the amount, date and category. Check them before you save.");
    expect(dialog.getByLabelText<HTMLInputElement>(/^Name/).value).toBe("Shelves");
  });

  it("opens Category and notes when the category could not be read, keeping the focus in it", async () => {
    const { dialog, finish } = setup();
    await userEvent.upload(dialog.getByLabelText("Upload a file"), PHOTO);
    await userEvent.click(await dialog.findByRole("button", FILL));
    expect(dialog.queryByLabelText("Category")).toBeNull();
    finish({ ...READING, category: null });
    await dialog.findByText(/We could not read the category\.$/);
    expect(dialog.getByLabelText("Category")).toBeDefined();

    const notes = dialog.getByLabelText(/^Notes/);
    await userEvent.click(dialog.getByRole("button", FILL));
    await userEvent.type(notes, "Van");
    finish();
    await dialog.findByText(/^Filled in the name, amount, date and category/);
    expect(document.activeElement).toBe(notes);
  });

  it("waits for the read before it saves, and can save again once the receipt is removed", async () => {
    const { client, dialog, onSave } = setup();
    await userEvent.upload(dialog.getByLabelText("Upload a file"), PHOTO);
    await userEvent.click(await dialog.findByRole("button", FILL));
    await userEvent.type(dialog.getByLabelText(/^Name/), "Shelves");
    await userEvent.type(dialog.getByLabelText(/^Amount/), "25");
    await userEvent.click(dialog.getByRole("button", { name: /^Add (income|expense)$/ }));
    expect(onSave).not.toHaveBeenCalled();
    await userEvent.click(dialog.getByRole("button", { name: "Remove receipt" }));
    expect(client.read.mock.calls[0]?.[2].aborted).toBe(true);
    await userEvent.click(dialog.getByRole("button", { name: /^Add (income|expense)$/ }));
    expect(onSave).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ name: "Shelves", receiptFile: null }),
    );
  });

  it("clears the errors of the fields it filled in, and leaves the others", async () => {
    const { dialog, finish } = setup();
    await userEvent.upload(dialog.getByLabelText("Upload a file"), PHOTO);
    await userEvent.click(dialog.getByRole("button", { name: /^Add (income|expense)$/ }));
    expect(dialog.getByText("Enter a name for this record.")).toBeDefined();
    await userEvent.click(await dialog.findByRole("button", FILL));
    finish({ ...READING, amount: null });
    await dialog.findByText(/We could not read the amount\.$/);
    expect(dialog.queryByText("Enter a name for this record.")).toBeNull();
    expect(dialog.getByLabelText(/^Amount/).getAttribute("aria-invalid")).toBe("true");
  });

  it("starts the next record at its receipt", async () => {
    const { dialog, rerender } = setup({ onSaveAndAddAnother: vi.fn() });
    await userEvent.type(dialog.getByLabelText(/^Name/), "Shelves");
    await userEvent.type(dialog.getByLabelText(/^Amount/), "25");
    await userEvent.click(dialog.getByRole("button", { name: "Add and start another" }));
    rerender({ initial: { ...draft }, savedName: "Shelves", onSaveAndAddAnother: vi.fn() });
    expect(document.activeElement).toBe(dialog.getByLabelText("Upload a file"));
  });

  it.each<[string, Partial<TaxRecordDialogProps>, boolean]>([
    ["first in the form when it can be read", {}, true],
    ["after the details when it cannot", { receiptReading: null }, false],
    [
      "after the details of an income record",
      { initial: { ...draft, type: "income", category: "sales" } },
      false,
    ],
  ])("puts the receipt %s", (_where, props, first) => {
    const { dialog } = setup(props);
    const order = dialog
      .getByLabelText("Upload a file")
      .compareDocumentPosition(dialog.getByLabelText(/^Name/));
    expect(order).toBe(first ? Node.DOCUMENT_POSITION_FOLLOWING : Node.DOCUMENT_POSITION_PRECEDING);
  });

  it.each<[string, Partial<TaxRecordDialogProps>]>([
    ["reading is off", { receiptReading: null }],
    ["the record is income", { initial: { ...draft, type: "income", category: "sales" } }],
    ["the source has no receipts to read", { initial: { ...draft, source: "savings" } }],
    ["a saved record is being edited", { mode: "edit" }],
  ])("offers no reading when %s", async (_why, props) => {
    const { client, dialog } = setup(props);
    await userEvent.upload(dialog.getByLabelText("Upload a file"), PHOTO);
    await waitFor(() => expect(dialog.getByText("till.jpg")).toBeDefined());
    expect(dialog.queryByRole("button", FILL)).toBeNull();
    expect(client.read).not.toHaveBeenCalled();
  });
});
