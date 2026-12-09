import { settingsFormValues } from "./InvoicingSettingsForm";
import type { InvoicingSettingsFormProps } from "./InvoicingSettingsForm";

const noop = () => undefined;

const SAVED = {
  defaultHourlyRate: 80,
  businessName: "Studio North Ltd",
  businessAddress: "14 King Street, Manchester",
  businessEmail: "billing@studionorth.example",
  vatNumber: "GB123456789",
  invoicePrefix: "INV-",
  nextInvoiceSequence: 5,
  defaultPaymentTermsDays: 30,
};

export const invoicingSettingsFormStates = {
  saved: {
    values: settingsFormValues(SAVED),
    onChange: noop,
    nextInvoiceNumber: "INV-0005",
    onSave: noop,
  },
  neverSaved: {
    values: settingsFormValues({
      defaultHourlyRate: null,
      businessName: null,
      businessAddress: null,
      businessEmail: null,
      vatNumber: null,
      invoicePrefix: "INV-",
      nextInvoiceSequence: 1,
      defaultPaymentTermsDays: 30,
    }),
    onChange: noop,
    nextInvoiceNumber: "INV-0001",
    onSave: noop,
  },
  /** A rate with pence and a long sequence: the figure fields show them in tabular figures. */
  largeFigures: {
    values: settingsFormValues({
      ...SAVED,
      defaultHourlyRate: 1250.5,
      nextInvoiceSequence: 10_482,
      defaultPaymentTermsDays: 365,
    }),
    onChange: noop,
    nextInvoiceNumber: "INV-10482",
    onSave: noop,
  },
  saving: {
    values: settingsFormValues(SAVED),
    onChange: noop,
    nextInvoiceNumber: "INV-0005",
    saving: true,
    onSave: noop,
  },
  offlineWithConflict: {
    values: { ...settingsFormValues(SAVED), businessName: "Studio North and Co" },
    onChange: noop,
    nextInvoiceNumber: "INV-0005",
    offline: true,
    error:
      "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
    onSave: noop,
  },
} satisfies Record<string, InvoicingSettingsFormProps>;
