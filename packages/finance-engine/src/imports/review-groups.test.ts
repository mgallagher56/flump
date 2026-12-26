import { describe, expect, it } from "vite-plus/test";
import {
  ACCOUNT_CHANGE_ROWS,
  BUSINESS_DETAILS_ROW,
  CHANGE_ROWS,
  FIRST_LOAD_ROWS,
  INVOICE_ENTRY_SWAP,
  PREVIEW_ACCOUNTS,
  PREVIEW_ROWS,
  INVOICE_STATUS_ROWS,
} from "./fixtures.js";
import {
  balancesByAccount,
  MIN_GROUP_ROWS,
  reviewCells,
  reviewSections,
  tickState,
  toggleAll,
} from "./review-groups.js";
import { initialChangeSelection } from "./review.js";
import type { ChangeRow } from "./review.js";

const byRef = (rows: ReadonlyArray<ChangeRow>, ref: string): ChangeRow => {
  const row = rows.find((r) => r.ref === ref);
  if (!row) {
    throw new Error(`no fixture ${ref}`);
  }
  return row;
};
const section = (rows: ReadonlyArray<ChangeRow>, kind: string) => {
  const found = reviewSections(rows).find((s) => s.kind === kind);
  if (!found) {
    throw new Error(`no section ${kind}`);
  }
  return found;
};
const refs = (rows: ReadonlyArray<ChangeRow>) => rows.map((r) => r.ref);

describe("reviewSections", () => {
  it("summarises one-off tax records by year, source and type, with their total and largest", () => {
    const { groups } = section(FIRST_LOAD_ROWS, "tax_record");
    expect(groups).toHaveLength(1);
    const [group] = groups;
    expect(group?.of).toEqual({ taxYear: "2025/26", source: "rental", type: "expense" });
    expect(refs(group?.rows ?? [])).toEqual(["t1", "t2", "t3", "t4"]);
    // 90 + 240.50 + 65 + 410 = 805.50.
    expect(group?.total).toBe(805.5);
    expect(group?.largest?.ref).toBe("t4");
    expect(group?.dates?.first.after).toBe("2025-05-02");
    expect(group?.dates?.last.after).toBe("2026-01-20");
  });

  it("starts a new tax year group on 6 April", () => {
    const rows = FIRST_LOAD_ROWS.slice(0, 4).flatMap((r) => [
      r,
      {
        ...r,
        ref: `${r.ref}-next`,
        fields: r.fields.map((f) => (f.name === "date" ? { ...f, after: "2026-04-06" } : f)),
      },
    ]);
    expect(section(rows, "tax_record").groups.map((g) => g.of.taxYear)).toEqual([
      "2025/26",
      "2026/27",
    ]);
  });

  it("lists a repeating record and a possible duplicate on their own", () => {
    expect(refs(section(FIRST_LOAD_ROWS, "tax_record").single)).toEqual(["t5", "t6"]);
  });

  it("summarises month-end balances by account, oldest and newest month, with no total", () => {
    const [group] = section(FIRST_LOAD_ROWS, "balance").groups;
    expect(group?.of).toEqual({ account: "Easy access saver" });
    expect(group?.total).toBeNull();
    expect(group?.dates?.first.after).toBe("August 2026");
    expect(group?.dates?.last.after).toBe("November 2026");
  });

  it("lists balances one by one when a month appears twice under one account name", () => {
    const twin = { ...byRef(FIRST_LOAD_ROWS, "b1"), ref: "b9" };
    expect(section([...FIRST_LOAD_ROWS, twin], "balance").groups).toEqual([]);
  });

  it("needs at least four rows to summarise", () => {
    const three = FIRST_LOAD_ROWS.slice(0, MIN_GROUP_ROWS - 1);
    expect(section(three, "tax_record").groups).toEqual([]);
    expect(section(three, "tax_record").single).toHaveLength(3);
  });

  it.each<[string, Partial<ChangeRow>]>([
    ["an edit", { action: "edit" }],
    ["a delete", { action: "delete" }],
    ["a conflict", { status: "conflict" }],
    ["a blocked change", { status: "blocked" }],
    ["a possible duplicate", { possibleDuplicate: true }],
    ["a change with a warning", { confirm: "business_details" }],
    ["a change that needs another", { requires: ["t2"] }],
  ])("never summarises %s", (_, patch) => {
    const rows = [
      ...FIRST_LOAD_ROWS.slice(0, 4),
      { ...byRef(FIRST_LOAD_ROWS, "t1"), ref: "own", ...patch },
      { ...byRef(FIRST_LOAD_ROWS, "t2"), ref: "t2b" },
    ];
    expect(refs(section(rows, "tax_record").single)).toContain("own");
  });

  it("never summarises a change another one uses", () => {
    const draft = { ...byRef(FIRST_LOAD_ROWS, "i1"), requires: ["t2"] };
    const rows = [...FIRST_LOAD_ROWS.slice(0, 5), draft];
    // t2 leaves the group, and three rows are too few for a summary.
    expect(section(rows, "tax_record").groups).toEqual([]);
  });

  it.each(["invoice", "invoicing_settings", "account", "savings_goal", "debt_payoff_goal"])(
    "never summarises %s records",
    (kind) => {
      const rows = FIRST_LOAD_ROWS.slice(0, 4).map((r) => ({ ...r, kind }));
      expect(section(rows, kind).groups).toEqual([]);
    },
  );

  it("lists adds, then edits, then deletes", () => {
    const rows = [byRef(CHANGE_ROWS, "c5"), byRef(CHANGE_ROWS, "c3"), byRef(CHANGE_ROWS, "c1")];
    expect(refs(section(rows, "work_log").single)).toEqual(["c1", "c3", "c5"]);
  });

  it("holds every change once, whatever was sent", () => {
    const all = [...FIRST_LOAD_ROWS, ...CHANGE_ROWS, ...ACCOUNT_CHANGE_ROWS, BUSINESS_DETAILS_ROW];
    const unique = all.map((r, i) => ({ ...r, ref: `r${i}` }));
    const shown = reviewSections(unique).flatMap((s) => [
      ...s.groups.flatMap((g) => refs(g.rows)),
      ...refs(s.single),
    ]);
    expect(shown.sort()).toEqual(refs(unique).sort());
  });
});

