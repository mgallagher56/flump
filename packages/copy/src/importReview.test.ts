import { openReview, reviewSections } from "@flump/finance-engine/imports";
import type { ImportPreview, ReviewArrival } from "@flump/finance-engine/imports";
import {
  CHANGE_COMMITTED_BATCH,
  CHANGE_PREVIEW,
  CHANGE_STAGED_BATCH,
  FIRST_LOAD_ROWS,
  JOINED_BATCH,
  JOINED_COMMITTED_BATCH,
  JOINED_PREVIEW,
  PREVIEW,
  STAGED_BATCH,
} from "@flump/finance-engine/imports-fixtures";
import type { COMMITTED_BATCH } from "@flump/finance-engine/imports-fixtures";
import { describe, expect, it } from "vite-plus/test";
import {
  accountCountsLine,
  arrivedNotice,
  changeKindsLine,
  groupDates,
  groupTitle,
  IMPORT_ACCOUNTS,
  importOutcomeLine,
  importTitle,
  joinedDescription,
  MATCHES,
  matchFileRows,
  matchOptions,
  REVIEW_TABLE,
  reviewAmount,
  reviewPlanSentence,
  reviewSavedSentence,
  reviewSaveLabel,
  SAVED_IMPORT,
} from "./importReview.js";
import { WAITING_IMPORTS } from "./importsWaiting.js";

const PLAN = { accounts: 0, new: 0, overwrite: 0, unchanged: 0, skipped: 0 };
const CHANGES = { add: 0, edit: 0, delete: 0, skipped: 0, unavailable: 0 };

const plan = (balances: Partial<typeof PLAN>, changes: Partial<typeof CHANGES> = {}) => ({
  balances: { ...PLAN, ...balances },
  changes: { ...CHANGES, ...changes },
  writes: 0,
});

const savedLine = (counts: Partial<typeof COMMITTED_BATCH.counts>) =>
  reviewSavedSentence({ mode: "import", counts: { staged: 0, errors: 0, ...counts } });
const changesLine = (n: number, skipped: number) =>
  reviewSavedSentence({
    mode: "changes",
    counts: {
      staged: 0,
      errors: 0,
      changes: { add: 5, edit: 0, delete: 0, saved: n, skipped, conflicts: 0 },
    },
  });
const arrival = (preview: ImportPreview, over: Partial<ReviewArrival> = {}): ReviewArrival => ({
  review: openReview(preview),
  hasMore: false,
  hasLostReplaceTick: false,
  unticked: [],
  ...over,
});

