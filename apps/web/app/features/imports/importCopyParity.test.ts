// @vitest-environment node

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CHANGE_KINDS, CHANGE_VALIDATION_CODES } from "@flump/api-contract";
import {
  ACCOUNT_SUBTYPE_LABEL,
  MORTGAGE_REPAYMENT_OPTIONS,
  OWNERSHIP_OPTIONS,
  STUDENT_LOAN_PLAN_OPTIONS,
} from "@flump/finance-engine";
import type { ChangeAction, ChangeRow, PreviewRow } from "@flump/finance-engine/imports";
import { PLAN_TO_AGE_LABEL } from "@flump/finance-engine/retirement";
import { describe, expect, it } from "vite-plus/test";
import { TYPE_LABEL } from "~/features/accounts/components/AccountsGroupList/AccountsGroupList";
import {
  BUDGET_FREQUENCY_OPTIONS,
  ENTRY_OWNERSHIP_OPTIONS,
  LINK_KIND_LABEL,
} from "~/features/budget/budgetLabels";
import {
  EMPLOYMENT_TYPE_OPTIONS,
  HOUSING_STATUS_OPTIONS,
  PAY_BASIS_ITEMS,
  PAY_FREQUENCY_OPTIONS,
  STUDENT_LOAN_OPTIONS,
  TAX_REGION_OPTIONS,
} from "~/features/settings/profileOptions";
import { formatMonth as webFormatMonth } from "~/features/snapshot/snapshotModel";
import { FREQUENCY_LABEL, SOURCE_LABEL, TYPE_OPTIONS } from "~/features/tax/tax-labels";

/**
 * The phone's Imports screens say what web's say (E12 Imports PR 2b). The app keeps its words in
 * `apps/mobile/src/copy/imports.ts`; this test, run by web's suite so a web-only change fails at
 * once, runs both over the same inputs and pins every sentence and label word for word. The mobile
 * file sits outside this project, so it is loaded by path (as `selfAssessmentCopyParity.test.tsx`).
 *
 * Three kinds of pair: `importCopy.ts`'s own exports, compared by value over every input that
 * reaches them; the words web's components say inline, pinned by their source text; and the words
 * only the phone needs (`PHONE`), listed apart with why.
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);

type Web = typeof import("./importCopy");

/** What the phone's copy file has that `importCopy.ts` does not, as the tests below read it. */
interface MobileOnly {
  formatMonth(month: string): string;
  outcomeLine(batch: unknown): string;
  LIST: Record<"title" | "review" | "view" | "received", string>;
  REVIEW: Record<
    | "title"
    | "saved"
    | "undone"
    | "newBalances"
    | "replaced"
    | "unchanged"
    | "skipped"
    | "undo"
    | "undoTitle"
    | "cancel"
    | "updating"
    | "saving"
    | "undoing",
    string
  > & { savedOn(date: string): string; undoneOn(date: string): string };
  CHANGES: Record<string, string>;
  MAPPING: { heading: string; stagedType(type: string): string; matched: string };
  DIFF: Record<
    | "heading"
    | "allChanges"
    | "note"
    | "inTheImport"
    | "savedNow"
    | "none"
    | "willBeSaved"
    | "skippedUnlessTicked",
    string
  > & { inTheImportHint(month: string, account: string, value: string): string };
  PHONE: { changeTickName(action: ChangeAction, title: string): string };
}

const web = await import("./importCopy");
const mobile: Web & MobileOnly = await import(
  /* @vite-ignore */ fileURLToPath(new URL("copy/imports.ts", MOBILE_SRC))
);

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

/** Web's import components as one text, with JSX's line breaks and entities undone. */
const WEB = [
  "./components/ImportsListPage/ImportsListPage.tsx",
  "./components/ImportReviewPage/ImportReviewPage.tsx",
  "./components/ChangeSetReview/ChangeSetReview.tsx",
  "./components/ImportDiffTable/ImportDiffTable.tsx",
  "./components/AccountMappingPanel/AccountMappingPanel.tsx",
  "./components/ChangeReviewTable/ChangeReviewTable.tsx",
  "./components/DeleteChangesDialog/DeleteChangesDialog.tsx",
  "./components/BusinessDetailsDialog/BusinessDetailsDialog.tsx",
]
  .map(source)
  .join("\n")
  .replaceAll("&apos;", "'")
  .replaceAll(/\s*\n\s*/g, " ");

const COPY_SOURCE = source("./importCopy.ts");