describe("reviewCells", () => {
  it("shows an invoice to mark as paid by its status and paid date, not the fields it keeps", () => {
    const { date, amount, details } = reviewCells(byRef(INVOICE_STATUS_ROWS, "p2"));
    expect([date?.name, amount?.name, ...details.map((f) => f.name)]).toEqual([
      "issueDate",
      "total",
      "status",
      "paidDate",
    ]);
  });

  it("dates a business payment by the day it was paid, not the day it was paid back", () => {
    const { date, amount, details } = reviewCells({
      ref: "b1",
      kind: "business_payment",
      action: "add",
      status: "ready",
      possibleDuplicate: false,
      title: "Hosting",
      fields: [
        { name: "amount", before: null, after: 79, format: "money" },
        { name: "paidOn", before: null, after: "2026-12-03", format: "date" },
        { name: "repaidOn", before: null, after: "2026-12-20", format: "date" },
      ],
    });
    expect([date?.after, amount?.after, details.map((f) => f.name)]).toEqual([
      "2026-12-03",
      79,
      ["repaidOn"],
    ]);
  });

  it("leaves out what an edit does not change", () => {
    const cells = reviewCells(INVOICE_ENTRY_SWAP);
    expect(cells.amount?.name).toBe("total");
    // The number of entries stays 2 and VAT stays £0.
    expect(cells.details.map((f) => f.name)).toEqual(["workLogEntries", "subtotal"]);
  });

  it("leaves out text an add's title already says, and keeps the rest", () => {
    const cells = reviewCells(byRef(CHANGE_ROWS, "c1"));
    expect(cells.date?.after).toBe("2026-12-08");
    expect(cells.amount?.after).toBe(292.5);
    expect(cells.details.map((f) => f.name)).toEqual(["hoursWorked", "hourlyRate"]);
  });

  it("shows every field of an edit that changes nothing", () => {
    const row: ChangeRow = {
      ...byRef(CHANGE_ROWS, "c3"),
      fields: [{ name: "notes", before: "a", after: "a", format: "text" }],
    };
    expect(reviewCells(row).details).toHaveLength(1);
  });
});

