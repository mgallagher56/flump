// @vitest-environment node

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  invoiceVatRateLabel,
  PAID_DATE_MESSAGES,
  paidDateBeforeIssueMessage,
  paidDateTaxYearLine,
} from "@flump/finance-engine/invoicing";
import { describe, expect, it } from "vite-plus/test";
import { fillCurrencySlots } from "~/testUtils/currencySlots";
import { CONFLICT_MESSAGE } from "../../services/conflict";

/**
 * The mobile Work log and invoicing screen says what web's says (E12 S23 PRs B2, C and D). The app keeps
 * its words in `apps/mobile/src/copy/invoicing.ts`; this test runs in web's suite so any drift
 * fails at once.
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);

interface MobileInvoicingCopy {
  INVOICING_PAGE: Record<string, string>;
  WORK_LOG_ROW: Record<string, string>;
  INVOICING_SECTIONS: Record<string, string>;
  INVOICING_STRIP: Record<string, string>;
  WORK_LOG_FORM: Record<string, string>;
  WORK_LOG_LIST: Record<string, string>;
  WORK_LOG_FILTER_OPTIONS: ReadonlyArray<{ value: string; label: string }>;
  DRAFT_INVOICE_FORM: Record<string, string>;
  INVOICE_STATUS_LABELS: Record<string, string>;
  INVOICE_CARD: Record<string, string>;
  INVOICE_EDIT_FORM: Record<string, string>;
  INVOICE_ACTIONS: Record<string, string>;
  INVOICING_SETTINGS_FORM: Record<string, string>;
  INVOICING_EXPORT: Record<string, string>;
  MARK_PAID_FORM: Record<string, string>;
  INVOICE_PDF: Record<string, string>;
  META_SEPARATOR: string;
  markPaidTitle(invoiceNumber: string): string;
  restoreToDraftLabel(invoiceNumber: string): string;
  editEntryLabel(description: string): string;
  deleteEntryLabel(description: string): string;
  nextInvoiceFormatLine(nextInvoiceNumber: string): string;
  selectEntryLabel(description: string): string;
  createDraftInvoiceTitle(nextInvoiceNumber: string): string;
  selectedEntriesLabel(count: number, formattedHours: string): string;
  selectionFullLine(max: number): string;
  vatRateLabel(vatRatePct: number): string;
  ratePerHour(formattedRate: string): string;
  subtotalWithHours(formattedHours: string): string;
  paymentTermsLabel(days: number): string;
  invoiceTitle(invoiceNumber: string, clientName: string): string;
  issuedOn(formattedDate: string): string;
  dueOn(formattedDate: string): string;
  taxYearOf(taxYear: string): string;
  paidOn(formattedDate: string): string;
  invoiceHoursLabel(lineCount: number): string;
  invoiceVatLabel(vatRatePct: number | null, vatNumber: string | null): string;
  invoiceNotesText(notes: string): string;
  invoicesSectionLabel(count: number): string;
  hoursText(formattedHours: string): string;
  unbilledEntriesCaption(count: number): string;
  issuedCountCaption(count: number): string;
  paidInTaxYearLabel(taxYear: string): string;
  paidInTaxYearCaption(subtotalFormatted: string, count: number): string;
  lineAmountLabel(formattedAmount: string | null): string;
  defaultRateHint(formattedRate: string | null): string;
  showAllWorkLogEntries(totalCount: number): string;
}

const load = async (): Promise<MobileInvoicingCopy> => {
  const copy: MobileInvoicingCopy = await import(
    /* @vite-ignore */ fileURLToPath(new URL("copy/invoicing.ts", MOBILE_SRC))
  );
  return copy;
};

const source = (path: string) =>
  fillCurrencySlots(readFileSync(new URL(path, import.meta.url), "utf8"));

const WEB = [
  "./components/InvoicingWorkspace/InvoicingWorkspace.tsx",
  "./components/MarkPaidDialog/MarkPaidDialog.tsx",
  "./components/InvoicePrintDialog/InvoicePrintDialog.tsx",
  "./components/InvoicePrintSheet/InvoicePrintSheet.tsx",
  "../../services/conflict.ts",
]
  .map(source)
  .join("\n")
  .replaceAll("&apos;", "'")
  .replaceAll("&rsquo;", "’")
  .replaceAll(/\s*\n\s*/g, " ");