const range = (from: string, to: string) => ({ from, to });

const row = (over: Partial<PreviewRow>): PreviewRow => ({
  key: "a:2026-08",
  ref: "a",
  month: "2026-08",
  value: 100,
  prior: null,
  priorSource: null,
  status: "new",
  needsTick: false,
  ...over,
});

const unquote = (text: string) => text.replaceAll(String.raw`\"`, '"');

const values = (options: ReadonlyArray<{ value: string }>) => options.map((o) => o.value);

/** Web's own field labels, read from the private map in `importCopy.ts` (it is not exported). */
const block = /const FIELD_LABEL = new Map\(\[([\s\S]*?)\]\);/.exec(COPY_SOURCE)?.[1] ?? "";
// A label is a string, or a name web imports (the retirement plan's).
const NAMED = new Map([["PLAN_TO_AGE_LABEL", PLAN_TO_AGE_LABEL]]);
const WEB_FIELD_LABELS = [
  ...block.matchAll(/\["(\w+)",\s*(?:"((?:[^"\\]|\\.)*)"|([A-Z_]+))\]/g),
].map((m): [string, string] => [m[1] ?? "", m[3] ? (NAMED.get(m[3]) ?? "") : unquote(m[2] ?? "")]);

describe("constants and labels in importCopy.ts", () => {
  const SAME = [
    "NEW_ACCOUNT_OPTION",
    "MAPPING_HELP",
    "FLAGGED_HELP",
    "COMMIT_ERROR",
    "PREVIEW_ERROR",
    "REVERT_ERROR",
    "UNDO_CONFIRM",
    "EXPIRED_TITLE",
    "EXPIRED_BODY",
    "LIST_DESCRIPTION",
    "LIST_EMPTY_TITLE",
    "LIST_EMPTY_BODY",
    "ACTION_HEADING",
    "STATUS_LABEL",
    "STATUS_TONE",
    "NOW_COLUMN",
    "AFTER_COLUMN",
    "VALUE_COLUMN",
    "UNTITLED",
    "CHANGED_BADGE",
    "CHANGES_TITLE",
    "CHANGES_COMMIT_ERROR",
    "CHANGES_PREVIEW_ERROR",
    "CHANGES_REVERT_ERROR",
    "DELETE_DIALOG_UNDO",
    "DELETE_CONFIRM_LABEL",
    "BUSINESS_DETAILS_NOTE",
    "BUSINESS_DIALOG_TITLE",
    "BUSINESS_DIALOG_LEAD",
    "BUSINESS_DIALOG_CHECK",
    "BUSINESS_TABLE_CAPTION",
    "BUSINESS_CONFIRM_LABEL",
    "BUSINESS_DIALOG_UNDO",
    "CHANGES_SAVED_TITLE",
    "CHANGES_UNDONE_TITLE",
    "UNDO_EXPIRED_LINE",
    "CHANGES_UNDO_LABEL",
    "CHANGES_UNDO_TITLE",
    "CHANGES_UNDO_CONFIRM",
    "CHANGES_EXPIRED_TITLE",
    "CHANGES_EXPIRED_BODY",
  ] as const;

  // Not words of their own on the phone: the action prefix is read through the tick box's name
  // ("the words web's components say inline" below), and the Field column is a table heading that
  // the phone's stacked rows have no use for.
  const ELSEWHERE = ["ACTION_PREFIX", "FIELD_COLUMN"] as const;

  it.each(SAME)("%s is word for word the same", (name) => {
    expect(typeof web[name]).not.toBe("undefined");
    expect(mobile[name]).toEqual(web[name]);
  });

  it("every exported constant of web's copy has a pair (or is a function checked below)", () => {
    const constants = Object.entries(web)
      .filter(([, value]) => typeof value !== "function")
      .map(([name]) => name)
      .sort();
    expect(constants).toEqual([...SAME, ...ELSEWHERE].sort());
  });
});