describe("ticking all", () => {
  const start = initialChangeSelection(FIRST_LOAD_ROWS);

  it("starts with everything usual ticked, which reads as all", () => {
    expect(start.has("t6")).toBe(false);
    expect(tickState(FIRST_LOAD_ROWS, start)).toBe("all");
  });

  it("unticks and ticks a group again, leaving the rest alone", () => {
    const group = FIRST_LOAD_ROWS.slice(0, 4);
    const none = toggleAll(FIRST_LOAD_ROWS, start, group, false);
    expect(tickState(group, none)).toBe("none");
    expect(tickState(FIRST_LOAD_ROWS, none)).toBe("some");
    expect(toggleAll(FIRST_LOAD_ROWS, none, group, true)).toEqual(start);
  });

  it("never ticks a possible duplicate or a change with a warning, and always unticks them", () => {
    const rows = [...CHANGE_ROWS, BUSINESS_DETAILS_ROW, ...INVOICE_STATUS_ROWS];
    const all = toggleAll(rows, new Set(), rows, true);
    expect([...all].sort()).toEqual(["c1", "c3", "c5", "c6"]);
    expect(toggleAll(rows, new Set([...all, "c2", "s1", "p1"]), rows, false).size).toBe(0);
  });

  it("ticks what a ticked change needs, and unticks what used an unticked one", () => {
    const need = byRef(FIRST_LOAD_ROWS, "t1");
    const draft = { ...byRef(FIRST_LOAD_ROWS, "i1"), requires: ["t1"] };
    const rows = [need, draft];
    expect(toggleAll(rows, new Set(), [draft], true)).toEqual(new Set(["t1", "i1"]));
    expect(toggleAll(rows, new Set(["t1", "i1"]), [need], false).size).toBe(0);
  });

  it("leaves a change unticked when what it needs cannot be ticked for it", () => {
    const need = { ...byRef(FIRST_LOAD_ROWS, "t1"), possibleDuplicate: true };
    const draft = { ...byRef(FIRST_LOAD_ROWS, "i1"), requires: ["t1"] };
    expect(toggleAll([need, draft], new Set(), [draft], true).size).toBe(0);
  });

  it("says nothing can be ticked when no row can be saved", () => {
    expect(tickState([byRef(CHANGE_ROWS, "c4"), byRef(CHANGE_ROWS, "c7")], new Set())).toBe(
      "nothing",
    );
  });

  it("offers no tick all for rows that each need a look", () => {
    const only = [byRef(FIRST_LOAD_ROWS, "t6")];
    expect(tickState(only, new Set())).toBe("nothing");
    expect(tickState(only, new Set(["t6"]))).toBe("nothing");
  });
});

describe("balancesByAccount", () => {
  it("gives each account its months, first and last figure and what will happen", () => {
    const [saver, isa] = balancesByAccount(PREVIEW_ACCOUNTS, [...PREVIEW_ROWS].reverse());
    expect(saver?.rows.map((r) => r.month)).toEqual(["2026-08", "2026-09", "2026-10"]);
    expect([saver?.first?.value, saver?.last?.value]).toEqual([4200, 4500]);
    expect(saver).toMatchObject({ new: 0, overwrite: 2, unchanged: 1, needsTick: 1 });
    expect(isa).toMatchObject({ new: 3, overwrite: 0, unchanged: 0, needsTick: 0 });
  });

  it("keeps an account with no balances, which is still created", () => {
    expect(balancesByAccount(PREVIEW_ACCOUNTS, [])).toMatchObject([
      { account: { ref: "saver" }, rows: [], first: null, last: null },
      { account: { ref: "isa" }, rows: [], first: null, last: null },
    ]);
  });
});