const MOBILE_ONLY = new Set([
  "INVOICING_PAGE.loading",
  "INVOICING_PAGE.loadErrorHeading",
  "WORK_LOG_FORM.editTitle",
  "WORK_LOG_FORM.refused",
  "WORK_LOG_FORM.invalid",
  "WORK_LOG_FORM.addFailed",
  "WORK_LOG_FORM.saveFailed",
  "WORK_LOG_FORM.deleteFailed",
  "WORK_LOG_FORM.addedToast",
  "WORK_LOG_FORM.savedToast",
  "WORK_LOG_FORM.deletedToast",
  "WORK_LOG_FORM.deletedElsewhere",
  "WORK_LOG_FORM.lockedElsewhere",
  "DRAFT_INVOICE_FORM.open",
  // The phone picks entries in its list, then opens the draft sheet; web picks them inside its
  // Create invoice dialog (16 December 2026), so these words are the phone's own.
  "WORK_LOG_LIST.select",
  "DRAFT_INVOICE_FORM.subtitle",
  "DRAFT_INVOICE_FORM.issueDateInvalid",
  "DRAFT_INVOICE_FORM.noneSelected",
  "DRAFT_INVOICE_FORM.createdToast",
  "DRAFT_INVOICE_FORM.createFailed",
  "INVOICE_CARD.sharePdf",
  "INVOICE_CARD.sharePdfFailed",
  "INVOICING_SETTINGS_FORM.savedToast",
  "INVOICING_SETTINGS_FORM.saveFailed",
  "INVOICING_EXPORT.failed",
]);

/**
 * Groups that are the app's own words throughout (S23 PR C): the invoice write outcomes, the
 * empty Invoices line (web's says "in the Work log tab") and the confirm dialogs (ruling 5).
 */
const MOBILE_ONLY_GROUPS = [
  "INVOICE_ACTIONS.",
  // Web's Home dropped its Log work row (owner, 20 December 2026: the phone's quick action menu
  // has Log work); the phone's Home still shows it until it follows.
  "WORK_LOG_ROW.",
];

const escapeRegExp = (text: string) => text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

/**
 * Whether web says `words` as a whole piece of copy: an exact quoted string ("...", '...' or a
 * template with no placeholders) or an exact JSX text node (`>words<`, also beside a `{...}`
 * expression). A bare substring is not enough, so a short word like "Edit" cannot pass on
 * "Edited" or on an identifier.
 */
function webSays(words: string): boolean {
  const w = escapeRegExp(words);
  return [
    new RegExp(`"${w}"`),
    new RegExp(`'${w}'`),
    new RegExp(`\`${w}\``),
    new RegExp(String.raw`>\s*${w}\s*[<{]`),
    new RegExp(String.raw`}\s*${w}\s*<`),
  ].some((pattern) => pattern.test(WEB));
}

/**
 * Web's own template literal that starts with `prefix`, filled with `values` in place of its
 * `${...}` placeholders in order. Throws when web has no such template or the placeholder count
 * differs, so a reworded web template fails here.
 */
function webTemplate(prefix: string, values: ReadonlyArray<string>): string {
  const match = new RegExp(`\`(${escapeRegExp(prefix)}[^\`]*)\``).exec(WEB);
  const template = match?.[1];
  if (template === undefined) {
    throw new Error(`web has no template starting "${prefix}"`);
  }
  const parts = template.split(/\$\{[^}]*\}/);
  if (parts.length !== values.length + 1) {
    throw new Error(`web's "${prefix}" template has ${parts.length - 1} placeholders`);
  }
  return parts.map((part, i) => part + (values[i] ?? "")).join("");
}

function strings(value: unknown, path: string, out: Array<[string, string]>) {
  if (typeof value === "string") {
    out.push([path, value]);
  } else if (Array.isArray(value)) {
    for (const [i, v] of value.entries()) {
      strings(v, `${path}[${i}]`, out);
    }
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      strings(v, path ? `${path}.${k}` : k, out);
    }
  }
  return out;
}