describe("sentences and labels built from a count or a row", () => {
  const COUNTS = [0, 1, 2, 12, 1200];
  const KIND_SETS: Array<Array<string>> = [
    [],
    ...CHANGE_KINDS.map((kind) => [kind]),
    ["work_log", "invoice"],
    ["not_a_kind"],
  ];

  it("the counts, plural or not, in each sentence", () => {
    for (const n of COUNTS) {
      expect(mobile.formatCount(n)).toBe(web.formatCount(n));
      expect(mobile.invalidRowsLine(n)).toBe(web.invalidRowsLine(n));
      expect(mobile.invalidChangesLine(n)).toBe(web.invalidChangesLine(n));
      expect(mobile.commitButtonLabel(n)).toBe(web.commitButtonLabel(n));
      expect(mobile.changesCommitLabel(n)).toBe(web.changesCommitLabel(n));
      expect(mobile.expiryLine(n)).toBe(web.expiryLine(n));
      expect(mobile.changesExpiryLine(n)).toBe(web.changesExpiryLine(n));
      expect(mobile.deleteDialogLead(n)).toBe(web.deleteDialogLead(n));
      expect(mobile.deleteDialogAccountsLine(n)).toBe(web.deleteDialogAccountsLine(n));
      expect(mobile.andMore(n)).toBe(web.andMore(n));
    }
    expect(web.expiryLine(0)).toBe("This import expires today.");
  });

  it("reviewDescription over every range of months", () => {
    for (const r of [null, range("2026-08", "2026-08"), range("2026-08", "2026-10")]) {
      for (const balances of COUNTS) {
        for (const accounts of [0, 1, 2]) {
          expect(mobile.reviewDescription(balances, accounts, r)).toBe(
            web.reviewDescription(balances, accounts, r),
          );
        }
      }
    }
  });

  it("changesDescription and the delete warning's title for every kind of change", () => {
    for (const kinds of KIND_SETS) {
      for (const n of COUNTS) {
        expect(mobile.changesDescription(n, kinds)).toBe(web.changesDescription(n, kinds));
        expect(mobile.deleteDialogTitle(n, kinds)).toBe(web.deleteDialogTitle(n, kinds));
      }
    }
  });

  it("kindLabel for every kind a change set can change, and one it cannot", () => {
    for (const kind of [...CHANGE_KINDS, "not_a_kind"]) {
      expect(mobile.kindLabel(kind)).toBe(web.kindLabel(kind));
    }
  });

  it("the plan sentences, with and without skipped and unavailable changes", () => {
    for (const kept of [0, 3]) {
      for (const unavailable of [0, 2]) {
        const change = { add: 2, edit: 1, delete: 0, skipped: kept, unavailable };
        expect(mobile.changePlanSentence(change)).toBe(web.changePlanSentence(change));
      }
      const plan = { new: 3, overwrite: 1, unchanged: 0, kept };
      expect(mobile.planSentence(plan)).toBe(web.planSentence(plan));
    }
  });

  it("the saved and undone sentences", () => {
    for (const skipped of [null, undefined, 0, 1, 4]) {
      const counts = { new: 3, overwrite: 1, unchanged: 2, skipped };
      expect(mobile.savedSentence(counts)).toBe(web.savedSentence(counts));
    }
    expect(mobile.savedSentence({})).toBe(web.savedSentence({}));
    for (const kept of [0, 2]) {
      const revert = { restored: 1, removed: 3, kept };
      expect(mobile.undoneSentence(revert)).toBe(web.undoneSentence(revert));
      expect(mobile.changesUndoneSentence(revert)).toBe(web.changesUndoneSentence(revert));
    }
    for (const skipped of [0, 1]) {
      expect(mobile.changesSavedSentence(4, skipped)).toBe(web.changesSavedSentence(4, skipped));
    }
    expect(mobile.undoUntilLine("9 Jan 2027")).toBe(web.undoUntilLine("9 Jan 2027"));
  });

  it("the refused commit notice, with and without drafts that were unticked", () => {
    for (const changed of [0, 1, 3]) {
      for (const unticked of [[], ["invoice"], ["invoice", "invoice"], ["invoice", "work_log"]]) {
        expect(mobile.refusedCommitNotice(changed, unticked)).toBe(
          web.refusedCommitNotice(changed, unticked),
        );
      }
    }
  });

  it("the notes on a change", () => {
    for (const kind of CHANGE_KINDS) {
      expect(mobile.duplicateNote(kind)).toBe(web.duplicateNote(kind));
      expect(mobile.requiresNote(kind)).toBe(web.requiresNote(kind));
    }
    for (const kinds of [["invoice"], ["work_log", "invoice"], ["work_log"], []]) {
      expect(mobile.usedByNote(kinds)).toBe(web.usedByNote(kinds));
    }
    for (const names of [
      ["notes"],
      ["businessAddress"],
      ["notes", "businessAddress"],
      ["notes", "businessAddress", "clientAddress"],
    ]) {
      expect(mobile.paymentDetailsNote(names)).toBe(web.paymentDetailsNote(names));
    }
  });
});

