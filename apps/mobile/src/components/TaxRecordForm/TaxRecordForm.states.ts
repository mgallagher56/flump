import type { ReceiptPick } from "../ReceiptField/useReceiptDraft";
import { receiptReaderClient } from "../ReceiptReader/ReceiptReader.states";
import type { TaxRecordFormProps } from "./TaxRecordForm";

const noop = () => undefined;
/** The gallery's pick: nothing chosen (the pickers are the phone's own screens). */
const cancelledPick = async (): Promise<ReceiptPick> => ({ kind: "cancelled" });

const blank = {
  name: "",
  source: "self-employed",
  type: "income",
  category: "self_employed_income",
  amount: null,
  date: "2026-04-06",
  frequency: "monthly",
  endDate: "",
  notes: "",
  accountId: null,
} as const;

const accounts = [
  { id: "flat-a", name: "Flat A", type: "Property", accountSubtype: "rental" },
  { id: "flat-a-mortgage", name: "Flat A mortgage", type: "Mortgage" },
  { id: "easy-access", name: "Easy access", type: "Saving" },
] as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const taxRecordFormStates = {
  /** Adding self-employed income: web's blank record on the tax year's first day. */
  add: { mode: "add", initial: blank, onSave: noop, onSaveAndAddAnother: noop, onCancel: noop },
  /** The next record after "Add and start another": the one before it is named above. */
  addAnother: {
    mode: "add",
    initial: { ...blank, date: "2026-05-01" },
    addedName: "Design work",
    onSave: noop,
    onSaveAndAddAnother: noop,
    onCancel: noop,
  },
  /** Editing rent linked to a property, which can be changed. */
  editLinked: {
    mode: "edit",
    initial: {
      ...blank,
      name: "Flat rent",
      source: "rental",
      category: "rental_income",
      amount: 1500,
      notes: "Agent pays on the 6th",
      accountId: "flat-a",
    },
    accounts,
    onSave: noop,
    onCancel: noop,
    onDelete: noop,
  },
  /** A save that failed: what was typed stays, with web's words above it. */
  failed: {
    mode: "edit",
    initial: { ...blank, name: "Design work", amount: 2000 },
    error: "We could not save your changes. Nothing has changed. Try again.",
    onSave: noop,
    onCancel: noop,
    onDelete: noop,
  },
  /** The connection dropped while open: nothing can be sent. */
  offline: {
    mode: "add",
    initial: blank,
    offline: true,
    onSave: noop,
    onCancel: noop,
  },
  /** Adding, with the receipt part: "Add receipt" and web's hint. */
  addWithReceipt: {
    mode: "add",
    initial: blank,
    pickReceipt: cancelledPick,
    onSave: noop,
    onCancel: noop,
  },
  /** Adding an expense while receipts can be read: the receipt comes first, to fill in the rest. */
  addFromReceipt: {
    mode: "add",
    initial: { ...blank, type: "expense", category: "office_costs" },
    pickReceipt: async (): Promise<ReceiptPick> => ({
      kind: "ready",
      file: { uri: "file:///cache/till.jpg", name: "till.jpg", mimeType: "image/jpeg" },
    }),
    receiptReading: receiptReaderClient(true),
    onSave: noop,
    onCancel: noop,
  },
  /** Editing a record with a stored receipt: its name, View receipt, Replace and Remove receipt. */
  editWithReceipt: {
    mode: "edit",
    initial: {
      ...blank,
      name: "Printer ink",
      type: "expense",
      category: "office_costs",
      amount: 40,
    },
    savedReceipt: { name: "ink-receipt.jpg", mimeType: "image/jpeg" },
    pickReceipt: cancelledPick,
    onViewReceipt: noop,
    onSave: noop,
    onCancel: noop,
    onDelete: noop,
  },
} satisfies Record<string, TaxRecordFormProps>;