describe("the mobile Work log and invoicing screen says what web's says", () => {
  it("every label and sentence is web's own, word for word, except the app's own words", async () => {
    const copy = await load();
    const all = strings(
      Object.fromEntries(Object.entries(copy).filter(([, v]) => typeof v !== "function")),
      "",
      [],
    ).filter(
      ([path, words]) =>
        words !== "" &&
        !MOBILE_ONLY.has(path) &&
        !MOBILE_ONLY_GROUPS.some((group) => path.startsWith(group)),
    );

    expect(all.length).toBeGreaterThan(70);
    const missing = all.filter(([, words]) => !webSays(words)).map(([path]) => path);
    expect(missing).toEqual([]);
  });

  it("uses web's exact CONFLICT_MESSAGE", async () => {
    const copy = await load();
    expect(copy.WORK_LOG_FORM.conflict).toBe(CONFLICT_MESSAGE);
  });

  it("fills web's own templates the same way, read from web's source", async () => {
    const copy = await load();
    expect(copy.invoicesSectionLabel(3)).toBe(webTemplate("Invoices (", ["3"]));
    expect(copy.hoursText("20.00")).toBe(webTemplate("${item.hoursFormatted} hrs", ["20.00"]));
    expect(copy.hoursText("5.50")).toBe(
      webTemplate("${formatWorkLogHours(entry.hoursWorked)} hrs", ["5.50"]),
    );
    expect(copy.unbilledEntriesCaption(2)).toBe(
      webTemplate("${item.entryCount} unbilled entries", ["2"]),
    );
    expect(copy.issuedCountCaption(1)).toBe(webTemplate("${item.issuedCount} issued", ["1"]));
    expect(copy.paidInTaxYearLabel("2026/27")).toBe(webTemplate("Paid in ", ["2026/27"]));
    expect(copy.paidInTaxYearCaption("£1,250", 1)).toBe(
      webTemplate("${money(item.subtotal)} before VAT across ", ["£1,250", "1"]),
    );
    expect(copy.defaultRateHint("£80")).toBe(webTemplate("Default rate: ", ["£80"]));
    expect(webSays(copy.defaultRateHint(null))).toBe(true);
    expect(copy.showAllWorkLogEntries(12)).toBe(webTemplate("Show all ", ["12"]));
  });

  it("builds the line amount the way web's JSX does", async () => {
    const copy = await load();
    const jsx =
      /Line amount: \{liveEntryAmount !== null \? money\(liveEntryAmount\) : "([^"]+)"\}/.exec(WEB);
    const notSet = jsx?.[1];
    expect(notSet).toBe("Not set");
    expect(copy.lineAmountLabel(null)).toBe(`Line amount: ${notSet}`);
    expect(copy.lineAmountLabel("£280")).toBe("Line amount: £280");
  });
});

/** Web's JSX holds `pattern` (a template's words around its expressions), so a reword fails here. */
const webJsx = (pattern: RegExp) => expect(pattern.test(WEB)).toBe(true);