describe("what happens to a balance", () => {
  it("rowStatusLabel for every status", () => {
    for (const status of ["new", "overwrite", "unchanged"] as const) {
      expect(mobile.rowStatusLabel(row({ status }))).toBe(web.rowStatusLabel(row({ status })));
    }
  });

  it("the replace label for every source of the value it replaces, and for none", () => {
    for (const priorSource of ["manual", "onboarding", "connected", "agent", "other", null]) {
      const r = row({ status: "overwrite", needsTick: true, prior: 4300, priorSource });
      expect(mobile.replaceLabel(r, "£4,300")).toBe(web.replaceLabel(r, "£4,300"));
    }
    const none = row({ needsTick: true });
    expect(mobile.replaceLabel(none, null)).toBe(web.replaceLabel(none, null));
  });
});

describe("dates", () => {
  const MOMENTS = [
    "2026-01-05T10:00:00.000Z",
    "2026-06-30T23:30:00.000Z",
    "2026-12-20T23:30:00.000Z",
    "2026-12-31T12:00:00.000Z",
    "2027-03-28T00:30:00.000Z",
  ];

  it("formatDate gives the UK day as web does", () => {
    for (const iso of MOMENTS) {
      expect(mobile.formatDate(iso)).toBe(web.formatDate(iso));
    }
    // 23:30 UTC on 30 June is 00:30 on 1 July in London.
    expect(mobile.formatDate("2026-06-30T23:30:00.000Z")).toBe("1 Jul 2026");
  });

  it("formatDate differs from web's only in how September is shortened", () => {
    // Web asks the browser for a short month, which newer engines spell "Sept"; the app writes
    // "Sep" with every other month, from its own table, on every phone.
    expect(web.formatDate("2026-09-14T10:00:00.000Z").replace("Sept", "Sep")).toBe(
      mobile.formatDate("2026-09-14T10:00:00.000Z"),
    );
    expect(mobile.formatDate("2026-09-14T10:00:00.000Z")).toBe("14 Sep 2026");
  });

  it("formatMonth is web's month name (October 2026), and leaves text that is not a month as it is", () => {
    for (const month of ["2026-01", "2026-08", "2026-12"]) {
      expect(mobile.formatMonth(month)).toBe(webFormatMonth(month));
    }
    expect(mobile.formatMonth("soon")).toBe("soon");
  });
});

