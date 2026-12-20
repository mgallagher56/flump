// @vitest-environment node

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { checkMtdQualifyingIncome, getCategoriesForSource } from "@flump/finance-engine";
import type { MtdIncomeTaxPosition, TaxRecordFields } from "@flump/finance-engine";
import { DELTA_PANEL_COPY } from "@repo/ui";
import { describe, expect, it } from "vite-plus/test";
import { PLUS_PROMPT_MESSAGE } from "../plus/plusCopy";
import { MTD_NOTICE_DETAILS_LABEL, mtdNoticeCopy } from "./mtdNotice";
import type { MtdNoticeCopy } from "./mtdNotice";
import { categoryShortLabel, RENTAL_SHARE_NOTICE, SCOTTISH_BANDS_NOTE } from "./tax-labels";

/**
 * The mobile Self Assessment pages say what web's say (E12 S13, plan 9.10d). The app keeps its
 * words in `apps/mobile/src/copy/selfAssessment.ts`; this test, run by web's suite so a web-only
 * change fails at once, pins every sentence and label there to web's own sources, word for word.
 * The mobile file sits outside this project, so it is loaded by path (as `payCopyParity.test.tsx`).
 * The words only the app needs are listed in `MOBILE_ONLY` with why: the website links (web's words
 * with "on the website"), the saved salary line (decision 4) and what a failed write or a save says.
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);

interface MobileSelfAssessment {
  RECEIPT: { plusNote: string };
  WORKINGS: { salaryHint: string };
  receiptTitle(name: string): string;
  HERO: { estimateLabel: string };
  WEBSITE: { deleteYear(taxYear: string): string };
  MTD_NOTICE_DETAILS_LABEL: string;
  allowanceLine(a: { trading: boolean; property: boolean }): string | null;
  workingsTitle(taxYear: string): string;
  otherDatesHeading(n: number): string;
  noRecordsFor(taxYear: string): string;
  sourceRecordsFor(label: string, taxYear: string): string;
  deleteTitle(name: string): string;
  recordCount(n: number): string;
  noticeLead(scottish: boolean, shareNotice: "no-rental-property" | "shares-differ" | null): string;
  categoryHint(id: string): string | undefined;
  CATEGORY_SHORT_LABEL: Readonly<Record<string, string>>;
  categoryShortLabel(category: { id: string; name: string }): string;
  savedSalaryLine(salary: number | null): string;
  mtdNoticeCopy(position: MtdIncomeTaxPosition): MtdNoticeCopy | null;
}

const load = async (): Promise<MobileSelfAssessment> => {
  const copy: MobileSelfAssessment = await import(
    /* @vite-ignore */ fileURLToPath(new URL("copy/selfAssessment.ts", MOBILE_SRC))
  );
  return copy;
};

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

/** Web's Self Assessment sources, as one text with JSX's line breaks and entities undone. */
const WEB = [
  "../../containers/tax/TaxContainer.tsx",
  "../../containers/tax/TaxSourceContainer.tsx",
  "./tax-labels.ts",
  "./mtdNotice.ts",
  "./source-pages.ts",
  "./hooks/useTaxRecordEditor.tsx",
  "./components/AddIncomeMenu/AddIncomeMenu.tsx",
  "./components/TaxHeadline/TaxHeadline.tsx",
  "./components/TaxReservePanel/TaxReservePanel.tsx",
  "./components/PaymentsOnAccountCard/PaymentsOnAccountCard.tsx",
  "./components/TaxSourcesPanel/TaxSourcesPanel.tsx",
  "./components/TaxIncomeSectionCard/TaxIncomeSectionCard.tsx",
  "./components/TaxRecordsTable/TaxRecordsTable.tsx",
  "./components/TaxRecordDialog/TaxRecordDialog.tsx",
  "./components/TaxYearBar/TaxYearBar.tsx",
  "./components/TaxReceiptDialog/TaxReceiptDialog.tsx",
  "./taxActions.server.ts",
  "../../containers/tax/receipt-file.ts",
  "../../services/conflict.ts",
]
  .map(source)
  .join("\n")
  .replaceAll("&apos;", "'")
  .replaceAll("&rsquo;", "’")
  .replaceAll(/\s*\n\s*/g, " ");

/**
 * Words only the app shows, by the mobile constant's path. Each is web's style, and none is a
 * tax figure or rule.
 */