describe("the mobile Invoices section and draft invoice say what web's say (S23 PR C)", () => {
  it("fills web's draft invoice JSX the same way", async () => {
    const copy = await load();
    expect(copy.createDraftInvoiceTitle("INV-0005")).toBe(
      webTemplate("Create invoice ", ["INV-0005"]),
    );
    webJsx(
      /\{selectedUnbilledEntries\.length\} selected \(\s*\{formatWorkLogHours\(draftPreviewTotals\.totalHours\)\} hrs\)/,
    );
    expect(copy.selectedEntriesLabel(2, "15.50")).toBe("2 selected (15.50 hrs)");
    // Both name the VAT row with the engine's one label (`invoiceVatRateLabel`).
    webJsx(/\{invoiceVatRateLabel\(draftPreviewTotals\.vatRatePct\)\}/);
    expect(copy.vatRateLabel(17.5)).toBe("VAT (17.5%)");
    expect(copy.vatRateLabel(17.5)).toBe(invoiceVatRateLabel(17.5));
    webJsx(/>\s*Payment terms: \{settings\.defaultPaymentTermsDays\} days\s*</);
    expect(copy.paymentTermsLabel(30)).toBe("Payment terms: 30 days");
    expect(copy.selectionFullLine(200)).toBe(webTemplate("A draft invoice takes up to ", ["200"]));
    expect(copy.selectionFullLine(1200)).toBe(
      webTemplate("A draft invoice takes up to ", ["1,200"]),
    );
    // The phone's own (see MOBILE_ONLY): web's picker names each box by the description.
    expect(copy.selectEntryLabel("Design review")).toBe("Select Design review for draft invoice");
    expect(copy.editEntryLabel("Design review")).toBe(
      webTemplate("Edit ${entry.description}", ["Design review"]),
    );
    expect(copy.deleteEntryLabel("Design review")).toBe(
      webTemplate("Delete ${entry.description}", ["Design review"]),
    );
  });

  it("fills web's invoice card JSX and templates the same way", async () => {
    const copy = await load();
    webJsx(/>\s*\{invoice\.invoiceNumber\}: \{invoice\.clientName\}\s*</);
    expect(copy.invoiceTitle("INV-0001", "Albion Retail")).toBe("INV-0001: Albion Retail");
    expect(copy.issuedOn("15 Nov 2026")).toBe(
      webTemplate("Issued ${formatDisplayDate(part.date)}", ["15 Nov 2026"]),
    );
    expect(copy.dueOn("15 Dec 2026")).toBe(
      webTemplate("Due ${formatDisplayDate(part.date)}", ["15 Dec 2026"]),
    );
    expect(copy.taxYearOf("2026/27")).toBe(webTemplate("Tax year ", ["2026/27"]));
    expect(copy.paidOn("20 Nov 2026")).toBe(
      webTemplate("Paid ${formatDisplayDate(part.date)}", ["20 Nov 2026"]),
    );
    expect(webSays(copy.META_SEPARATOR)).toBe(true);
    webJsx(/Hours \(\{invoice\.lineCount\} \{invoice\.lineCount === 1 \? "item" : "items"\}\)/);
    expect(copy.invoiceHoursLabel(0)).toBe("Hours (0 items)");
    expect(copy.invoiceHoursLabel(1)).toBe("Hours (1 item)");
    expect(copy.invoiceHoursLabel(2)).toBe("Hours (2 items)");
    webJsx(
      /\{invoiceVatRateLabel\(invoice\.vatRatePct\)\}\s*\{settings\.vatNumber \? ` · \$\{settings\.vatNumber\}` : ""\}/,
    );
    expect(copy.invoiceVatLabel(20, "GB123456789")).toBe("VAT (20%) · GB123456789");
    expect(copy.invoiceVatLabel(20, null)).toBe("VAT (20%)");
    expect(copy.invoiceNotesText("BACS only")).toBe(webTemplate("Notes: ", ["BACS only"]));
  });

  it("names every invoice status as web does", async () => {
    const copy = await load();
    expect(copy.INVOICE_STATUS_LABELS).toEqual({
      draft: "Draft",
      issued: "Issued",
      paid: "Paid",
      void: "Void",
    });
    for (const label of Object.values(copy.INVOICE_STATUS_LABELS)) {
      expect(webSays(label)).toBe(true);
    }
  });

  it("keeps web's \"in the Work log tab\" out of the app's empty Invoices line", async () => {
    const copy = await load();
    expect(webSays("in the Work log tab")).toBe(false);
    expect(WEB).toContain("in the Work log tab");
    expect(copy.INVOICE_ACTIONS.empty).not.toContain("tab");
  });
});

describe("the mobile Invoicing settings and CSV exports say what web's say (S23 PR D)", () => {
  it("names web's eight settings fields, its save button and both export buttons", async () => {
    const copy = await load();
    expect(copy.INVOICING_SETTINGS_FORM).toMatchObject({
      defaultHourlyRateLabel: "Default hourly rate (£)",
      businessNameLabel: "Business name",
      businessEmailLabel: "Business email",
      businessAddressLabel: "Business address",
      vatNumberLabel: "VAT number (optional)",
      invoicePrefixLabel: "Invoice prefix",
      nextInvoiceSequenceLabel: "Next invoice number",
      defaultPaymentTermsDaysLabel: "Default payment terms (days)",
      save: "Save invoicing settings",
    });
    for (const [key, words] of Object.entries(copy.INVOICING_SETTINGS_FORM)) {
      if (!MOBILE_ONLY.has(`INVOICING_SETTINGS_FORM.${key}`)) {
        expect(webSays(words)).toBe(true);
      }
    }
    expect(webSays(copy.INVOICING_EXPORT.workLogCsv)).toBe(true);
    expect(webSays(copy.INVOICING_EXPORT.invoicesCsv)).toBe(true);
  });

  it("fills web's next invoice line the same way", async () => {
    const copy = await load();
    webJsx(/>\s*Next invoice will be formatted as \{nextInvoiceNumberPreview\}\.\s*</);
    expect(copy.nextInvoiceFormatLine("INV-0005")).toBe(
      "Next invoice will be formatted as INV-0005.",
    );
  });
});