describe("the names of fields and of the choices in them", () => {
  it("shares web's field labels, key for key", () => {
    expect(WEB_FIELD_LABELS.length).toBeGreaterThan(40);
    // A kind that has no labels of its own falls back to the shared ones.
    for (const [name, label] of WEB_FIELD_LABELS) {
      expect(mobile.reviewFieldLabel("not_a_kind", name)).toBe(label);
      expect(web.fieldLabel(name)).toBe(label);
    }
    expect(mobile.reviewFieldLabel("not_a_kind", "unknownField")).toBe(
      web.fieldLabel("unknownField"),
    );
  });

  it("names a field as its own kind's form does", () => {
    const names = [...WEB_FIELD_LABELS.map(([name]) => name), "unknownField"];
    for (const kind of [...CHANGE_KINDS, "not_a_kind"]) {
      for (const name of names) {
        expect([kind, name, mobile.reviewFieldLabel(kind, name)]).toEqual([
          kind,
          name,
          web.reviewFieldLabel(kind, name),
        ]);
      }
    }
    expect(web.reviewFieldLabel("account", "type")).toBe("Account type");
    expect(web.reviewFieldLabel("profile_finance", "hourlyRate")).toBe("Hourly rate before tax");
  });

  it("says Not set or None for an empty value, as each kind's field does", () => {
    for (const kind of [...CHANGE_KINDS, "not_a_kind"]) {
      for (const name of [
        "amount",
        "targetStoppingLines",
        "targetChangingLines",
        "excludedAccounts",
      ]) {
        expect(mobile.emptyValueLabel(kind, name)).toBe(web.emptyValueLabel(kind, name));
      }
    }
    expect(web.emptyValueLabel("retirement_plan", "excludedAccounts")).toBe("None");
  });

  const CHOICES = {
    tax_record: {
      type: values(TYPE_OPTIONS),
      source: Object.keys(SOURCE_LABEL),
      frequency: Object.keys(FREQUENCY_LABEL),
      category: [
        "sales",
        "other-income",
        "rent",
        "travel",
        "office-costs",
        "mortgage-interest",
        "not-a-category",
      ],
    },
    budget_entry: {
      category: ["housing", "bills", "expenses", "savings", "income", "groceries", "pets"],
      frequency: values(BUDGET_FREQUENCY_OPTIONS),
      ownership: values(ENTRY_OWNERSHIP_OPTIONS),
      linkKind: Object.keys(LINK_KIND_LABEL),
    },
    account: {
      type: Object.keys(TYPE_LABEL),
      accountSubtype: Object.keys(ACCOUNT_SUBTYPE_LABEL),
      studentLoanPlan: values(STUDENT_LOAN_PLAN_OPTIONS),
      repaymentType: values(MORTGAGE_REPAYMENT_OPTIONS),
      ownership: values(OWNERSHIP_OPTIONS),
    },
    retirement_plan: { targetFrom: ["typed", "budget"] },
    profile_finance: {
      employmentType: values(EMPLOYMENT_TYPE_OPTIONS),
      payFrequency: values(PAY_FREQUENCY_OPTIONS),
      payBasis: values(PAY_BASIS_ITEMS),
      taxRegion: values(TAX_REGION_OPTIONS),
      housingStatus: values(HOUSING_STATUS_OPTIONS),
      studentLoanPlans: [
        ...values(STUDENT_LOAN_OPTIONS),
        "PLAN_1,POSTGRAD",
        "PLAN_2,POSTGRAD",
        "PLAN_1,NOT_A_PLAN",
      ],
    },
  } satisfies Record<string, Record<string, Array<string>>>;

  it.each(Object.entries(CHOICES))("names every choice of %s as its form does", (kind, fields) => {
    for (const [field, choices] of Object.entries(fields)) {
      expect(choices.length).toBeGreaterThan(0);
      for (const choice of [...choices, "not_a_choice", ""]) {
        expect([kind, field, choice, mobile.reviewValueLabel(kind, field, choice)]).toEqual([
          kind,
          field,
          choice,
          web.reviewValueLabel(kind, field, choice),
        ]);
      }
      // Not a string: never a choice.
      expect(mobile.reviewValueLabel(kind, field, 3)).toBeUndefined();
      expect(web.reviewValueLabel(kind, field, 3)).toBeUndefined();
    }
  });

  it("names the plans a student loan can be, as Settings does", () => {
    expect(web.reviewValueLabel("profile_finance", "studentLoanPlans", "PLAN_1,POSTGRAD")).toBe(
      "Plan 1, Postgraduate loan",
    );
    expect(mobile.reviewValueLabel("profile_finance", "studentLoanPlans", "PLAN_1,POSTGRAD")).toBe(
      "Plan 1, Postgraduate loan",
    );
  });

  it("leaves a field that is not a choice to be formatted as it is", () => {
    expect(mobile.reviewValueLabel("work_log", "description", "Website")).toBeUndefined();
    expect(web.reviewValueLabel("work_log", "description", "Website")).toBeUndefined();
  });
});

describe("why a change cannot be saved", () => {
  const STATUSES: Array<ChangeRow["status"]> = ["conflict", "blocked", "ready"];

  it("gives the same reason for every code, kind and status", () => {
    const codes = [...CHANGE_VALIDATION_CODES, undefined] as const;
    for (const code of codes) {
      for (const kind of [...CHANGE_KINDS, undefined]) {
        for (const status of STATUSES) {
          const r = { code, kind, status };
          expect([code, kind, status, mobile.changeReason(r)]).toEqual([
            code,
            kind,
            status,
            web.changeReason(r),
          ]);
        }
      }
    }
    expect(CHANGE_VALIDATION_CODES.length).toBeGreaterThan(10);
  });
});

