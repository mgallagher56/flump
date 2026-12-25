import { describe, expect, it } from "vite-plus/test";
import {
  listWorkLogClients,
  listClientsToBill,
  newestEntryClient,
  pickInvoiceClient,
  startInvoiceClient,
  toggleAllShownWorkLogSelection,
  WORK_LOG_ALL_CLIENTS,
  WORK_LOG_NO_CLIENT,
  workLogClientFilterValue,
  workLogShownSelection,
  DEFAULT_INVOICE_PREFIX,
  INVOICING_FIELD_MESSAGES,
  DEFAULT_WORK_LOG_HOURS_TEXT,
  FALLBACK_WORK_LOG_HOURLY_RATE_TEXT,
  MAX_INVOICE_ENTRIES,
  MAX_VAT_RATE_PCT,
  WORK_LOG_BILLED_FILTERS,
  WORK_LOG_INITIAL_VISIBLE_COUNT,
  buildCreateInvoiceRequest,
  checkPaidDate,
  isIsoCalendarDate,
  PAID_DATE_MESSAGES,
  paidDateBeforeIssueMessage,
  paidDateTaxYearLine,
  validatePaidDate,
  buildCreateWorkLogRequest,
  buildInvoicesCsvExport,
  buildInvoicingKpiItems,
  buildUpdateInvoiceRequest,
  buildUpdateInvoicingSettingsRequest,
  buildUpdateWorkLogRequest,
  buildWorkLogsCsvExport,
  defaultWorkLogFormValues,
  filterWorkLogEntries,
  formatWorkLogHours,
  invoiceCardActions,
  invoiceMetaParts,
  invoicesCsvFileName,
  invoicingMoneyFractionDigits,
  isValidOptionalVatRateText,
  isWorkLogEntryBilled,
  isWorkLogEntryLocked,
  mapInvoicesToCsvRows,
  mapWorkLogsToCsvRows,
  hasFieldErrors,
  isValidOptionalEmailText,
  parseHoursWorkedText,
  parseMoneyText,
  parseNonNegativeDecimal,
  parseWholeNumberText,
  parseVatRatePct,
  previewDraftInvoiceTotals,
  INVOICE_REFUSALS,
  INVOICE_RESTORE_REFUSALS,
  invoiceLines,
  isInvoiceNumberTaken,
  isSequenceInvoiceNumber,
  nextInvoiceNumberInSequence,
  shownInvoiceRefusal,
  voidedLinesMissing,
  previewWorkLogAmount,
  resolveInvoiceNotes,
  selectInvoicingPage,
  selectUnbilledWorkLogEntries,
  shouldShowDraftVatRow,
  validateInvoiceFields,
  validateInvoicingSettingsFields,
  validateWorkLogFields,
  splitWorkLogEntries,
  isWorkLogSelectionFull,
  toggleWorkLogSelection,
  workLogsCsvFileName,
  invoiceVatRateLabel,
} from "./page.js";

import type {
  InvoicingPageInvoice,
  InvoicingPageSettings,
  InvoicingPageWorkLogEntry,
} from "./page.js";
import {
  buildInvoicePrintModel,
  DEFAULT_PRINT_BUSINESS_NAME,
  invoicePdfFileName,
  invoiceHasExtraDetail,
  invoiceRateDisplay,
  formatInvoicePrintMoney,
} from "./print.js";

const baseSettings: InvoicingPageSettings = {
  defaultHourlyRate: 80,
  businessName: "Studio North Ltd",
  businessAddress: "14 King Street, Manchester",
  businessEmail: "billing@studionorth.example",
  vatNumber: "GB123456789",
  invoicePrefix: "INV-",
  nextInvoiceSequence: 3,
  defaultPaymentTermsDays: 30,
};

const makeWorkLog = (
  overrides: Partial<InvoicingPageWorkLogEntry> & { id: string },
): InvoicingPageWorkLogEntry => ({
  date: "2026-11-18",
  description: "Design review",
  hoursWorked: 2,
  hourlyRate: 80,
  amount: 160,
  clientName: "Britannia Media Ltd",
  invoiceId: null,
  ...overrides,
});

const makeInvoice = (
  overrides: Partial<InvoicingPageInvoice> & { id: string },
): InvoicingPageInvoice => ({
  invoiceNumber: "INV-0001",
  status: "issued",
  clientName: "Albion Retail",
  clientEmail: "finance@albion.example",
  clientAddress: "10 High Street, Leeds",
  issueDate: "2026-11-06",
  dueDate: "2026-12-06",
  paidDate: null,
  taxYear: "2026/27",
  lineCount: 1,
  totalHours: 10,
  subtotal: 800,
  vatRatePct: 20,
  vatAmount: 160,
  total: 960,
  notes: "Pay within 30 days",
  taxRecordId: null,
  entries: [],
  ...overrides,
});

const makeItems = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

/** One work entry for the client and date narrowing tests. */
const row = (id: string, date: string, clientName: string | null, billed = false) => ({
  id,
  date,
  clientName,
  description: "Work",
  notes: null,
  invoiceId: billed ? "inv" : null,
});

