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
  "WORK_LOG_FORM.invalid",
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
    ).filter(([path, words]) => words !== "" && !MOBILE_ONLY.has(path));

    expect(all.length).toBeGreaterThan(30);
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