const MOBILE_ONLY = new Set([
  // The app's error heading over web's check-in error body (web's loader throws to its boundary).
  "PAGE.loadErrorHeading",
  // The loading figure's spoken name.
  "PAGE.loading",
  // Web's "Copy from last year" menu item, as a website link.
  "ADD_MENU.copyFromLastYearOnWebsite",
  // Decision 4: the saved salary and the way to the Pay tab, in place of web's unsaved field.
  "WORKINGS.figuresTitle",
  "WORKINGS.editSalary",
  // Web's own `NotSet` component words.
  "WORKINGS.notSet",
  // Web's controls that open a page on the website: web's words with "on the website".
  "WEBSITE.heading",
  "WEBSITE.allowanceComparison",
  "WEBSITE.yearByYear",
  "WEBSITE.figuresToCheck",
  "WEBSITE.linkRecord",
  "WEBSITE.linkRentalRecords",
  // What the sheet says after a write, and when a write fails (as the budget sheet's).
  "RECORD_FORM.addFailed",
  "RECORD_FORM.saveFailed",
  "RECORD_FORM.deleteFailed",
  "RECORD_FORM.saved",
  "RECORD_FORM.deleted",
  "RECORD_FORM.delete",
  // An open record a fresh read no longer has: the sheet closes with this (web has no such case).
  "RECORD_FORM.deletedElsewhere",
  // A failed turn-on (web's form shows its action's error).
  "OFF.failed",
  // The phone's receipt choice: one button opens camera, photos or files (web has two file
  // inputs), and Replace picks another in place of the one shown (web removes, then uploads).
  "RECEIPT.add",
  "RECEIPT.choosePhoto",
  "RECEIPT.chooseFile",
  "RECEIPT.replace",
  // What the phone says when its camera access is off, a stored receipt will not download, or
  // the share sheet will not open it (web's browser does each of these itself).
  "RECEIPT.cameraDenied",
  "RECEIPT.viewFailed",
  "RECEIPT.openFailed",
  // The viewer's spinner label while the stored receipt downloads.
  "RECEIPT.gettingReceipt",
  // Web's Plus sentence, built from its allowance: pinned whole to PLUS_PROMPT_MESSAGE below.
  "RECEIPT.plusNote",
]);

/**
 * Words web dropped or reworded on Marc's feedback of 20 December 2026 (A2, A3, A5, A8, A10) that
 * the phone still shows: the phone's Self Assessment screens follow in their own change, which
 * empties this list. Each entry is a phone string web no longer has, never a new phone-only word.
 */
const WEB_AHEAD_OF_PHONE = new Set([
  // A2: the strip's two sub-lines.
  "STRIP.incomeCaption",
  "STRIP.afterExpensesCaption",
  // A3: "Bill due" is now "2026/27 Self Assessment bill due", with no sub-line.
  "STRIP.billDue",
  "STRIP.billDueWithPayment",
  "STRIP.billDuePaid",
  // A5: the salary field's hint.
  "WORKINGS.salaryHint",
  // A8: the payment dates now offer a choice of plan, with the reason for the expected one.
  "PAYMENT_DATES.intro",
  "PAYMENT_DATES.noJulyTakenAtSource",
  "PAYMENT_DATES.noJulyUnderThreshold",
  // A10: the income sources intro.
  "SOURCES.description",
]);

/** Every string in the mobile copy's objects, by path ("HERO.label"). */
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

/** One annual self-employed record, as web's `mtdNotice.test.ts` builds it. */
const record = (amount: number, date: string): TaxRecordFields => ({
  id: "r1",
  type: "income",
  source: "self-employed",
  category: "self_employed_income",
  name: "Income",
  amount,
  frequency: "annual",
  date,
  endDate: null,
  notes: null,
  accountId: null,
});

/** The position over the threshold for one record's year. */
const over = (amount: number, date: string, taxYear: string): MtdIncomeTaxPosition => {
  const check = checkMtdQualifyingIncome([record(amount, date)], taxYear, "2026-11-25");
  if (!check) {
    throw new Error("fixture: measured year");
  }
  return { kind: "over", check };
};