describe("invoicing page engine (E12 S23 PR A)", () => {
  describe("typing and money display helpers", () => {
    it("parses non-negative decimals and rejects blank, negative, and non-finite inputs", () => {
      expect(parseNonNegativeDecimal("")).toBeNull();
      expect(parseNonNegativeDecimal("   ")).toBeNull();
      expect(parseNonNegativeDecimal("-0.01")).toBeNull();
      expect(parseNonNegativeDecimal("-1")).toBeNull();
      expect(parseNonNegativeDecimal("abc")).toBeNull();
      expect(parseNonNegativeDecimal("Infinity")).toBeNull();
      expect(parseNonNegativeDecimal("NaN")).toBeNull();
      expect(parseNonNegativeDecimal("0")).toBe(0);
      expect(parseNonNegativeDecimal(" 2.5 ")).toBe(2.5);
      expect(parseNonNegativeDecimal("62.5")).toBe(62.5);
    });

    it("bounds VAT rate to 0..100 inclusive", () => {
      expect(MAX_VAT_RATE_PCT).toBe(100);
      expect(parseVatRatePct("")).toBeNull();
      expect(parseVatRatePct("-0.01")).toBeNull();
      expect(parseVatRatePct("-5")).toBeNull();
      expect(parseVatRatePct("abc")).toBeNull();
      expect(parseVatRatePct("0")).toBe(0);
      expect(parseVatRatePct("20")).toBe(20);
      expect(parseVatRatePct("100")).toBe(100);
      expect(parseVatRatePct("100.01")).toBeNull();

      expect(isValidOptionalVatRateText("")).toBe(true);
      expect(isValidOptionalVatRateText("   ")).toBe(true);
      expect(isValidOptionalVatRateText("0")).toBe(true);
      expect(isValidOptionalVatRateText("20")).toBe(true);
      expect(isValidOptionalVatRateText("100")).toBe(true);
      expect(isValidOptionalVatRateText("100.01")).toBe(false);
      expect(isValidOptionalVatRateText("-0.01")).toBe(false);
      expect(isValidOptionalVatRateText("abc")).toBe(false);
      expect(parseVatRatePct("20.5")).toBe(20.5);
      expect(parseVatRatePct("20.555")).toBeNull();
      expect(isValidOptionalVatRateText("17.505")).toBe(false);
    });

    it("uses 0 fraction digits for whole pounds and 2 for fractional pennies", () => {
      expect(invoicingMoneyFractionDigits(0)).toBe(0);
      expect(invoicingMoneyFractionDigits(200)).toBe(0);
      expect(invoicingMoneyFractionDigits(156.25)).toBe(2);
      expect(invoicingMoneyFractionDigits(580.6)).toBe(2);
    });
  });

  describe("defaults", () => {
    it("prefills hours '1' and saved hourly rate or '' when null", () => {
      expect(DEFAULT_WORK_LOG_HOURS_TEXT).toBe("1");
      expect(FALLBACK_WORK_LOG_HOURLY_RATE_TEXT).toBe("");
      expect(DEFAULT_INVOICE_PREFIX).toBe("INV-");

      expect(defaultWorkLogFormValues({ defaultHourlyRate: null })).toEqual({
        hoursText: "1",
        hourlyRateText: "",
      });
      expect(defaultWorkLogFormValues({ defaultHourlyRate: undefined })).toEqual({
        hoursText: "1",
        hourlyRateText: "",
      });
      expect(defaultWorkLogFormValues({ defaultHourlyRate: 0 })).toEqual({
        hoursText: "1",
        hourlyRateText: "0",
      });
      expect(defaultWorkLogFormValues({ defaultHourlyRate: 92.5 })).toEqual({
        hoursText: "1",
        hourlyRateText: "92.5",
      });
    });
  });

  describe("work log filtering, locking, preview, selection, and split", () => {
    it("computes live entry amount from hours and rate strings, or null when unset or unreadable", () => {
      // Working: 1 x 80 = £80
      expect(previewWorkLogAmount("1", "80")).toBe(80);
      // Working: 2.5 x 62.5 = £156.25
      expect(previewWorkLogAmount(" 2.5 ", "62.5")).toBe(156.25);
      // Working: 4 x 50 = £200
      expect(previewWorkLogAmount("4", "50")).toBe(200);
      expect(previewWorkLogAmount("0", "50")).toBe(0);
      expect(previewWorkLogAmount("1", "0")).toBe(0);
      expect(previewWorkLogAmount("1", "")).toBeNull();
      expect(previewWorkLogAmount("", "80")).toBeNull();
      expect(previewWorkLogAmount("2", "-1")).toBeNull();
      expect(previewWorkLogAmount("abc", "80")).toBeNull();
    });

    it("formats work log hours to two decimal places with no grouping, as web's table does", () => {
      expect(formatWorkLogHours(2)).toBe("2.00");
      expect(formatWorkLogHours(5.5)).toBe("5.50");
      expect(formatWorkLogHours(0.25)).toBe("0.25");
      expect(formatWorkLogHours(0)).toBe("0.00");
      expect(formatWorkLogHours(10_000)).toBe("10000.00");
      for (const hours of [0.01, 1.005, 3.33, 7.75, 9999.99]) {
        expect(formatWorkLogHours(hours)).toBe(hours.toFixed(2));
      }
    });

    it("identifies billed and locked work log entries", () => {
      const unbilled = makeWorkLog({ id: "w1", invoiceId: null });
      const unbilledUndefined = makeWorkLog({ id: "w3", invoiceId: undefined });
      const billed = makeWorkLog({ id: "w2", invoiceId: "inv-1" });
      expect(isWorkLogEntryBilled(unbilled)).toBe(false);
      expect(isWorkLogEntryLocked(unbilled)).toBe(false);
      expect(isWorkLogEntryBilled(unbilledUndefined)).toBe(false);
      expect(isWorkLogEntryLocked(unbilledUndefined)).toBe(false);
      expect(isWorkLogEntryBilled(billed)).toBe(true);
      expect(isWorkLogEntryLocked(billed)).toBe(true);
    });

    it("filters by billed status and case-insensitive trimmed search across description and client", () => {
      expect(WORK_LOG_BILLED_FILTERS).toEqual(["all", "unbilled", "billed"]);

      const entries: Array<InvoicingPageWorkLogEntry> = [
        makeWorkLog({
          id: "w1",
          description: "Frontend audit",
          clientName: null,
          invoiceId: null,
        }),
        makeWorkLog({
          id: "w2",
          description: "API wiring",
          clientName: "Birch Ltd",
          invoiceId: null,
        }),
        makeWorkLog({
          id: "w3",
          description: "Design sprint",
          clientName: "Cedar Co",
          invoiceId: null,
        }),
        makeWorkLog({
          id: "w4",
          description: "Locked task",
          clientName: "Birch Ltd",
          invoiceId: "inv-1",
        }),
      ];

      expect(filterWorkLogEntries(entries, "all", "").map((e) => e.id)).toEqual([
        "w1",
        "w2",
        "w3",
        "w4",
      ]);
      expect(filterWorkLogEntries(entries, "unbilled", "").map((e) => e.id)).toEqual([
        "w1",
        "w2",
        "w3",
      ]);
      expect(filterWorkLogEntries(entries, "billed", "").map((e) => e.id)).toEqual(["w4"]);
      expect(filterWorkLogEntries(entries, "all", "  birch ").map((e) => e.id)).toEqual([
        "w2",
        "w4",
      ]);
      expect(filterWorkLogEntries(entries, "unbilled", "  birch ").map((e) => e.id)).toEqual([
        "w2",
      ]);
      expect(filterWorkLogEntries(entries, "all", "AUDIT").map((e) => e.id)).toEqual(["w1"]);
      expect(filterWorkLogEntries(entries, "all", "   ").map((e) => e.id)).toEqual([
        "w1",
        "w2",
        "w3",
        "w4",
      ]);
      expect(filterWorkLogEntries(entries, "all", "nonexistent")).toEqual([]);
      expect(filterWorkLogEntries(entries, "all", "stryker")).toEqual([]);
    });

    it("selects only unbilled entries matching selectedIds", () => {
      const entries = [
        makeWorkLog({ id: "w1", invoiceId: null }),
        makeWorkLog({ id: "w2", invoiceId: "inv-1" }),
        makeWorkLog({ id: "w3", invoiceId: null }),
      ];
      expect(selectUnbilledWorkLogEntries(entries, ["w1", "w2"]).map((e) => e.id)).toEqual(["w1"]);
      expect(selectUnbilledWorkLogEntries(entries, []).map((e) => e.id)).toEqual([]);
    });

    it("stops the selection at the contract's 200 entries per draft invoice", () => {
      expect(MAX_INVOICE_ENTRIES).toBe(200);
      expect(isWorkLogSelectionFull(199)).toBe(false);
      expect(isWorkLogSelectionFull(200)).toBe(true);
      expect(isWorkLogSelectionFull(0)).toBe(false);

      expect(toggleWorkLogSelection([], "w1")).toEqual(["w1"]);
      expect(toggleWorkLogSelection(["w1", "w2"], "w1")).toEqual(["w2"]);

      const full = Array.from({ length: 200 }, (_, i) => `w${i}`);
      const almost = full.slice(0, 199);
      expect(toggleWorkLogSelection(almost, "new")).toHaveLength(200);
      // At 200, an unselected entry is not added; a selected one can still be cleared.
      expect(toggleWorkLogSelection(full, "new")).toEqual(full);
      expect(toggleWorkLogSelection(full, "w0")).toHaveLength(199);

      const form = {
        clientName: "Client X",
        clientEmail: "",
        clientAddress: "",
        issueDate: "2026-11-21",
        vatRateText: "",
        notes: "",
      };
      expect(
        buildCreateInvoiceRequest({ ...form, selectedEntryIds: full })?.workLogEntryIds,
      ).toHaveLength(200);
      expect(
        buildCreateInvoiceRequest({ ...form, selectedEntryIds: [...full, "w200"] }),
      ).toBeNull();
    });

    it("splits at 8 visible entries and puts 9+ into overflow", () => {
      expect(WORK_LOG_INITIAL_VISIBLE_COUNT).toBe(8);

      const zero = splitWorkLogEntries(makeItems(0));
      expect(zero).toEqual({ visible: [], overflow: [], hasOverflow: false, totalCount: 0 });

      const exactEight = splitWorkLogEntries(makeItems(8));
      expect(exactEight).toEqual({
        visible: [1, 2, 3, 4, 5, 6, 7, 8],
        overflow: [],
        hasOverflow: false,
        totalCount: 8,
      });

      const nine = splitWorkLogEntries(makeItems(9));
      expect(nine).toEqual({
        visible: [1, 2, 3, 4, 5, 6, 7, 8],
        overflow: [9],
        hasOverflow: true,
        totalCount: 9,
      });
    });
  });

  describe("draft invoice preview", () => {
    it("computes draft totals, VAT row flag, and next invoice number preview", () => {
      expect(nextInvoiceNumberInSequence(baseSettings, [])).toEqual({
        invoiceNumber: "INV-0003",
        sequence: 3,
      });

      const lines = [
        { hoursWorked: 10, amount: 625 },
        { hoursWorked: 10, amount: 625 },
      ];

      // Empty or out-of-range VAT -> vatRatePct null, no VAT row
      const noVat = previewDraftInvoiceTotals(lines, "");
      expect(noVat).toEqual({
        lineCount: 2,
        totalHours: 20,
        subtotal: 1250,
        vatRatePct: null,
        vatAmount: 0,
        total: 1250,
      });
      expect(shouldShowDraftVatRow(noVat)).toBe(false);
      expect(shouldShowDraftVatRow(previewDraftInvoiceTotals(lines, "100.01"))).toBe(false);
      expect(shouldShowDraftVatRow(previewDraftInvoiceTotals(lines, "-5"))).toBe(false);

      // 0% VAT -> vatRatePct 0, VAT row shown
      const zeroVat = previewDraftInvoiceTotals(lines, "0");
      expect(zeroVat).toEqual({
        lineCount: 2,
        totalHours: 20,
        subtotal: 1250,
        vatRatePct: 0,
        vatAmount: 0,
        total: 1250,
      });
      expect(shouldShowDraftVatRow(zeroVat)).toBe(true);

      // Working: subtotal £1,250, 20% VAT = £250, total = £1,500
      const twentyVat = previewDraftInvoiceTotals(lines, "20");
      expect(twentyVat).toEqual({
        lineCount: 2,
        totalHours: 20,
        subtotal: 1250,
        vatRatePct: 20,
        vatAmount: 250,
        total: 1500,
      });
      expect(shouldShowDraftVatRow(twentyVat)).toBe(true);

      // Working: subtotal £1,250, 100% VAT = £1,250, total = £2,500
      expect(previewDraftInvoiceTotals(lines, "100")).toEqual({
        lineCount: 2,
        totalHours: 20,
        subtotal: 1250,
        vatRatePct: 100,
        vatAmount: 1250,
        total: 2500,
      });
    });
  });

  describe("invoices: actions, meta line, notes, KPI items", () => {
    it("resolves actions for draft, issued, paid (unsynced/synced), and void statuses", () => {
      expect(invoiceCardActions({ status: "draft", taxRecordId: null })).toEqual({
        actions: ["edit-draft", "issue", "delete-draft", "print"],
        canEditDraft: true,
        canIssue: true,
        canMarkPaid: false,
        canChangePayment: false,
        canVoid: false,
        canDeleteDraft: true,
        canRestoreDraft: false,
        canSyncToTax: false,
        isSyncedToTax: false,
        canPrint: true,
      });

      expect(invoiceCardActions({ status: "issued", taxRecordId: null })).toEqual({
        actions: ["mark-paid", "void", "restore-draft", "print"],
        canEditDraft: false,
        canIssue: false,
        canMarkPaid: true,
        canChangePayment: false,
        canVoid: true,
        canDeleteDraft: false,
        canRestoreDraft: true,
        canSyncToTax: false,
        isSyncedToTax: false,
        canPrint: true,
      });

      expect(invoiceCardActions({ status: "paid", taxRecordId: null })).toEqual({
        actions: ["sync-to-tax", "change-paid-date", "mark-unpaid", "print"],
        canEditDraft: false,
        canIssue: false,
        canMarkPaid: false,
        canChangePayment: true,
        canVoid: false,
        canDeleteDraft: false,
        canRestoreDraft: false,
        canSyncToTax: true,
        isSyncedToTax: false,
        canPrint: true,
      });

      expect(invoiceCardActions({ status: "paid", taxRecordId: "tax-1" })).toEqual({
        actions: ["view-self-assessment", "change-paid-date", "mark-unpaid", "print"],
        canEditDraft: false,
        canIssue: false,
        canMarkPaid: false,
        canChangePayment: true,
        canVoid: false,
        canDeleteDraft: false,
        canRestoreDraft: false,
        canSyncToTax: false,
        isSyncedToTax: true,
        canPrint: true,
      });

      expect(invoiceCardActions({ status: "void", taxRecordId: null })).toEqual({
        actions: ["restore-draft", "print"],
        canEditDraft: false,
        canIssue: false,
        canMarkPaid: false,
        canChangePayment: false,
        canVoid: false,
        canDeleteDraft: false,
        canRestoreDraft: true,
        canSyncToTax: false,
        isSyncedToTax: false,
        canPrint: true,
      });
    });

    it("builds invoice meta line parts with and without paidDate and resolves notes", () => {
      expect(
        invoiceMetaParts({
          status: "draft",
          issueDate: "2026-11-06",
          dueDate: "2026-12-06",
          taxYear: "2026/27",
          paidDate: null,
        }),
      ).toEqual([
        { kind: "issue-date", date: "2026-11-06" },
        { kind: "due", date: "2026-12-06" },
        { kind: "tax-year", taxYear: "2026/27" },
      ]);

      expect(
        invoiceMetaParts({
          issueDate: "2026-11-06",
          dueDate: "2026-12-06",
          taxYear: "2026/27",
          paidDate: "2026-11-20",
          status: "paid",
        }),
      ).toEqual([
        { kind: "issued", date: "2026-11-06" },
        { kind: "due", date: "2026-12-06" },
        { kind: "tax-year", taxYear: "2026/27" },
        { kind: "paid", date: "2026-11-20" },
      ]);

      expect(resolveInvoiceNotes({ status: "issued", notes: "Bank transfer" })).toEqual({
        hasNotes: true,
        text: "Bank transfer",
      });
      expect(resolveInvoiceNotes({ status: "issued", notes: null })).toEqual({
        hasNotes: false,
        text: null,
      });
      expect(resolveInvoiceNotes({ status: "issued", notes: "" })).toEqual({
        hasNotes: false,
        text: null,
      });
      expect(resolveInvoiceNotes({ status: "issued", notes: undefined })).toEqual({
        hasNotes: false,
        text: null,
      });
    });

    it("builds KPI items matching exact precision rules", () => {
      const items = buildInvoicingKpiItems({
        unbilledEntryCount: 2,
        unbilledHours: 3.75,
        unbilledAmount: 212.5,
        draftInvoiceCount: 1,
        draftAmount: 337.5,
        outstandingInvoiceCount: 1,
        outstandingAmount: 600,
        paidInTaxYearCount: 2,
        paidInTaxYearAmount: 580.6,
        paidInTaxYearSubtotal: 500.5,
        taxYear: "2026/27",
      });

      expect(items).toEqual([
        { key: "unbilled-hours", hours: 3.75, hoursFormatted: "3.75", entryCount: 2 },
        {
          key: "unbilled-amount",
          amount: 212.5,
          fractionDigits: 2,
          draftAmount: 337.5,
          draftFractionDigits: 2,
          draftCount: 1,
        },
        { key: "outstanding-invoices", amount: 600, fractionDigits: 0, issuedCount: 1 },
        {
          key: "paid-in-tax-year",
          taxYear: "2026/27",
          amount: 580.6,
          fractionDigits: 2,
          subtotal: 500.5,
          subtotalFractionDigits: 2,
          paidCount: 2,
        },
      ]);
    });
  });

  describe("request body builders", () => {
    it("builds create and update work log requests or returns null when invalid", () => {
      expect(
        buildCreateWorkLogRequest({
          date: "2026-11-21",
          description: "   ",
          hoursText: "2",
          hourlyRateText: "80",
          clientName: "",
        }),
      ).toBeNull();
      expect(
        buildCreateWorkLogRequest({
          date: "2026-11-21",
          description: "Work",
          hoursText: "",
          hourlyRateText: "80",
          clientName: "",
        }),
      ).toBeNull();
      expect(
        buildCreateWorkLogRequest({
          date: "2026-11-21",
          description: "Work",
          hoursText: "2",
          hourlyRateText: "abc",
          clientName: "",
        }),
      ).toBeNull();

      expect(
        buildCreateWorkLogRequest({
          date: "2026-11-21",
          description: "  API audit  ",
          hoursText: "2.5",
          hourlyRateText: "90",
          clientName: "  Acme Ltd  ",
        }),
      ).toEqual({
        date: "2026-11-21",
        description: "API audit",
        hoursWorked: 2.5,
        hourlyRate: 90,
        clientName: "Acme Ltd",
        notes: null,
        incomeSource: "self-employed",
      });

      expect(
        buildCreateWorkLogRequest({
          date: "2026-11-21",
          description: "Solo task",
          hoursText: "1",
          hourlyRateText: "65",
          clientName: "   ",
        })?.clientName,
      ).toBeNull();

      expect(
        buildUpdateWorkLogRequest({ description: "   ", hoursText: "1", hourlyRateText: "50" }),
      ).toBeNull();
      expect(
        buildUpdateWorkLogRequest({ description: "Fix", hoursText: "-1", hourlyRateText: "50" }),
      ).toBeNull();
      expect(
        buildUpdateWorkLogRequest({ description: "Fix", hoursText: "1", hourlyRateText: "" }),
      ).toBeNull();
      expect(
        buildUpdateWorkLogRequest({
          description: "  Updated description  ",
          hoursText: "4",
          hourlyRateText: "75",
        }),
      ).toEqual({
        description: "Updated description",
        hoursWorked: 4,
        hourlyRate: 75,
      });
    });

    it("finds an entry by words in its extra detail", () => {
      const entries = [
        {
          id: "a",
          date: "2026-11-01",
          invoiceId: null,
          description: "Review",
          clientName: null,
          notes: "Checkout bug",
        },
        {
          id: "b",
          date: "2026-11-01",
          invoiceId: null,
          description: "Build",
          clientName: null,
          notes: null,
        },
      ];
      expect(filterWorkLogEntries(entries, "all", "checkout").map((e) => e.id)).toEqual(["a"]);
    });

    describe("client and date range narrowing", () => {
      const rows = [
        row("a", "2026-08-01", "Acme"),
        row("b", "2026-08-15", " acme "),
        row("c", "2026-09-01", "Beta", true),
        row("d", "2026-09-30", null),
        row("e", "2026-10-01", "  "),
      ];
      const ids = (narrow: Parameters<typeof filterWorkLogEntries>[3]) =>
        filterWorkLogEntries(rows, "all", "", narrow).map((e) => e.id);

      it("lists each client once, A to Z, and says when some entries have none", () => {
        // "Acme" and "acme" differ in case only: both are listed, as the backend keeps both.
        const { clients, hasNoClient } = listWorkLogClients(rows);
        expect(clients).toHaveLength(3);
        expect(clients.at(-1)).toBe("Beta");
        expect(new Set(clients)).toEqual(new Set(["Acme", "acme", "Beta"]));
        expect(hasNoClient).toBe(true);
        expect(listWorkLogClients([row("x", "2026-01-01", "Zed")])).toEqual({
          clients: ["Zed"],
          hasNoClient: false,
        });
      });

      it("starts a new invoice with the client of the newest entry that names one", () => {
        // The two newest rows name no client, so 1 September's is the newest that does.
        expect(newestEntryClient(rows)).toBe("Beta");
        expect(newestEntryClient([...rows].reverse())).toBe("Beta");
        expect(newestEntryClient(rows.slice(0, 2))).toBe("acme");
        // Two on one day: the first in the list stays.
        expect(
          newestEntryClient([row("x", "2026-01-01", "Zed"), row("y", "2026-01-01", "Yan")]),
        ).toBe("Zed");
        expect(newestEntryClient(rows.slice(3))).toBeNull();
        expect(newestEntryClient([])).toBeNull();
      });

      it("offers a draft invoice only the clients with work still to bill", () => {
        // Beta's only entry is billed.
        const { clients, hasNoClient } = listClientsToBill(rows);
        expect(new Set(clients)).toEqual(new Set(["Acme", "acme"]));
        expect(hasNoClient).toBe(true);
      });

      it("opens a draft invoice on the list's client, else on the newest work to bill", () => {
        expect(startInvoiceClient(rows, { client: "Acme" })).toBe("Acme");
        expect(startInvoiceClient(rows, { client: WORK_LOG_NO_CLIENT })).toBe(WORK_LOG_NO_CLIENT);
        // Beta has nothing left to bill, so it counts as none chosen: 15 August's is the newest.
        expect(startInvoiceClient(rows, { client: "Beta" })).toBe("acme");
        expect(startInvoiceClient(rows, {})).toBe("acme");
        expect(startInvoiceClient(rows, { toDate: "2026-08-01" })).toBe("Acme");
        expect(startInvoiceClient(rows, { fromDate: "2026-09-30" })).toBe(WORK_LOG_ALL_CLIENTS);
      });

      it("ticks a chosen client's work to bill in the dates shown, and names them", () => {
        expect(pickInvoiceClient(rows, { client: "acme" })).toEqual({
          clientName: "acme",
          workIds: ["b"],
        });
        expect(pickInvoiceClient(rows, { client: "acme", toDate: "2026-08-01" })).toEqual({
          clientName: "acme",
          workIds: [],
        });
        for (const client of [undefined, WORK_LOG_NO_CLIENT, "Beta"]) {
          expect(pickInvoiceClient(rows, { client })).toEqual({ clientName: "", workIds: null });
        }
      });

      it("narrows to one client by its trimmed name, or to entries with none", () => {
        expect(ids({ client: "Acme" })).toEqual(["a"]);
        expect(ids({ client: "acme" })).toEqual(["b"]);
        expect(ids({ client: WORK_LOG_NO_CLIENT })).toEqual(["d", "e"]);
        expect(ids({ client: WORK_LOG_ALL_CLIENTS })).toEqual(["a", "b", "c", "d", "e"]);
      });

      it("keeps a client filter only while some entry still names it, else every client", () => {
        const choices = { clients: ["Acme", "Beta"], hasNoClient: false };
        expect(workLogClientFilterValue("Beta", choices)).toBe("Beta");
        expect(workLogClientFilterValue("Gone Ltd", choices)).toBe(WORK_LOG_ALL_CLIENTS);
        expect(workLogClientFilterValue(WORK_LOG_ALL_CLIENTS, choices)).toBe(WORK_LOG_ALL_CLIENTS);
        expect(workLogClientFilterValue(WORK_LOG_NO_CLIENT, choices)).toBe(WORK_LOG_ALL_CLIENTS);
        expect(
          workLogClientFilterValue(WORK_LOG_NO_CLIENT, { ...choices, hasNoClient: true }),
        ).toBe(WORK_LOG_NO_CLIENT);
      });

      it("keeps both ends of the date range, and an empty end is open", () => {
        expect(ids({ fromDate: "2026-08-15", toDate: "2026-09-30" })).toEqual(["b", "c", "d"]);
        expect(ids({ fromDate: "2026-09-01" })).toEqual(["c", "d", "e"]);
        expect(ids({ toDate: "2026-08-01", fromDate: "" })).toEqual(["a"]);
      });
    });

    describe("select all shown", () => {
      it("adds what is shown, then clears it, leaving selections not shown alone", () => {
        const picked = toggleAllShownWorkLogSelection(["z"], ["a", "b"]);
        expect(picked).toEqual(["z", "a", "b"]);
        expect(workLogShownSelection(picked, ["a", "b"])).toBe("all");
        expect(toggleAllShownWorkLogSelection(picked, ["a", "b"])).toEqual(["z"]);
      });

      it("fills the rest when some are picked, and reports a part selection", () => {
        expect(workLogShownSelection(["b"], ["a", "b"])).toBe("some");
        expect(toggleAllShownWorkLogSelection(["b"], ["a", "b"])).toEqual(["b", "a"]);
        expect(workLogShownSelection([], ["a"])).toBe("none");
        expect(workLogShownSelection([], [])).toBe("none");
      });

      it("stops at the most one invoice takes, then a second click clears what it added", () => {
        // 205 shown, the limit is 200: the first click takes e0 to e199 and the box reads ticked.
        const shown = Array.from({ length: 205 }, (_, i) => `e${i}`);
        const first = toggleAllShownWorkLogSelection([], shown);
        expect(first).toHaveLength(200);
        expect(first.at(-1)).toBe("e199");
        expect(workLogShownSelection(first, shown)).toBe("all");
        expect(toggleAllShownWorkLogSelection(first, shown)).toEqual([]);
      });

      it("one under the limit with some shown picked is a part selection, and fills to the limit", () => {
        // 199 picked of 205 shown: one more fits, so the box shows a dash and a click adds e199.
        const shown = Array.from({ length: 205 }, (_, i) => `e${i}`);
        const picked = shown.slice(0, 199);
        expect(workLogShownSelection(picked, shown)).toBe("some");
        const next = toggleAllShownWorkLogSelection(picked, shown);
        expect(next).toHaveLength(200);
        expect(next.at(-1)).toBe("e199");
      });

      it("clears the shown ones when the limit is already reached by entries not shown", () => {
        // 200 hidden picks fill the invoice: adding "a" cannot happen, so the click clears "a" (not picked) and keeps the rest.
        const hidden = Array.from({ length: 200 }, (_, i) => `h${i}`);
        expect(workLogShownSelection(hidden, ["a"])).toBe("none");
        expect(toggleAllShownWorkLogSelection(hidden, ["a"])).toEqual(hidden);
        // With one shown one picked at the limit, the box reads ticked and a click clears it.
        const atLimit = [...hidden.slice(1), "a"];
        expect(workLogShownSelection(atLimit, ["a", "b"])).toBe("all");
        expect(toggleAllShownWorkLogSelection(atLimit, ["a", "b"])).toEqual(hidden.slice(1));
      });
    });

    it("checks the date worked when one is given, as the phone does", () => {
      const base = { description: "Work", hoursText: "1", hourlyRateText: "10" };
      expect(validateWorkLogFields({ ...base, date: "2026-02-30" }).date).toBe(
        "Enter a valid date worked.",
      );
      expect(validateWorkLogFields({ ...base, date: "" }).date).toBe("Enter a valid date worked.");
      expect(validateWorkLogFields({ ...base, date: "2026-02-28" }).date).toBeUndefined();
      expect(validateWorkLogFields(base).date).toBeUndefined();
    });

    it("carries the optional extra detail on work log adds and edits", () => {
      const add = {
        date: "2026-11-21",
        description: "API audit",
        hoursText: "1",
        hourlyRateText: "90",
        clientName: "",
      };
      expect(buildCreateWorkLogRequest({ ...add, notes: "  Line one\nLine two  " })?.notes).toBe(
        "Line one\nLine two",
      );
      expect(buildCreateWorkLogRequest({ ...add, notes: "   " })?.notes).toBeNull();

      const edit = { description: "Fix", hoursText: "1", hourlyRateText: "50" };
      // Left out, the saved detail is left as it is; empty clears it.
      expect(buildUpdateWorkLogRequest(edit)).not.toHaveProperty("notes");
      expect(buildUpdateWorkLogRequest({ ...edit, notes: "" })?.notes).toBeNull();
      expect(buildUpdateWorkLogRequest({ ...edit, notes: " Kept " })?.notes).toBe("Kept");

      const tooLong = "x".repeat(2001);
      expect(validateWorkLogFields({ ...edit, notes: tooLong }).notes).toBe(
        INVOICING_FIELD_MESSAGES.workNotesTooLong,
      );
      expect(buildCreateWorkLogRequest({ ...add, notes: tooLong })).toBeNull();
      expect(validateWorkLogFields({ ...edit, notes: "x".repeat(2000) }).notes).toBeUndefined();
    });

    it("builds create and update draft invoice requests", () => {
      expect(
        buildCreateInvoiceRequest({
          selectedEntryIds: [],
          clientName: "Client X",
          clientEmail: "",
          clientAddress: "",
          issueDate: "2026-11-21",
          vatRateText: "",
          notes: "",
        }),
      ).toBeNull();
      expect(
        buildCreateInvoiceRequest({
          selectedEntryIds: ["w1"],
          clientName: "   ",
          clientEmail: "",
          clientAddress: "",
          issueDate: "2026-11-21",
          vatRateText: "",
          notes: "",
        }),
      ).toBeNull();

      expect(
        buildCreateInvoiceRequest({
          selectedEntryIds: ["w1"],
          clientName: "  Client X  ",
          clientEmail: "  billing@clientx.example  ",
          clientAddress: "   ",
          issueDate: "2026-11-21",
          vatRateText: "105",
          notes: "  BACS only  ",
        }),
      ).toBeNull();
      expect(
        buildCreateInvoiceRequest({
          selectedEntryIds: ["w1"],
          clientName: "  Client X  ",
          clientEmail: "  billing@clientx.example  ",
          clientAddress: "   ",
          issueDate: "2026-11-21",
          vatRateText: "-5",
          notes: "  BACS only  ",
        }),
      ).toBeNull();
      expect(
        buildCreateInvoiceRequest({
          selectedEntryIds: ["w1"],
          clientName: "  Client X  ",
          clientEmail: "  billing@clientx.example  ",
          clientAddress: "   ",
          issueDate: "2026-11-21",
          vatRateText: "abc",
          notes: "  BACS only  ",
        }),
      ).toBeNull();

      expect(
        buildCreateInvoiceRequest({
          selectedEntryIds: ["w1"],
          clientName: "  Client X  ",
          clientEmail: "  billing@clientx.example  ",
          clientAddress: "   ",
          issueDate: "2026-11-21",
          vatRateText: "   ",
          notes: "  BACS only  ",
        }),
      ).toEqual({
        workLogEntryIds: ["w1"],
        clientName: "Client X",
        clientEmail: "billing@clientx.example",
        clientAddress: null,
        issueDate: "2026-11-21",
        vatRatePct: null,
        notes: "BACS only",
      });

      expect(
        buildCreateInvoiceRequest({
          selectedEntryIds: ["w1"],
          clientName: "Client Y",
          clientEmail: " ",
          clientAddress: " 1 Road ",
          issueDate: "2026-11-21",
          vatRateText: "20",
          notes: " ",
        }),
      ).toEqual({
        workLogEntryIds: ["w1"],
        clientName: "Client Y",
        clientEmail: null,
        clientAddress: "1 Road",
        issueDate: "2026-11-21",
        vatRatePct: 20,
        notes: null,
      });

      expect(
        buildUpdateInvoiceRequest({ clientName: "  ", vatRateText: "20", notes: "" }),
      ).toBeNull();
      expect(
        buildUpdateInvoiceRequest({ clientName: "Client Z", vatRateText: "105", notes: "" }),
      ).toBeNull();
      expect(
        buildUpdateInvoiceRequest({ clientName: "Client Z", vatRateText: "-1", notes: "" }),
      ).toBeNull();
      expect(
        buildUpdateInvoiceRequest({ clientName: "Client Z", vatRateText: "abc", notes: "" }),
      ).toBeNull();
      expect(
        buildUpdateInvoiceRequest({
          clientName: "  Renamed Client  ",
          vatRateText: "5",
          notes: "   ",
        }),
      ).toEqual({
        clientName: "Renamed Client",
        vatRatePct: 5,
        notes: null,
      });
      expect(
        buildUpdateInvoiceRequest({
          clientName: "Client Z",
          vatRateText: "",
          notes: "  Note  ",
        }),
      ).toEqual({
        clientName: "Client Z",
        vatRatePct: null,
        notes: "Note",
      });
    });

    const settingsInput = {
      defaultHourlyRateText: "",
      businessName: "",
      businessAddress: "",
      businessEmail: "",
      vatNumber: "",
      invoicePrefix: "INV-",
      nextInvoiceSequenceText: "1",
      defaultPaymentTermsDaysText: "30",
    };

    it("builds the settings update request; a blank prefix is saved as INV-", () => {
      expect(
        buildUpdateInvoicingSettingsRequest({
          ...settingsInput,
          businessName: "   ",
          businessEmail: "  a@b.uk ",
          vatNumber: "   ",
          invoicePrefix: "   ",
        }),
      ).toEqual({
        defaultHourlyRate: null,
        businessName: null,
        businessAddress: null,
        businessEmail: "a@b.uk",
        vatNumber: null,
        invoicePrefix: "INV-",
        nextInvoiceSequence: 1,
        defaultPaymentTermsDays: 30,
      });

      expect(
        buildUpdateInvoicingSettingsRequest({
          defaultHourlyRateText: "95",
          businessName: "  Studio ",
          businessAddress: " 1 High St ",
          businessEmail: "",
          vatNumber: " GB999 ",
          invoicePrefix: " AC- ",
          nextInvoiceSequenceText: "7",
          defaultPaymentTermsDaysText: "0",
        }),
      ).toEqual({
        defaultHourlyRate: 95,
        businessName: "Studio",
        businessAddress: "1 High St",
        businessEmail: null,
        vatNumber: "GB999",
        invoicePrefix: "AC-",
        nextInvoiceSequence: 7,
        defaultPaymentTermsDays: 0,
      });
    });

    it.each([
      [
        "sequence 0",
        { nextInvoiceSequenceText: "0" },
        "nextInvoiceSequence",
        "nextInvoiceSequence",
      ],
      [
        "sequence unreadable",
        { nextInvoiceSequenceText: "abc" },
        "nextInvoiceSequence",
        "nextInvoiceSequence",
      ],
      [
        "sequence blank",
        { nextInvoiceSequenceText: " " },
        "nextInvoiceSequence",
        "nextInvoiceSequence",
      ],
      [
        "sequence a decimal",
        { nextInvoiceSequenceText: "2.5" },
        "nextInvoiceSequence",
        "nextInvoiceSequence",
      ],
      [
        "sequence past the max",
        { nextInvoiceSequenceText: "1000000000" },
        "nextInvoiceSequence",
        "nextInvoiceSequence",
      ],
      [
        "terms -1",
        { defaultPaymentTermsDaysText: "-1" },
        "defaultPaymentTermsDays",
        "defaultPaymentTermsDays",
      ],
      [
        "terms unreadable",
        { defaultPaymentTermsDaysText: "abc" },
        "defaultPaymentTermsDays",
        "defaultPaymentTermsDays",
      ],
      [
        "terms 366",
        { defaultPaymentTermsDaysText: "366" },
        "defaultPaymentTermsDays",
        "defaultPaymentTermsDays",
      ],
      [
        "terms a decimal",
        { defaultPaymentTermsDaysText: "14.5" },
        "defaultPaymentTermsDays",
        "defaultPaymentTermsDays",
      ],
      [
        "rate with three decimals",
        { defaultHourlyRateText: "95.505" },
        "defaultHourlyRate",
        "defaultHourlyRate",
      ],
      [
        "rate of 10 billion",
        { defaultHourlyRateText: "10000000000" },
        "defaultHourlyRate",
        "defaultHourlyRate",
      ],
      ["prefix of 21", { invoicePrefix: "A".repeat(21) }, "invoicePrefix", "invoicePrefixTooLong"],
      ["business email", { businessEmail: "studio@" }, "businessEmail", "businessEmail"],
      [
        "business name of 201",
        { businessName: "a".repeat(201) },
        "businessName",
        "businessNameTooLong",
      ],
      [
        "business address of 501",
        { businessAddress: "a".repeat(501) },
        "businessAddress",
        "businessAddressTooLong",
      ],
      ["VAT number of 33", { vatNumber: "G".repeat(33) }, "vatNumber", "vatNumberTooLong"],
    ] as const)("refuses %s with a field line and builds nothing", (_label, change, field, key) => {
      const input = { ...settingsInput, ...change };
      const errors = validateInvoicingSettingsFields(input);
      expect(Object.keys(errors)).toEqual([field]);
      expect(errors[field]).toBe(INVOICING_FIELD_MESSAGES[key]);
      expect(buildUpdateInvoicingSettingsRequest(input)).toBeNull();
    });

    it("accepts the contract's edges for the settings", () => {
      const input = {
        ...settingsInput,
        defaultHourlyRateText: "9999999999.99",
        invoicePrefix: "A".repeat(20),
        nextInvoiceSequenceText: "999999999",
        defaultPaymentTermsDaysText: "365",
      };
      expect(validateInvoicingSettingsFields(input)).toEqual({});
      expect(buildUpdateInvoicingSettingsRequest(input)).toMatchObject({
        defaultHourlyRate: 9_999_999_999.99,
        nextInvoiceSequence: 999_999_999,
        defaultPaymentTermsDays: 365,
      });
    });
  });

  describe("contract limits", () => {
    it("reads hours from 0 to 10,000 with at most two decimals", () => {
      expect(parseHoursWorkedText("10000")).toBe(10_000);
      expect(parseHoursWorkedText("7.25")).toBe(7.25);
      expect(parseHoursWorkedText("10000.01")).toBeNull();
      expect(parseHoursWorkedText("1.255")).toBeNull();
      expect(parseHoursWorkedText("-1")).toBeNull();
    });

    it("reads money below 10 billion with at most two decimals", () => {
      expect(parseMoneyText("0")).toBe(0);
      expect(parseMoneyText("9999999999.99")).toBe(9_999_999_999.99);
      expect(parseMoneyText("10000000000")).toBeNull();
      expect(parseMoneyText("12.345")).toBeNull();
    });

    it("reads whole numbers in a range, digits only", () => {
      expect(parseWholeNumberText(" 14 ", 0, 365)).toBe(14);
      expect(parseWholeNumberText("1e2", 0, 365)).toBeNull();
      expect(parseWholeNumberText("+5", 0, 365)).toBeNull();
      expect(parseWholeNumberText("", 0, 365)).toBeNull();
    });

    it("accepts a blank email or one the contract accepts", () => {
      expect(isValidOptionalEmailText("  ")).toBe(true);
      expect(isValidOptionalEmailText(" accounts@client.co.uk ")).toBe(true);
      expect(isValidOptionalEmailText("accounts@client")).toBe(false);
      expect(isValidOptionalEmailText("a@@b.uk")).toBe(false);
      expect(isValidOptionalEmailText(`${"a".repeat(250)}@b.uk`)).toBe(false);
    });

    it("gives work log field lines for every bound, and builds nothing", () => {
      const errors = validateWorkLogFields({
        description: "d".repeat(501),
        hoursText: "10000.5",
        hourlyRateText: "50.123",
        clientName: "c".repeat(201),
      });
      expect(errors).toEqual({
        description: INVOICING_FIELD_MESSAGES.descriptionTooLong,
        hours: INVOICING_FIELD_MESSAGES.hours,
        rate: INVOICING_FIELD_MESSAGES.rate,
        clientName: INVOICING_FIELD_MESSAGES.clientNameTooLong,
      });
      expect(
        buildCreateWorkLogRequest({
          date: "2026-11-18",
          description: "Work",
          hoursText: "1",
          hourlyRateText: "50",
          clientName: "c".repeat(201),
        }),
      ).toBeNull();
      expect(
        buildUpdateWorkLogRequest({
          description: "Work",
          hoursText: "1.255",
          hourlyRateText: "50",
        }),
      ).toBeNull();
      expect(hasFieldErrors({})).toBe(false);
    });

    it("gives invoice field lines for every bound, and builds nothing", () => {
      const errors = validateInvoiceFields({
        clientName: "c".repeat(201),
        clientEmail: "nope",
        clientAddress: "a".repeat(501),
        vatRateText: "20.001",
        notes: "n".repeat(2001),
      });
      expect(errors).toEqual({
        clientName: INVOICING_FIELD_MESSAGES.clientNameTooLong,
        clientEmail: INVOICING_FIELD_MESSAGES.clientEmail,
        clientAddress: INVOICING_FIELD_MESSAGES.clientAddressTooLong,
        vatRate: INVOICING_FIELD_MESSAGES.vatRate,
        notes: INVOICING_FIELD_MESSAGES.notesTooLong,
      });
      expect(
        buildCreateInvoiceRequest({
          selectedEntryIds: ["e1"],
          clientName: "Client",
          clientEmail: "nope",
          clientAddress: "",
          issueDate: "2026-11-18",
          vatRateText: "",
          notes: "",
        }),
      ).toBeNull();
      expect(
        buildUpdateInvoiceRequest({
          clientName: "Client",
          vatRateText: "",
          notes: "n".repeat(2001),
        }),
      ).toBeNull();
    });
  });

  describe("CSV export mapping and file names", () => {
    it("formats file names and exports work log and invoice CSVs", () => {
      expect(workLogsCsvFileName("2026-11-21")).toBe("work-log-2026-11-21.csv");
      expect(invoicesCsvFileName("2026-11-21")).toBe("invoices-2026-11-21.csv");

      const billed = makeWorkLog({
        id: "w1",
        date: "2026-11-05",
        description: "Billed item",
        hoursWorked: 5,
        hourlyRate: 80,
        amount: 400,
        clientName: "Albion Retail",
        invoiceId: "inv-1",
      });
      const unbilled = makeWorkLog({
        id: "w2",
        date: "2026-11-18",
        description: "Unbilled item",
        hoursWorked: 2,
        hourlyRate: 75,
        amount: 150,
        clientName: null,
        invoiceId: null,
      });
      const orphanBilled = makeWorkLog({
        id: "w3",
        date: "2026-11-19",
        description: "Orphan billed",
        hoursWorked: 1,
        hourlyRate: 50,
        amount: 50,
        clientName: null,
        invoiceId: "missing-inv",
      });

      const invoiceNumberById = new Map([["inv-1", "INV-0001"]]);

      expect(mapWorkLogsToCsvRows([billed, unbilled, orphanBilled], invoiceNumberById)).toEqual([
        {
          date: "2026-11-05",
          description: "Billed item",
          hoursWorked: 5,
          hourlyRate: 80,
          amount: 400,
          invoiceNumber: "INV-0001",
          status: "billed",
          clientName: "Albion Retail",
        },
        {
          date: "2026-11-18",
          description: "Unbilled item",
          hoursWorked: 2,
          hourlyRate: 75,
          amount: 150,
          invoiceNumber: null,
          status: "unbilled",
          clientName: null,
        },
        {
          date: "2026-11-19",
          description: "Orphan billed",
          hoursWorked: 1,
          hourlyRate: 50,
          amount: 50,
          invoiceNumber: null,
          status: "billed",
          clientName: null,
        },
      ]);

      expect(buildWorkLogsCsvExport([billed], invoiceNumberById, "2026-11-21")).toEqual({
        fileName: "work-log-2026-11-21.csv",
        content: [
          "date,description,hoursWorked,hourlyRate,amount,invoiceNumber,status,clientName",
          "2026-11-05,Billed item,5.00,80.00,400.00,INV-0001,billed,Albion Retail",
        ].join("\r\n"),
      });

      const inv = makeInvoice({
        id: "inv-1",
        invoiceNumber: "INV-0001",
        status: "paid",
        clientName: "Albion Retail",
        issueDate: "2026-11-06",
        dueDate: "2026-12-06",
        paidDate: "2026-11-20",
        taxYear: "2026/27",
        totalHours: 5,
        subtotal: 400,
        vatRatePct: null,
        vatAmount: 0,
        total: 400,
      });
      expect(mapInvoicesToCsvRows([inv])).toHaveLength(1);
      expect(buildInvoicesCsvExport([inv], "2026-11-21")).toEqual({
        fileName: "invoices-2026-11-21.csv",
        content: [
          "invoiceNumber,status,clientName,issueDate,dueDate,paidDate,taxYear,totalHours,subtotal,vatRatePct,vatAmount,total",
          "INV-0001,paid,Albion Retail,2026-11-06,2026-12-06,2026-11-20,2026/27,5.00,400.00,,0.00,400.00",
        ].join("\r\n"),
      });
    });
  });

  describe("print model", () => {
    it("uses 'Self-employed invoice' fallback when businessName is null and maps optional fields", () => {
      expect(DEFAULT_PRINT_BUSINESS_NAME).toBe("Self-employed invoice");
      const entry = makeWorkLog({
        id: "w1",
        date: "2026-11-05",
        description: "Billed item",
        hoursWorked: 5,
        hourlyRate: 80,
        amount: 400,
        invoiceId: "inv-1",
      });
      const invoiceWithOptional = makeInvoice({
        id: "inv-1",
        status: "paid",
        paidDate: "2026-11-20",
        vatRatePct: 20,
        vatAmount: 80,
        subtotal: 400,
        total: 480,
        notes: "BACS",
        entries: [entry],
      });

      expect(buildInvoicePrintModel(invoiceWithOptional, baseSettings)).toEqual({
        invoiceNumber: "INV-0001",
        status: "paid",
        issueDate: "2026-11-06",
        dueDate: "2026-12-06",
        paidDate: "2026-11-20",
        businessName: "Studio North Ltd",
        businessAddress: "14 King Street, Manchester",
        businessEmail: "billing@studionorth.example",
        vatNumber: "GB123456789",
        clientName: "Albion Retail",
        clientEmail: "finance@albion.example",
        clientAddress: "10 High Street, Leeds",
        lines: [
          {
            id: "w1",
            date: "2026-11-05",
            description: "Billed item",
            detail: null,
            hoursWorked: 5,
            hoursFormatted: "5.00",
            hourlyRate: 80,
            hourlyRateFormatted: "£80.00",
            amount: 400,
            amountFormatted: "£400.00",
          },
        ],
        rate: { kind: "single", hourlyRate: 80, hourlyRateFormatted: "£80.00" },
        hasExtraDetail: false,
        // The invoice's stored total hours (makeInvoice's 10), not a sum of the lines.
        totalHoursFormatted: "10.00",
        subtotal: 400,
        showVat: true,
        vatRatePct: 20,
        vatLabel: "VAT (20%)",
        vatAmount: 80,
        total: 480,
        // Whole pounds still print with pence on an invoice.
        subtotalFormatted: "£400.00",
        vatAmountFormatted: "£80.00",
        totalFormatted: "£480.00",
        notes: "BACS",
      });

      const bareInvoice = makeInvoice({
        id: "inv-2",
        paidDate: null,
        clientEmail: "",
        clientAddress: null,
        vatRatePct: null,
        vatAmount: 0,
        notes: "",
        entries: [],
      });
      expect(
        buildInvoicePrintModel(bareInvoice, {
          businessName: null,
          businessAddress: "",
          businessEmail: null,
          vatNumber: "",
        }),
      ).toMatchObject({
        businessName: "Self-employed invoice",
        businessAddress: null,
        businessEmail: null,
        vatNumber: null,
        paidDate: null,
        clientEmail: null,
        clientAddress: null,
        showVat: false,
        notes: null,
      });
    });
  });

  describe("print model: rate shown once or per line", () => {
    it("shows the rate once when every line bills the same rate", () => {
      // Three lines at £36 an hour: one rate, so no Rate column.
      const lines = [{ hourlyRate: 36 }, { hourlyRate: 36 }, { hourlyRate: 36.0 }];
      expect(invoiceRateDisplay(lines)).toEqual({
        kind: "single",
        hourlyRate: 36,
        hourlyRateFormatted: "£36.00",
      });
    });

    it("adds a Rate column when any line's rate differs by a penny", () => {
      // £36.00 and £36.01 differ by 1p, the smallest step that counts.
      expect(invoiceRateDisplay([{ hourlyRate: 36 }, { hourlyRate: 36.01 }])).toEqual({
        kind: "perLine",
      });
      // The odd one out last, so a check of the first two lines alone would miss it.
      expect(
        invoiceRateDisplay([{ hourlyRate: 50 }, { hourlyRate: 50 }, { hourlyRate: 45 }]),
      ).toEqual({ kind: "perLine" });
    });

    it("counts rates the same once rounded to the penny", () => {
      // 36.004 rounds half-up to £36.00, so it is the same printed rate as 36.
      expect(invoiceRateDisplay([{ hourlyRate: 36 }, { hourlyRate: 36.004 }])).toEqual({
        kind: "single",
        hourlyRate: 36,
        hourlyRateFormatted: "£36.00",
      });
    });

    it("has no rate when the invoice has no lines", () => {
      expect(invoiceRateDisplay([])).toEqual({ kind: "none" });
    });

    it("puts the rate rule and the invoice's hours total on the print model", () => {
      const invoice = makeInvoice({
        id: "inv-mixed",
        // 1.50 + 3.25 + 0.10 = 4.85 hours, as the invoice stores it.
        totalHours: 4.85,
        entries: [
          makeWorkLog({ id: "a", hoursWorked: 1.5, hourlyRate: 36, amount: 54 }),
          makeWorkLog({ id: "b", hoursWorked: 3.25, hourlyRate: 40, amount: 130 }),
          makeWorkLog({ id: "c", hoursWorked: 0.1, hourlyRate: 36, amount: 3.6 }),
        ],
      });
      const model = buildInvoicePrintModel(invoice, baseSettings);
      expect(model.rate).toEqual({ kind: "perLine" });
      expect(model.totalHoursFormatted).toBe("4.85");
    });

    it("has no hours total when the invoice has no lines", () => {
      expect(
        buildInvoicePrintModel(
          makeInvoice({ id: "inv-void", entries: [], totalHours: 0 }),
          baseSettings,
        ),
      ).toMatchObject({ rate: { kind: "none" }, totalHoursFormatted: null });
    });
  });

  describe("print model: money with pence and the VAT label", () => {
    it("prints every figure with pence, whole pounds included", () => {
      expect(formatInvoicePrintMoney(36)).toBe("£36.00");
      expect(formatInvoicePrintMoney(0)).toBe("£0.00");
      expect(formatInvoicePrintMoney(1250.5)).toBe("£1,250.50");
      expect(formatInvoicePrintMoney(1_234_567.89)).toBe("£1,234,567.89");
    });

    it("rounds half-up to the penny as invoices round money", () => {
      // 2.675 is 2.67499... in binary; invoices round it half-up to £2.68 (roundHalfUpPence).
      expect(formatInvoicePrintMoney(2.675)).toBe("£2.68");
      expect(formatInvoicePrintMoney(36.004)).toBe("£36.00");
    });

    it("signs a negative with a hyphen-minus and never prints minus zero", () => {
      expect(formatInvoicePrintMoney(-5)).toBe("-£5.00");
      expect(formatInvoicePrintMoney(-0.001)).toBe("£0.00");
    });

    it("names the VAT row with the rate formatted en-GB", () => {
      expect(invoiceVatRateLabel(20)).toBe("VAT (20%)");
      expect(invoiceVatRateLabel(17.5)).toBe("VAT (17.5%)");
      expect(invoiceVatRateLabel(0)).toBe("VAT (0%)");
      // A rate over 1,000 would group its thousands as en-GB does.
      expect(invoiceVatRateLabel(1000)).toBe("VAT (1,000%)");
    });

    it("puts the formatted line, rate and total figures on the model", () => {
      // 1.5 h at £36 = £54; 0.25 h at £40 = £10; subtotal £64, VAT 20% £12.80, total £76.80.
      const model = buildInvoicePrintModel(
        makeInvoice({
          id: "inv-pence",
          subtotal: 64,
          vatRatePct: 20,
          vatAmount: 12.8,
          total: 76.8,
          entries: [
            makeWorkLog({ id: "a", hoursWorked: 1.5, hourlyRate: 36, amount: 54 }),
            makeWorkLog({ id: "b", hoursWorked: 0.25, hourlyRate: 40, amount: 10 }),
          ],
        }),
        baseSettings,
      );
      expect(model.lines.map((line) => [line.hourlyRateFormatted, line.amountFormatted])).toEqual([
        ["£36.00", "£54.00"],
        ["£40.00", "£10.00"],
      ]);
      expect(model).toMatchObject({
        vatLabel: "VAT (20%)",
        subtotalFormatted: "£64.00",
        vatAmountFormatted: "£12.80",
        totalFormatted: "£76.80",
      });
    });

    it("has no VAT label when the invoice charges no VAT", () => {
      expect(
        buildInvoicePrintModel(makeInvoice({ id: "inv-novat", vatRatePct: null }), baseSettings),
      ).toMatchObject({ showVat: false, vatLabel: null });
    });
  });

  describe("print model: extra detail", () => {
    const invoice = makeInvoice({
      id: "inv-detail",
      entries: [
        makeWorkLog({ id: "a", description: "Checkout fix", notes: "  Fixed the script.  " }),
        makeWorkLog({ id: "b", description: "Landing page", notes: "   " }),
        makeWorkLog({ id: "c", description: "Referral page", notes: null }),
      ],
    });

    it("prints descriptions only by default", () => {
      const model = buildInvoicePrintModel(invoice, baseSettings);
      expect(model.lines.map((line) => line.detail)).toEqual([null, null, null]);
      expect(model.hasExtraDetail).toBe(true);
    });

    it("prints each line's trimmed detail under it when asked, and none for blank notes", () => {
      const model = buildInvoicePrintModel(invoice, baseSettings, { showExtraDetail: true });
      expect(model.lines.map((line) => line.detail)).toEqual(["Fixed the script.", null, null]);
    });

    it("finds extra detail on any entry with non-blank notes", () => {
      expect(invoiceHasExtraDetail([{ notes: null }, { notes: "  x " }])).toBe(true);
      expect(invoiceHasExtraDetail([{ notes: null }, { notes: "\n " }, {}])).toBe(false);
      expect(invoiceHasExtraDetail([])).toBe(false);
    });

    it("says there is no extra detail when every note is blank", () => {
      const plain = makeInvoice({
        id: "inv-plain",
        entries: [makeWorkLog({ id: "a", notes: " " }), makeWorkLog({ id: "b", notes: null })],
      });
      expect(buildInvoicePrintModel(plain, baseSettings, { showExtraDetail: true })).toMatchObject({
        hasExtraDetail: false,
      });
    });
  });

  describe("invoicePdfFileName", () => {
    it("names the phone's PDF after the invoice number", () => {
      expect(invoicePdfFileName("INV-0001")).toBe("invoice-INV-0001.pdf");
    });

    it("turns anything but ASCII letters and digits into one hyphen", () => {
      expect(invoicePdfFileName("Façade / 2026 #7")).toBe("invoice-Fa-ade-2026-7.pdf");
      expect(invoicePdfFileName("../../etc/passwd")).toBe("invoice-etc-passwd.pdf");
      expect(invoicePdfFileName("--INV--")).toBe("invoice-INV.pdf");
    });

    it("falls back to a plain name when nothing is left", () => {
      expect(invoicePdfFileName("")).toBe("invoice.pdf");
      expect(invoicePdfFileName("£ / ?")).toBe("invoice.pdf");
    });

    it("keeps the name short", () => {
      expect(invoicePdfFileName(`${"A".repeat(59)}-${"9".repeat(40)}`)).toBe(
        `invoice-${"A".repeat(59)}.pdf`,
      );
      expect(invoicePdfFileName("A".repeat(80))).toBe(`invoice-${"A".repeat(60)}.pdf`);
    });

    it("stays fast on a long run of hyphens (no backtracking pattern)", () => {
      const start = performance.now();
      expect(invoicePdfFileName(`${"-".repeat(100_000)}x`)).toBe("invoice-x.pdf");
      expect(performance.now() - start).toBeLessThan(500);
    });
  });

  describe("selectInvoicingPage", () => {
    it("builds the full saved half in one call", () => {
      const workLogs = [
        makeWorkLog({ id: "w1", hoursWorked: 2.5, hourlyRate: 60, amount: 150, invoiceId: null }),
        makeWorkLog({ id: "w2", hoursWorked: 1.25, hourlyRate: 50, amount: 62.5, invoiceId: null }),
      ];
      const invoices = [
        makeInvoice({
          id: "inv-1",
          invoiceNumber: "INV-0001",
          status: "issued",
          subtotal: 500,
          vatRatePct: 20,
          vatAmount: 100,
          total: 600,
        }),
        makeInvoice({
          id: "inv-2",
          invoiceNumber: "INV-0002",
          status: "paid",
          paidDate: "2026-11-20",
          subtotal: 400.5,
          vatRatePct: null,
          vatAmount: 0,
          total: 400.5,
          notes: null,
          taxRecordId: "tax-1",
        }),
      ];

      const saved = selectInvoicingPage(baseSettings, workLogs, invoices, "2026-11-21");

      expect(saved.currentTaxYear).toBe("2026/27");
      expect(saved.nextInvoiceNumber).toBe("INV-0003");
      expect(saved.workLogDefaults).toEqual({ hoursText: "1", hourlyRateText: "80" });
      expect(saved.invoiceCount).toBe(2);
      expect(saved.invoiceNumberById.get("inv-1")).toBe("INV-0001");
      expect(saved.invoiceNumberById.get("inv-2")).toBe("INV-0002");
      expect(saved.kpiItems).toEqual([
        { key: "unbilled-hours", hours: 3.75, hoursFormatted: "3.75", entryCount: 2 },
        {
          key: "unbilled-amount",
          amount: 212.5,
          fractionDigits: 2,
          draftAmount: 0,
          draftFractionDigits: 0,
          draftCount: 0,
        },
        { key: "outstanding-invoices", amount: 600, fractionDigits: 0, issuedCount: 1 },
        {
          key: "paid-in-tax-year",
          taxYear: "2026/27",
          amount: 400.5,
          fractionDigits: 2,
          subtotal: 400.5,
          subtotalFractionDigits: 2,
          paidCount: 1,
        },
      ]);
      expect(saved.invoices[0]?.showVat).toBe(true);
      expect(saved.invoices[0]?.actions.canMarkPaid).toBe(true);
      expect(saved.invoices[1]?.showVat).toBe(false);
      expect(saved.invoices[1]?.notes).toEqual({ hasNotes: false, text: null });
      expect(saved.invoices[1]?.actions.isSyncedToTax).toBe(true);
    });
  });
});

