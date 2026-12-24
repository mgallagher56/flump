import { reviewSections } from "@flump/finance-engine/imports";
import { FIRST_LOAD_ROWS } from "@flump/finance-engine/imports-fixtures";
import { describe, expect, it } from "vite-plus/test";
import {
  accountCountsLine,
  changeKindsLine,
  changePlanSentence,
  changesSavedSentence,
  groupDates,
  groupTitle,
  IMPORT_ACCOUNTS,
  importPlanSentence,
  importSavedSentence,
  importSaveLabel,
  REVIEW_TABLE,
  reviewAmount,
  SAVED_IMPORT,
} from "./importReview.js";
import { importListTitle } from "./imports.js";
import { WAITING_IMPORTS } from "./importsWaiting.js";

const PLAN = { accounts: 0, new: 0, overwrite: 0, unchanged: 0, skipped: 0 };
const CHANGES = { add: 0, edit: 0, delete: 0, skipped: 0, unavailable: 0 };

describe("the sentence beside Save", () => {
  it("names only what there is, so it never mentions edits or deletes nobody sent", () => {
    expect(changePlanSentence({ ...CHANGES, add: 12 })).toBe("12 to add.");
    expect(changePlanSentence({ add: 1, edit: 2, delete: 3, skipped: 1, unavailable: 2 })).toBe(
      "1 to add, 2 to edit, 3 to delete, 1 skipped, 2 cannot be saved.",
    );
    expect(changePlanSentence(CHANGES)).toBe("Nothing to save.");
    expect(importPlanSentence({ ...PLAN, new: 1 })).toBe("1 new balance.");
    expect(
      importPlanSentence({ accounts: 2, new: 1200, overwrite: 1, unchanged: 3, skipped: 4 }),
    ).toBe("2 new accounts, 1,200 new balances, 1 replaced, 3 unchanged, 4 skipped.");
    expect(importPlanSentence(PLAN)).toBe("Nothing to save.");
  });

  it("says on the button what will be saved, accounts with no balances included", () => {
    expect(importSaveLabel({ ...PLAN, new: 3, overwrite: 1, accounts: 1 })).toBe(
      "Save 1 new account and 4 monthly balances",
    );
    expect(importSaveLabel({ ...PLAN, new: 1 })).toBe("Save 1 monthly balance");
    expect(importSaveLabel({ ...PLAN, accounts: 1 })).toBe("Save 1 new account");
    expect(importSaveLabel(PLAN)).toBe("Nothing to save");
  });

  it("says what was saved the same way", () => {
    const counts = { staged: 6, new: 1, overwrite: 0, unchanged: null, skipped: 2, errors: 0 };
    expect(importSavedSentence({ counts })).toBe("1 new balance saved, 2 skipped.");
    expect(importSavedSentence({ counts: { staged: 0, errors: 0 } })).toBe(
      "No balances were saved.",
    );
    const accountsOnly = { staged: 0, accounts: 2, new: 0, errors: 0 };
    expect(importSavedSentence({ counts: accountsOnly })).toBe("2 new accounts created.");
    expect(changesSavedSentence(4, 1)).toBe("4 changes saved, 1 skipped.");
    expect(changesSavedSentence(1, 0)).toBe("1 change saved.");
  });

  it("counts one account's rows, or says nothing for an account with none", () => {
    expect(accountCountsLine({ ...PLAN, new: 2, skipped: 1 })).toBe("2 new, 1 skipped.");
    expect(accountCountsLine({ ...PLAN, accounts: 1 })).toBeNull();
  });
});

describe("summarised rows", () => {
  const groups = reviewSections(FIRST_LOAD_ROWS).flatMap((s) => s.groups);

  it("are named by what they share, with their dates", () => {
    expect(groups.map((g) => [groupTitle(g), groupDates(g)])).toEqual([
      ["Rental property, expenses, 2025/26", "2 May 2025 to 20 January 2026"],
      ["Easy access saver", "August 2026 to November 2026"],
    ]);
    expect(groupTitle({ kind: "budget_entry", of: { frequency: "annual", isIncome: false } })).toBe(
      "Yearly spending",
    );
    expect(groupTitle({ kind: "work_log", of: {} })).toBe("Work log entries");
    expect(groupTitle({ kind: "pay_hours_entry", of: {} })).toBe("Hours you worked");
  });

  it("say how many rows they hold, and open and close by that number", () => {
    expect([REVIEW_TABLE.entries(1), REVIEW_TABLE.entries(1200)]).toEqual([
      "1 entry",
      "1,200 entries",
    ]);
    expect([REVIEW_TABLE.show(1), REVIEW_TABLE.show(12)]).toEqual(["Show it", "Show all 12"]);
    expect([REVIEW_TABLE.hide(1), REVIEW_TABLE.hide(12)]).toEqual(["Hide it", "Hide all 12"]);
    expect(REVIEW_TABLE.largest("Roof tiles", "£410.00")).toBe("Largest: Roof tiles, £410.00");
    expect(REVIEW_TABLE.was("£4,300")).toBe("was £4,300");
  });

  it("say where an account goes, and how many will be created", () => {
    expect(IMPORT_ACCOUNTS.destination("Stocks ISA")).toBe("Stocks ISA goes to");
    expect(IMPORT_ACCOUNTS.willCreate(1)).toBe("1 new account will be created.");
    expect(IMPORT_ACCOUNTS.willCreate(2)).toBe("2 new accounts will be created.");
  });

  it("show money to the penny and hours as hours", () => {
    expect(reviewAmount(805.5, "money")).toBe("£805.50");
    expect(reviewAmount(37.5, "number")).toBe("37.5 hours");
    expect(reviewAmount(1, "number")).toBe("1 hour");
  });
});

describe("the list and the signs", () => {
  it("says which changes are waiting", () => {
    expect(
      changeKindsLine([
        { kind: "invoice", count: 10 },
        { kind: "work_log", count: 1 },
      ]),
    ).toBe("10 draft invoices and 1 work log entry");
    expect(changeKindsLine([{ kind: "not_a_kind", count: 2 }])).toBe("2 records");
    expect(changeKindsLine([])).toBeNull();
    expect(changeKindsLine(undefined)).toBeNull();
  });

  it("names an import whose contents are not known by what it was for", () => {
    expect(importListTitle("changes")).toBe("Changes to your records");
    expect(importListTitle("import")).toBe("Accounts and balances");
  });

  it("counts what is waiting, and names the months of a saved import", () => {
    expect(WAITING_IMPORTS.line(1)).toMatch(/^An import is waiting/);
    expect(WAITING_IMPORTS.line(3)).toMatch(/^3 imports are waiting/);
    expect([WAITING_IMPORTS.action(1), WAITING_IMPORTS.action(3)]).toEqual([
      "Review it",
      "Review them",
    ]);
    expect(WAITING_IMPORTS.badge(3)).toBe("3 waiting");
    expect(SAVED_IMPORT.monthRange("2026-08", "2026-10")).toBe("August 2026 to October 2026");
    expect(SAVED_IMPORT.monthRange("2026-08", "2026-08")).toBe("August 2026");
  });
});