describe("the phone's invoice PDF says what web's print sheet says (S23 follow-ups ruling 3)", () => {
  it("pins every label of the sheet, word for word", async () => {
    const copy = await load();
    expect(copy.INVOICE_PDF).toEqual({
      vatNumber: "VAT number",
      invoice: "Invoice",
      status: "Status",
      issueDate: "Issue date",
      dueDate: "Due date",
      paidDate: "Paid date",
      rate: "Rate",
      amountDue: "Amount due",
      amountPaid: "Amount paid",
      billTo: "Bill to",
      date: "Date",
      description: "Description",
      hours: "Hours",
      amount: "Amount",
      subtotal: "Subtotal",
      totalDue: "Total due",
      totalPaid: "Total paid",
      paymentDetails: "Payment details",
      showExtraDetail: "Show extra detail",
      extraDetailHint: "Prints each entry's extra detail in small text under its description.",
    });
    for (const words of Object.values(copy.INVOICE_PDF)) {
      expect(webSays(words)).toBe(true);
    }
    // Web builds these two from the same words (InvoicePrintSheet).
    expect(copy.ratePerHour("£36.00")).toBe("£36.00 per hour");
    expect(copy.ratePerHour("£36.00")).toBe(
      webTemplate("${model.rate.hourlyRateFormatted} per hour", ["£36.00"]),
    );
    expect(copy.subtotalWithHours("15.25")).toBe("Subtotal (15.25 hours)");
    expect(copy.subtotalWithHours("15.25")).toBe(webTemplate("Subtotal (", ["15.25"]));
    expect(copy.vatRateLabel(20)).toBe("VAT (20%)");
    // The sheet's VAT row is the print model's label, the engine's `invoiceVatRateLabel`.
    webJsx(/\{model\.vatLabel\}/);
  });

  it("names the button for what it does, and the website print link has gone", async () => {
    const copy = await load();
    expect(copy.INVOICE_CARD.sharePdf).toBe("Share as PDF");
    expect(copy.INVOICE_CARD.sharePdfFailed).toBe("We could not prepare that PDF. Try again.");
    expect(Object.values(copy.INVOICE_CARD)).not.toContain("Print or save as PDF on the website");
  });
});

describe("the mobile Mark as paid sheet says what web's dialog says (S23 follow-ups ruling 2)", () => {
  it("pins the ruled words on both platforms", async () => {
    const copy = await load();
    expect(copy.MARK_PAID_FORM).toEqual({
      paidDateLabel: "Paid date",
      paidDateHint: "The date the money reached you.",
      message: "This cannot be undone, and the paid date cannot be changed afterwards.",
      confirm: "Mark as paid",
      cancel: "Cancel",
      addToSelfAssessmentLabel: "Add to Self Assessment",
      addToSelfAssessmentHint:
        "Adds the subtotal before VAT to Self Assessment as one-off self-employed income.",
    });
    for (const words of Object.values(copy.MARK_PAID_FORM)) {
      expect(webSays(words)).toBe(true);
    }
  });

  it("names the restore to draft icon button as web does", async () => {
    const copy = await load();
    expect(copy.restoreToDraftLabel("INV-0001")).toBe(
      webTemplate("Restore ${invoice.invoiceNumber} to draft", ["INV-0001"]),
    );
  });

  it("fills web's dialog title the same way", async () => {
    const copy = await load();
    expect(copy.markPaidTitle("INV-0001")).toBe("Mark INV-0001 as paid?");
    expect(copy.markPaidTitle("INV-0001")).toBe(
      webTemplate("Mark ${invoice.invoiceNumber} as paid?", ["INV-0001"]),
    );
  });

  it("both take the field lines and the tax year line from the engine, as ruled", () => {
    expect(PAID_DATE_MESSAGES).toEqual({
      invalid: "Enter a valid paid date.",
      afterToday: "The paid date cannot be after today.",
    });
    expect(paidDateBeforeIssueMessage("15 Nov 2026")).toBe(
      "The paid date cannot be before the issue date, 15 Nov 2026.",
    );
    expect(paidDateTaxYearLine("2026-12-09")).toBe(
      "It will count as paid in the 2026/27 tax year.",
    );
    const mobileForm = readFileSync(
      new URL("components/MarkPaidForm/MarkPaidForm.tsx", MOBILE_SRC),
      "utf8",
    );
    for (const helper of ["validatePaidDate", "paidDateTaxYearLine"]) {
      expect(WEB).toContain(helper);
      expect(mobileForm).toContain(helper);
    }
  });
});
