// @vitest-environment node

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";
import { CONFLICT_MESSAGE } from "../../services/conflict";

/**
 * The mobile Work log and invoicing screen says what web's says (E12 S23 PR B2). The app keeps
 * its words in `apps/mobile/src/copy/invoicing.ts`; this test runs in web's suite so any drift
 * fails at once.
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);

interface MobileInvoicingCopy {
  INVOICING_PAGE: Record<string, string>;
  INVOICING_SECTIONS: Record<string, string>;
  INVOICING_STRIP: Record<string, string>;
  WORK_LOG_FORM: Record<string, string>;
  WORK_LOG_LIST: Record<string, string>;
  WORK_LOG_FILTER_OPTIONS: ReadonlyArray<{ value: string; label: string }>;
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

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

const WEB = ["./components/InvoicingWorkspace/InvoicingWorkspace.tsx", "../../services/conflict.ts"]
  .map(source)
  .join("\n")
  .replaceAll("&apos;", "'")
  .replaceAll("&rsquo;", "’")
  .replaceAll(/\s*\n\s*/g, " ");

const MOBILE_ONLY = new Set([
  "INVOICING_PAGE.loading",
  "INVOICING_PAGE.loadErrorHeading",
  "INVOICING_SECTIONS.openInvoicesOnWebsite",
  "INVOICING_SECTIONS.openSettingsOnWebsite",
  "WORK_LOG_FORM.editTitle",
  "WORK_LOG_FORM.dateInvalid",
  "WORK_LOG_FORM.refused",
  "WORK_LOG_FORM.addFailed",
  "WORK_LOG_FORM.saveFailed",
  "WORK_LOG_FORM.deleteFailed",
  "WORK_LOG_FORM.addedToast",
  "WORK_LOG_FORM.savedToast",
  "WORK_LOG_FORM.deletedToast",
  "WORK_LOG_FORM.deletedElsewhere",
  "WORK_LOG_FORM.lockedElsewhere",
  "WORK_LOG_FORM.deleteConfirmMessage",
  "WORK_LOG_FORM.deleteConfirmLabel",
]);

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
    ).filter(([path, words]) => words !== "" && !MOBILE_ONLY.has(path));

    expect(all.length).toBeGreaterThan(30);
    const missing = all.filter(([, words]) => !WEB.includes(words)).map(([path]) => path);
    expect(missing).toEqual([]);
  });

  it("uses web's exact CONFLICT_MESSAGE", async () => {
    const copy = await load();
    expect(copy.WORK_LOG_FORM.conflict).toBe(CONFLICT_MESSAGE);
  });

  it("matches web's formatted strings and captions", async () => {
    const copy = await load();
    expect(copy.invoicesSectionLabel(3)).toBe("Invoices (3)");
    expect(copy.hoursText("20.00")).toBe("20.00 hrs");
    expect(copy.unbilledEntriesCaption(2)).toBe("2 unbilled entries");
    expect(copy.issuedCountCaption(1)).toBe("1 issued");
    expect(copy.paidInTaxYearLabel("2026/27")).toBe("Paid in 2026/27");
    expect(copy.paidInTaxYearCaption("£1,250", 1)).toBe("£1,250 before VAT across 1 paid");
    expect(copy.lineAmountLabel("£280")).toBe("Line amount: £280");
    expect(copy.lineAmountLabel(null)).toBe("Line amount: Not set");
    expect(copy.defaultRateHint("£80")).toBe("Default rate: £80 per hour.");
    expect(copy.defaultRateHint(null)).toBe("Default rate: Not set.");
    expect(copy.showAllWorkLogEntries(12)).toBe("Show all 12 work log entries");
  });
});