describe("the words web's components say inline", () => {
  const ACTIONS: Array<ChangeAction> = ["add", "edit", "delete"];

  it("pins the list page's words to its source", () => {
    for (const text of [
      mobile.LIST.title,
      mobile.LIST.review,
      mobile.LIST.view,
      mobile.LIST.received,
      "Your imports",
    ]) {
      expect(WEB).toContain(text);
    }
    expect(WEB).toContain('`${b.status === "staged" ? "Review" : "View"} import received ');
  });

  it("pins the outcome line of each row to web's", () => {
    const base = {
      counts: { staged: 6, new: 3, overwrite: 1, changes: undefined },
      status: "staged",
      mode: "import",
    };
    const changeCounts = { add: 2, edit: 2, delete: 3, saved: 4 };
    for (const status of ["staged", "committed", "reverted", "expired"] as const) {
      for (const mode of ["import", "changes"] as const) {
        const batch = {
          ...base,
          status,
          mode,
          counts: { ...base.counts, changes: mode === "changes" ? changeCounts : undefined },
        };
        expect([status, mode, mobile.outcomeLine(batch)]).toEqual([
          status,
          mode,
          // Web's own sentence for each, by hand: 6 balances; 7 changes; 3 + 1 saved or 4 saved.
          expectedOutcome(status, mode),
        ]);
      }
    }
    for (const text of ["Undone", "Cleared without saving", "to review"]) {
      expect(WEB).toContain(text);
    }
  });

  it("says what is waiting in a row as web's count sentences do, singular and plural", () => {
    for (const n of [0, 1, 2, 1200]) {
      const balances = { status: "staged", mode: "import", counts: { staged: n } };
      expect(mobile.outcomeLine(balances)).toBe(`${web.balancesLabel(n)} to review`);
      const changes = {
        status: "staged",
        mode: "changes",
        counts: { changes: { add: n, edit: 0, delete: 0 } },
      };
      expect(mobile.outcomeLine(changes)).toBe(web.changesToReview(n));
    }
    expect(web.changesToReview(1)).toBe("1 change to review");
  });

  it("pins the review page's titles, figures and buttons to its source", () => {
    const { REVIEW, CHANGES } = mobile;
    for (const key of [
      "title",
      "saved",
      "undone",
      "newBalances",
      "replaced",
      "unchanged",
      "skipped",
      "undo",
      "undoTitle",
      "updating",
      "saving",
      "undoing",
    ] as const) {
      expect([key, WEB.includes(REVIEW[key])]).toEqual([key, true]);
    }
    for (const key of Object.keys(CHANGES)) {
      expect([key, WEB.includes(CHANGES[key] ?? "")]).toEqual([key, true]);
    }
    expect(WEB).toContain(REVIEW.savedOn("{formatDate(batch.committedAt)}"));
    expect(WEB).toContain(REVIEW.undoneOn("{formatDate(batch.revertedAt)}"));
    expect(REVIEW.cancel).toBe("Cancel");
    expect(WEB).toContain('cancelLabel="Cancel"');
  });

  it("pins the account matching and the table's words to their source", () => {
    const { MAPPING, DIFF } = mobile;
    expect(WEB).toContain(MAPPING.heading);
    expect(WEB).toContain(MAPPING.stagedType("${a.type}"));
    expect(WEB).toContain(MAPPING.matched);
    for (const key of [
      "heading",
      "allChanges",
      "note",
      "inTheImport",
      "savedNow",
      "none",
      "willBeSaved",
      "skippedUnlessTicked",
    ] as const) {
      expect([key, WEB.includes(DIFF[key])]).toEqual([key, true]);
    }
    expect(DIFF.inTheImportHint("M", "A", "V")).toBe("M, A: V in the import");
    expect(WEB).toContain("in the import`");
  });

  it("names each action before a change's title as web's visually hidden prefix does", () => {
    for (const action of ACTIONS) {
      const name = mobile.PHONE.changeTickName(action, "Gym");
      expect(name).toBe(`${web.ACTION_PREFIX[action]} Gym`);
    }
  });
});

describe("words only the phone needs", () => {
  it("lists them apart from web's, in plain en-GB with no em dash or exclamation mark", () => {
    const all: ReadonlyArray<unknown> = Object.values(mobile.PHONE);
    const words = all.filter((v): v is string => typeof v === "string");
    expect(words.length).toBeGreaterThan(8);
    for (const text of words) {
      expect(text).not.toMatch(/[—!&]/);
      expect(text.split(/[.?]\s/).every((s) => s.split(/\s+/).length <= 25)).toBe(true);
    }
  });
});

function expectedOutcome(status: string, mode: string): string {
  const changes = mode === "changes";
  switch (status) {
    case "staged":
      // 2 + 2 + 3 = 7 changes, or 6 monthly balances.
      return changes ? "7 changes to review" : "6 monthly balances to review";
    case "committed":
      return changes ? "4 saved" : "4 saved";
    case "reverted":
      return "Undone";
    default:
      return "Cleared without saving";
  }
}
