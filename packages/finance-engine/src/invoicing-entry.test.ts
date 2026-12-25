// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { getUkTaxYearForDate as rootGetUkTaxYearForDate } from "./index.js";
import { getUkTaxYearForDate as entryGetUkTaxYearForDate } from "./invoicing-entry.js";
import { getUkTaxYearForDate as calendarGetUkTaxYearForDate } from "./uk-tax-year-calendar.js";

/** Every module a file reaches through value imports and re-exports (type-only ones are erased). */
function reach(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) {
    return seen;
  }
  seen.add(file);
  const source = readFileSync(file, "utf8");
  for (const m of source.matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+"(\.[^"]+)"/gms)) {
    reach(resolve(dirname(file), (m[1] ?? "").replace(/\.js$/, ".ts")), seen);
  }
  return seen;
}

describe("the invoicing entry", () => {
  it("reaches invoicing/index, invoicing/page, invoicing/print and uk-tax-year-calendar but no vector, tax tables, take-home, health score or picture builder", () => {
    const files = [...reach(resolve(__dirname, "invoicing-entry.ts"))];
    // The exact set, so a new heavy import fails here even if it is not on the list below.
    const relative = files.map((f) => f.slice(resolve(__dirname).length + 1)).sort();
    expect(relative).toEqual([
      "invoicing-entry.ts",
      "invoicing/index.ts",
      "invoicing/page.ts",
      "invoicing/print.ts",
      "types.ts",
      "uk-tax-year-calendar.ts",
    ]);

    expect(files.filter((f) => f.includes("test-vectors"))).toEqual([]);
    expect(files.some((f) => f.endsWith("tax-year-verification.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/uk-take-home.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/health-score.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/picture/build.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/tax-rules.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/uk-tax-year.ts"))).toBe(false);
  });

  it("never exports invoicing/page or invoicing-entry from the package root", () => {
    const root = readFileSync(resolve(__dirname, "index.ts"), "utf8");
    expect(root).not.toContain("invoicing/page");
    expect(root).not.toContain("invoicing-entry");
  });

  it("keeps getUkTaxYearForDate exported from the root and identical to the calendar helper", () => {
    expect(rootGetUkTaxYearForDate).toBe(calendarGetUkTaxYearForDate);
    expect(entryGetUkTaxYearForDate).toBe(calendarGetUkTaxYearForDate);
  });

  it("builds nothing with new at module level in invoicing/page.ts", () => {
    const source = readFileSync(resolve(__dirname, "invoicing/page.ts"), "utf8");
    const topLevelNew = source
      .split("\n")
      .filter((line) => /^(export )?(const|let|var) [^=]*= *new /.test(line));
    expect(topLevelNew).toEqual([]);
  });

  it("exports all invoicing engine and page helpers", async () => {
    const entry = await import("./invoicing-entry.js");
    const exported = new Map(Object.entries(entry));
    for (const name of [
      "calculateWorkLogAmount",
      "calculateWorkItemAmount",
      "calculateInvoiceTotals",
      "formatInvoiceNumber",
      "summarizeInvoicingKpis",
      "formatWorkLogsCsv",
      "formatInvoicesCsv",
      "roundHalfUpPence",
      "sanitizeCsvCell",
      "getUkTaxYearForDate",
      "parseNonNegativeDecimal",
      "parseVatRatePct",
      "invoicingMoneyFractionDigits",
      "defaultWorkLogFormValues",
      "isValidOptionalVatRateText",
      "isWorkLogEntryBilled",
      "isWorkLogEntryLocked",
      "previewWorkLogAmount",
      "filterWorkLogEntries",
      "selectUnbilledWorkLogEntries",
      "splitWorkLogEntries",
      "previewDraftInvoiceTotals",
      "nextInvoiceNumberInSequence",
      "shouldShowDraftVatRow",
      "invoiceCardActions",
      "invoiceMetaParts",
      "resolveInvoiceNotes",
      "buildInvoicingKpiItems",
      "buildCreateWorkLogRequest",
      "buildUpdateWorkLogRequest",
      "buildCreateInvoiceRequest",
      "buildUpdateInvoiceRequest",
      "buildUpdateInvoicingSettingsRequest",
      "workLogsCsvFileName",
      "invoicesCsvFileName",
      "mapWorkLogsToCsvRows",
      "buildWorkLogsCsvExport",
      "mapInvoicesToCsvRows",
      "buildInvoicesCsvExport",
      "buildInvoicePrintModel",
      "invoicePdfFileName",
      "selectInvoicingPage",
      "hasAtMostTwoDecimals",
      "hasFieldErrors",
      "isValidOptionalEmailText",
      "parseHoursWorkedText",
      "parseMoneyText",
      "parseWholeNumberText",
      "validateWorkLogFields",
      "validateInvoiceFields",
      "validateInvoicingSettingsFields",
    ]) {
      expect(typeof exported.get(name)).toBe("function");
    }

    expect(entry.MAX_VAT_RATE_PCT).toBe(100);
    expect(entry.DEFAULT_WORK_LOG_HOURS_TEXT).toBe("1");
    expect(entry.FALLBACK_WORK_LOG_HOURLY_RATE_TEXT).toBe("");
    expect(entry.DEFAULT_INVOICE_PREFIX).toBe("INV-");
    expect(entry.MAX_HOURS_WORKED).toBe(10_000);
    expect(entry.MAX_INVOICE_PREFIX_LENGTH).toBe(20);
    expect(entry.MAX_PAYMENT_TERMS_DAYS).toBe(365);
    expect(entry.MAX_NEXT_INVOICE_SEQUENCE).toBe(999_999_999);
    expect(entry.WORK_LOG_BILLED_FILTERS).toEqual(["all", "unbilled", "billed"]);
    expect(entry.WORK_LOG_INITIAL_VISIBLE_COUNT).toBe(8);
    expect(entry.DEFAULT_PRINT_BUSINESS_NAME).toBe("Self-employed invoice");
  });
});