describe("the sentence beside Save", () => {
  it("names only what there is, so it never mentions edits or deletes nobody sent", () => {
    expect(reviewPlanSentence(plan({}, { add: 12 }))).toBe("12 to add.");
    expect(
      reviewPlanSentence(plan({}, { add: 1, edit: 2, delete: 3, skipped: 1, unavailable: 2 })),
    ).toBe("1 to add, 2 to edit, 3 to delete, 1 skipped, 2 cannot be saved.");
    expect(reviewPlanSentence(plan({}))).toBe("Nothing to save.");
    expect(reviewPlanSentence(plan({ new: 1 }))).toBe("1 new balance.");
    expect(
      reviewPlanSentence(plan({ accounts: 2, new: 1200, overwrite: 1, unchanged: 3, skipped: 4 })),
    ).toBe("2 new accounts, 1,200 new balances, 1 replaced, 3 unchanged, 4 skipped.");
    expect(
      reviewPlanSentence(plan({ accounts: 2, new: 6, skipped: 1 }, { add: 3, skipped: 2 })),
    ).toBe("2 new accounts, 6 new balances, 3 to add, 3 skipped.");
  });

  it("says on the button what will be saved, accounts with no balances included", () => {
    expect(reviewSaveLabel(plan({ new: 3, overwrite: 1, accounts: 1 }))).toBe(
      "Save 1 new account and 4 monthly balances",
    );
    expect(reviewSaveLabel(plan({ new: 1 }))).toBe("Save 1 monthly balance");
    expect(reviewSaveLabel(plan({ accounts: 1 }))).toBe("Save 1 new account");
    expect(reviewSaveLabel(plan({}, { add: 1200 }))).toBe("Save 1,200 changes");
    expect(reviewSaveLabel(plan({ accounts: 5, new: 120 }, { add: 12, edit: 1, delete: 1 }))).toBe(
      "Save 5 new accounts, 120 monthly balances and 14 changes",
    );
    expect(reviewSaveLabel(plan({ skipped: 2 }))).toBe("Nothing to save");
  });

  it("says what was saved the same way", () => {
    expect(savedLine({ new: 1, overwrite: 0, unchanged: null, skipped: 2 })).toBe(
      "1 new balance saved, 2 skipped.",
    );
    expect(savedLine({})).toBe("No balances were saved.");
    expect(savedLine({ accounts: 2, new: 0 })).toBe("2 new accounts created.");
    expect(changesLine(4, 1)).toBe("4 changes saved, 1 skipped.");
    expect(changesLine(1, 0)).toBe("1 change saved.");
    expect(changesLine(0, 0)).toBe("0 changes saved.");
    expect(reviewSavedSentence(JOINED_COMMITTED_BATCH)).toBe(
      "4 new accounts created, 5 new balances saved, 5 changes saved, 1 skipped.",
    );
    expect(
      reviewSavedSentence({ parts: ["accounts", "changes"], counts: { staged: 0, errors: 0 } }),
    ).toBe("Nothing was saved.");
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
    ).toBe("10 invoices and 1 work log entry");
    expect(changeKindsLine([{ kind: "not_a_kind", count: 2 }])).toBe("2 records");
    expect(changeKindsLine([])).toBeNull();
    expect(changeKindsLine(undefined)).toBeNull();
  });

  it("names an import by what it is about, or by what it was for when that is not known", () => {
    const holds = { accounts: ["Easy saver"], accountCount: 1, from: "2026-12", to: "2026-12" };
    const changeKinds = [{ kind: "budget_entry", count: 14 }];
    const unknown = { holds: null, changeKinds: [] };
    expect(importTitle({ mode: "import", holds })).toBe("Easy saver, December 2026");
    expect(importTitle({ mode: "changes", changeKinds })).toBe("14 budget entries");
    expect(importTitle({ mode: "import", holds, changeKinds })).toBe(
      "Easy saver, December 2026, with 14 budget entries",
    );
    expect(importTitle({ ...unknown, mode: "changes" })).toBe("Changes to your records");
    expect(importTitle({ ...unknown, mode: "import" })).toBe("Accounts and balances");
    expect(importTitle({ ...unknown, parts: ["accounts", "changes"] })).toBe(
      "Accounts, balances and other records",
    );
  });

  it("says what a row holds while it waits, and what it did after", () => {
    expect(importOutcomeLine(JOINED_BATCH)).toBe("5 monthly balances and 6 changes to review");
    expect(importOutcomeLine(JOINED_COMMITTED_BATCH)).toBe("10 saved");
    expect(importOutcomeLine({ ...JOINED_COMMITTED_BATCH, status: "reverted" })).toBe(
      "5 monthly balances and 5 changes",
    );
    expect(importOutcomeLine({ ...JOINED_BATCH, status: "expired" })).toBe(
      "Cleared without saving",
    );
    const { staged } = STAGED_BATCH.counts;
    expect(importOutcomeLine(STAGED_BATCH)).toBe(`${staged} monthly balances to review`);
    const held = CHANGE_STAGED_BATCH.counts.changes;
    const all = (held?.add ?? 0) + (held?.edit ?? 0) + (held?.delete ?? 0);
    expect(importOutcomeLine(CHANGE_STAGED_BATCH)).toBe(`${all} changes to review`);
    expect(importOutcomeLine(CHANGE_COMMITTED_BATCH)).toBe(
      `${CHANGE_COMMITTED_BATCH.counts.changes?.saved ?? 0} saved`,
    );
    const one = { ...STAGED_BATCH, counts: { ...STAGED_BATCH.counts, staged: 1 } };
    expect(importOutcomeLine(one)).toBe("1 monthly balance to review");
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

describe("set-up answers beside the file", () => {
  const matches = JOINED_PREVIEW.matches ?? [];

  it("lists a few rows of the file, and adds up many", () => {
    expect(matches.map((match) => matchFileRows(match).map((r) => [r.name, r.value]))).toEqual([
      [
        ["Easy access saver", 6250],
        ["Cash ISA", 3000],
      ],
      [["Credit card", -1140]],
      [["Rent", 850]],
      // By hand: 340 + 145 + 210 + 60 = 755.
      [["4 budget lines", 755]],
    ]);
    const [cash] = matches;
    const row = cash?.rows[0];
    if (!cash || !row) {
      throw new Error("no match");
    }
    expect(matchFileRows({ ...cash, rows: [row, row, row, row] })[0]?.name).toBe("4 accounts");
  });

  it("offers only the choices a match has, and says what comes next", () => {
    expect(matchOptions({ choices: ["file", "both"] })).toEqual([
      { value: "file", label: "Use my file" },
      { value: "both", label: "Keep both" },
    ]);
    expect(MATCHES.choiceFor("Rent")).toBe("Which to keep for Rent");
    expect(MATCHES.nextLine(plan({ accounts: 2, new: 120 }))).toBe(
      "Next: check 2 new accounts and 120 monthly balances.",
    );
    expect(MATCHES.nextLine(plan({}))).toBe("Next: nothing else to check.");
    expect(joinedDescription({ accounts: 1, balances: 120, changes: 14 })).toBe(
      "1 account, 120 monthly balances and 14 other changes. Nothing is saved until you confirm.",
    );
  });
});

describe("after the import is read again", () => {
  const draft = (CHANGE_PREVIEW.changes ?? []).slice(0, 1);

  it("says that more came, and that a refused save wrote nothing", () => {
    expect(arrivedNotice(arrival(PREVIEW, { hasMore: true }), false)).toMatch(
      /^More of this import has arrived/,
    );
    expect(arrivedNotice(arrival(CHANGE_PREVIEW, { hasMore: true }), false)).toMatch(
      /^More changes have arrived/,
    );
    expect(arrivedNotice(arrival(PREVIEW, { hasMore: true }), true)).toMatch(
      /^More of this import arrived after you opened it, so nothing was saved/,
    );
    expect(arrivedNotice(arrival(CHANGE_PREVIEW, { unticked: draft }), true)).toMatch(
      /^More changes arrived after .* A draft you had ticked needs another change/,
    );
    expect(arrivedNotice(arrival(JOINED_PREVIEW), true)).toMatch(/^Your figures in Flump changed/);
  });

  it("says what changed in Flump meanwhile, or that nothing did", () => {
    const review = { ...openReview(CHANGE_PREVIEW), changed: new Set(["c1"]) };
    expect(arrivedNotice(arrival(CHANGE_PREVIEW, { review }), false)).toMatch(
      /can no longer be saved/,
    );
    expect(arrivedNotice(arrival(PREVIEW, { hasLostReplaceTick: true }), false)).toMatch(
      /is no longer ticked/,
    );
    expect(arrivedNotice(arrival({ ...PREVIEW, stillArriving: true }), false)).toBe(
      "Nothing new has arrived yet.",
    );
    expect(arrivedNotice(arrival(PREVIEW), false)).toMatch(/^That is everything/);
  });
});