describe("the mobile Self Assessment pages say what web's say", () => {
  it("the receipt's Plus note and viewer title are web's", async () => {
    const copy = await load();
    expect(copy.RECEIPT.plusNote).toBe(PLUS_PROMPT_MESSAGE.receipts);
    expect(copy.receiptTitle("Printer ink")).toBe("Receipt for Printer ink");
    expect(WEB.includes("`Receipt for ${record.name}`")).toBe(true);
  });

  it("every label and sentence is web's own, word for word, except the app's own words", async () => {
    const copy = await load();
    const all = strings(
      Object.fromEntries(Object.entries(copy).filter(([, v]) => typeof v !== "function")),
      "",
      [],
    ).filter(
      ([path, words]) => words !== "" && !MOBILE_ONLY.has(path) && !WEB_AHEAD_OF_PHONE.has(path),
    );
    expect(all.length).toBeGreaterThan(100);
    const missing = all.filter(([, words]) => !WEB.includes(words)).map(([path]) => path);
    expect(missing).toEqual([]);
    // The list only holds what web really dropped: a phone string web still has is taken off it.
    const stillOnWeb = strings(
      Object.fromEntries(Object.entries(copy).filter(([, v]) => typeof v !== "function")),
      "",
      [],
    )
      .filter(([path, words]) => WEB_AHEAD_OF_PHONE.has(path) && WEB.includes(words))
      .map(([path]) => path);
    expect(stillOnWeb).toEqual([]);
  });

  it("the estimate label and the foot notice's lead are web's, as web's lead joins them", async () => {
    const copy = await load();
    expect(copy.HERO.estimateLabel).toBe(DELTA_PANEL_COPY.unverifiedBadge);
    expect(copy.noticeLead(false, null)).toBe(DELTA_PANEL_COPY.unverifiedBanner);
    expect(copy.noticeLead(true, "shares-differ")).toBe(
      [
        DELTA_PANEL_COPY.unverifiedBanner,
        SCOTTISH_BANDS_NOTE,
        RENTAL_SHARE_NOTICE["shares-differ"].before,
      ].join(" "),
    );
    const noProperty = RENTAL_SHARE_NOTICE["no-rental-property"];
    expect(copy.noticeLead(false, "no-rental-property")).toBe(
      `${DELTA_PANEL_COPY.unverifiedBanner} ${noProperty.before}${noProperty.link}${noProperty.after}`,
    );
  });

  it("the category hints are web's", async () => {
    const copy = await load();
    for (const id of ["investment_fees", "finance_costs_brought_forward"]) {
      expect(WEB.includes(copy.categoryHint(id) ?? "-")).toBe(true);
    }
    expect(copy.categoryHint("rental_income")).toBeUndefined();
  });

  it("the short category names are web's, id for id, and every engine category reads the same", async () => {
    const copy = await load();
    for (const [id, words] of Object.entries(copy.CATEGORY_SHORT_LABEL)) {
      expect(categoryShortLabel({ id, name: "-" })).toBe(words);
    }
    // Both ways: a short name web has and the app lacks would fall back to the engine's name.
    for (const source of ["self-employed", "rental", "savings", "paye"] as const) {
      for (const category of getCategoriesForSource(source)) {
        expect(copy.categoryShortLabel(category)).toBe(categoryShortLabel(category));
      }
    }
  });

  it("the saved salary line leads with the phone's salary hint", async () => {
    const m = await load();
    // Web dropped this hint on 20 Dec 2026 (A5); the phone keeps it until its own change, so the
    // line is pinned to the phone's words here (WEB_AHEAD_OF_PHONE).
    const hint = "The salary your employer pays through PAYE";
    expect(m.WORKINGS.salaryHint).toBe(hint);
    expect(m.savedSalaryLine(null)).toBe(
      `${hint}: not saved. The estimate reads it from your pay details.`,
    );
    expect(m.savedSalaryLine(60_000)).toBe(
      `${hint}: £60,000 a year before tax. The estimate reads it from your pay details.`,
    );
  });

  it("the words built from a figure or a date are web's", async () => {
    const m = await load();
    for (const a of [
      { trading: true, property: true },
      { trading: true, property: false },
      { trading: false, property: true },
    ]) {
      expect(WEB.includes(m.allowanceLine(a) ?? "-")).toBe(true);
    }
    expect(m.allowanceLine({ trading: false, property: false })).toBeNull();
    expect(WEB.includes("Workings for {taxYear}")).toBe(true);
    expect(m.workingsTitle("2026/27")).toBe("Workings for 2026/27");
    expect(WEB.includes("`Other dates (${countFormat.format(otherDateRecords.length)})`")).toBe(
      true,
    );
    expect(m.otherDatesHeading(2)).toBe("Other dates (2)");
    expect(WEB.includes("`No records for ${taxYear}`")).toBe(true);
    expect(m.noRecordsFor("2026/27")).toBe("No records for 2026/27");
    expect(WEB.includes("`${label} records for ${taxYear}`")).toBe(true);
    expect(m.sourceRecordsFor("Self-employed", "2026/27")).toBe(
      "Self-employed records for 2026/27",
    );
    expect(WEB.includes('`Delete ${recordToDelete?.name ?? "this record"}?`')).toBe(true);
    expect(m.deleteTitle("Flat rent")).toBe("Delete Flat rent?");
    expect(WEB.includes('{countFormat.format(count)} {count === 1 ? "record" : "records"}')).toBe(
      true,
    );
    expect(m.recordCount(1)).toBe("1 record");
    expect(m.recordCount(3)).toBe("3 records");
    // Web's year menu item, with "on the website".
    expect(WEB.includes("`Delete all records for ${selectedTaxYear}`")).toBe(true);
    expect(m.WEBSITE.deleteYear("2026/27")).toBe("Delete all records for 2026/27 on the website");
  });

  it("the Making Tax Digital notice is web's, line for line, in each position", async () => {
    const m = await load();
    expect(m.MTD_NOTICE_DETAILS_LABEL).toBe(MTD_NOTICE_DETAILS_LABEL);
    const positions: Array<MtdIncomeTaxPosition> = [
      { kind: "none" },
      { kind: "unknown" },
      over(52_000, "2024-06-01", "2024/25"),
      over(31_000, "2025-06-01", "2025/26"),
      over(21_000, "2026-06-01", "2026/27"),
    ];
    for (const position of positions) {
      expect(m.mtdNoticeCopy(position)).toEqual(mtdNoticeCopy(position));
    }
  });
});