const fmt = (iso: string) => `formatted ${iso}`;

describe("paid date", () => {
  const issue = "2026-11-15";
  const today = "2026-12-09";

  it("accepts the issue date itself and today", () => {
    expect(checkPaidDate(issue, issue, today)).toBeNull();
    expect(checkPaidDate(today, issue, today)).toBeNull();
    expect(validatePaidDate(issue, issue, today, fmt)).toBeNull();
    expect(validatePaidDate(today, issue, today, fmt)).toBeNull();
  });

  it("refuses tomorrow", () => {
    expect(checkPaidDate("2026-12-10", issue, today)).toBe("afterToday");
    expect(validatePaidDate("2026-12-10", issue, today, fmt)).toBe(
      "The paid date cannot be after today.",
    );
  });

  it("refuses the day before the issue date, naming the formatted issue date", () => {
    expect(checkPaidDate("2026-11-14", issue, today)).toBe("beforeIssue");
    expect(validatePaidDate("2026-11-14", issue, today, fmt)).toBe(
      "The paid date cannot be before the issue date, formatted 2026-11-15.",
    );
  });

  it("refuses malformed and impossible dates", () => {
    for (const raw of [
      "",
      "2026-12",
      "09/12/2026",
      "2026-13-01",
      "2026-11-31",
      "2026-12-09T00:00",
      " 2026-12-09",
    ]) {
      expect(checkPaidDate(raw, issue, today)).toBe("invalid");
      expect(validatePaidDate(raw, issue, today, fmt)).toBe(PAID_DATE_MESSAGES.invalid);
    }
    expect(PAID_DATE_MESSAGES.invalid).toBe("Enter a valid paid date.");
  });

  it("knows 29 February only in a leap year", () => {
    expect(isIsoCalendarDate("2028-02-29")).toBe(true);
    expect(isIsoCalendarDate("2027-02-29")).toBe(false);
    expect(checkPaidDate("2028-02-29", "2028-02-01", "2028-03-01")).toBeNull();
    expect(checkPaidDate("2027-02-29", "2027-02-01", "2027-03-01")).toBe("invalid");
  });

  it("builds the tax year line for a real date only", () => {
    expect(paidDateTaxYearLine("2026-12-09")).toBe(
      "It will count as paid in the 2026/27 tax year.",
    );
    expect(paidDateTaxYearLine("2026-04-05")).toBe(
      "It will count as paid in the 2025/26 tax year.",
    );
    expect(paidDateTaxYearLine("2026-04-06")).toBe(
      "It will count as paid in the 2026/27 tax year.",
    );
    expect(paidDateTaxYearLine("2027-02-29")).toBeNull();
    expect(paidDateTaxYearLine("")).toBeNull();
  });

  it("builds the before-issue line from the formatted date", () => {
    expect(paidDateBeforeIssueMessage("15 Nov 2026")).toBe(
      "The paid date cannot be before the issue date, 15 Nov 2026.",
    );
  });
});

describe("an invoice's own number", () => {
  const draft = { clientName: "Albion Retail", vatRateText: "", notes: "" };
  const create = {
    ...draft,
    selectedEntryIds: ["w1"],
    clientEmail: "",
    clientAddress: "",
    issueDate: "2026-11-06",
  };

  it("steps the sequence over numbers already used, ignoring case", () => {
    expect(nextInvoiceNumberInSequence(baseSettings, ["inv-0003", "INV-0004", "2025-17"])).toEqual({
      invoiceNumber: "INV-0005",
      sequence: 5,
    });
    expect(isInvoiceNumberTaken(" inv-0003 ", ["INV-0003"])).toBe(true);
    expect(isInvoiceNumberTaken("INV-0003A", ["INV-0003"])).toBe(false);
  });

  it("tells a number the sequence gives from one typed by hand", () => {
    expect(isSequenceInvoiceNumber("INV-0003", "INV-")).toBe(true);
    expect(isSequenceInvoiceNumber("INV-", "INV-")).toBe(false);
    expect(isSequenceInvoiceNumber("INV-3A", "INV-")).toBe(false);
    expect(isSequenceInvoiceNumber("HARBOUR-1", "INV-")).toBe(false);
  });

  it("shows a next number no invoice has", () => {
    const page = selectInvoicingPage(
      baseSettings,
      [],
      [makeInvoice({ id: "i1", invoiceNumber: "INV-0003" })],
      "2026-11-21",
    );
    expect(page.nextInvoiceNumber).toBe("INV-0004");
  });

  it("sends a typed number trimmed, and leaves a blank one out so the next is taken", () => {
    expect(buildCreateInvoiceRequest({ ...create, invoiceNumber: "  2025-17 " })).toMatchObject({
      invoiceNumber: "2025-17",
    });
    expect(buildCreateInvoiceRequest({ ...create, invoiceNumber: "  " })).not.toHaveProperty(
      "invoiceNumber",
    );
    expect(buildUpdateInvoiceRequest({ ...draft, invoiceNumber: " 2025-18 " })).toMatchObject({
      invoiceNumber: "2025-18",
    });
    expect(buildUpdateInvoiceRequest(draft)).not.toHaveProperty("invoiceNumber");
  });

  it.each([
    ["", INVOICING_FIELD_MESSAGES.invoiceNumberMissing],
    ["x".repeat(51), INVOICING_FIELD_MESSAGES.invoiceNumberTooLong],
    ["2025\u200b17", INVOICING_FIELD_MESSAGES.invoiceNumberHidden],
    ["inv-0001", INVOICE_REFUSALS.numberTaken],
  ])("refuses %j on a draft and builds nothing", (invoiceNumber, line) => {
    const form = { ...draft, invoiceNumber, takenInvoiceNumbers: ["INV-0001"] };
    expect(validateInvoiceFields(form)).toEqual({ invoiceNumber: line });
    expect(buildUpdateInvoiceRequest(form)).toBeNull();
  });

  it("takes a number of 50 characters", () => {
    expect(validateInvoiceFields({ ...draft, invoiceNumber: "x".repeat(50) })).toEqual({});
  });
});

describe("a void invoice's lines", () => {
  const line = {
    date: "2026-11-18",
    description: "Design review",
    hoursWorked: 2,
    hourlyRate: 80,
    amount: 160,
    notes: null,
  };
  const kept = makeInvoice({ id: "i1", status: "void", totalHours: 2, voidedLines: [line] });

  it("are the ones kept when it was voided, on the card and in print", () => {
    expect(invoiceLines(kept)).toEqual([{ ...line, id: "voided-0" }]);
    expect(voidedLinesMissing(kept)).toBe(false);
    expect(buildInvoicePrintModel(kept, baseSettings)).toMatchObject({
      lines: [{ description: "Design review", hoursWorked: 2, amount: 160 }],
      totalHoursFormatted: "2.00",
    });
  });

  it("show no line for payment notes on the card, kept or not, which every other status has", () => {
    const [given, blank] = ["BACS", null].map((notes) =>
      selectInvoicingPage(
        baseSettings,
        [],
        (["draft", "issued", "paid", "void"] as const).map((status) => ({
          ...kept,
          status,
          notes,
        })),
        "2026-11-21",
      ).invoices.map((card) => card.notes),
    );
    const bacs = { hasNotes: true, text: "BACS" };
    const none = { hasNotes: false, text: null };
    expect(given).toEqual([bacs, bacs, bacs, null]);
    expect(blank).toEqual([none, none, none, null]);
  });

  it("print without the payment details, which every other status keeps", () => {
    const printed = (["draft", "issued", "paid", "void"] as const).map(
      (status) => buildInvoicePrintModel({ ...kept, status, notes: "BACS" }, baseSettings).notes,
    );
    expect(printed).toEqual(["BACS", "BACS", "BACS", null]);
  });

  it("are missing when they were not kept, and only on a void invoice", () => {
    expect(voidedLinesMissing({ status: "void", voidedLines: null })).toBe(true);
    expect(voidedLinesMissing({ status: "void", voidedLines: [] })).toBe(true);
    expect(voidedLinesMissing({ status: "issued", voidedLines: null })).toBe(false);
  });

  it("leave any other invoice showing its entries", () => {
    const entries = [makeWorkLog({ id: "w1" })];
    expect(invoiceLines({ status: "paid", entries, voidedLines: [line] })).toBe(entries);
  });
});

describe("shownInvoiceRefusal", () => {
  it("passes on only the engine's own lines", () => {
    for (const line of [
      ...Object.values(INVOICE_REFUSALS),
      ...Object.values(INVOICE_RESTORE_REFUSALS),
    ]) {
      expect(shownInvoiceRefusal(line)).toBe(line);
    }
    expect(shownInvoiceRefusal("raw server text")).toBeNull();
    expect(shownInvoiceRefusal(undefined)).toBeNull();
  });
});
