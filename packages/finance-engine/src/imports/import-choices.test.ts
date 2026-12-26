import { describe, expect, it } from "vite-plus/test";
import { PREVIEW } from "./fixtures.js";
import {
  accountTickState,
  choicesAfterArrival,
  importCommit,
  importPlan,
  INITIAL_CHOICES,
  losesReplaceTick,
  propertyNameOf,
  toggleAccount,
  toggleRows,
  typedName,
} from "./import-choices.js";
import type { ImportChoices } from "./import-choices.js";

const { accounts, rows } = PREVIEW;
const [saver, isa] = accounts;
const SAVED_ID = "a0000000-0000-4000-8000-000000000002";
const MAP = { saver: SAVED_ID, isa: null };
const ISA_KEYS = ["isa:2026-08", "isa:2026-09", "isa:2026-10"];
const isaState = (choices: ImportChoices) => isa && accountTickState(rows, isa, true, choices);

describe("import choices", () => {
  it("starts with everything saved but the row that would replace a typed value", () => {
    expect(importPlan(PREVIEW, MAP, INITIAL_CHOICES)).toEqual({
      accounts: 1,
      new: 3,
      overwrite: 1,
      unchanged: 1,
      skipped: 1,
    });
    expect(importCommit(PREVIEW, MAP, INITIAL_CHOICES)).toEqual({
      accountMap: MAP,
      overwriteManual: [],
    });
  });

  it("leaves a whole account out, and brings it back", () => {
    const out = toggleAccount(rows, INITIAL_CHOICES, "isa", false);
    expect(isaState(out)).toBe("none");
    expect(importPlan(PREVIEW, MAP, out)).toMatchObject({ accounts: 0, new: 0, skipped: 4 });
    expect(importCommit(PREVIEW, MAP, out)).toEqual({
      accountMap: MAP,
      overwriteManual: [],
      leaveOutAccounts: ["isa"],
    });
    const back = toggleAccount(rows, out, "isa", true);
    expect(isaState(back)).toBe("all");
    expect(importPlan(PREVIEW, MAP, back)).toEqual(importPlan(PREVIEW, MAP, INITIAL_CHOICES));
  });

  it("leaves one month out, then the account once every month is unticked", () => {
    const one = toggleRows(rows, INITIAL_CHOICES, ["isa:2026-09"], false);
    expect(isaState(one)).toBe("some");
    expect(importCommit(PREVIEW, MAP, one).leaveOutRows).toEqual(["isa:2026-09"]);
    const all = toggleRows(rows, one, ISA_KEYS, false);
    expect(isaState(all)).toBe("none");
    expect(importCommit(PREVIEW, MAP, all)).toMatchObject({ leaveOutAccounts: ["isa"] });
    const first = toggleRows(rows, all, ["isa:2026-08"], true);
    expect(isaState(first)).toBe("some");
    expect(importPlan(PREVIEW, MAP, first)).toMatchObject({ accounts: 1, new: 1 });
  });

  it("never ticks a row that would replace a typed value with its account", () => {
    const out = toggleAccount(rows, INITIAL_CHOICES, "saver", false);
    const back = toggleAccount(rows, out, "saver", true);
    expect(importCommit(PREVIEW, MAP, back).overwriteManual).toEqual([]);
    const ticked = toggleRows(rows, back, ["saver:2026-09"], true);
    expect(importCommit(PREVIEW, MAP, ticked).overwriteManual).toEqual(["saver:2026-09"]);
    expect(importPlan(PREVIEW, MAP, ticked)).toMatchObject({ overwrite: 2, skipped: 0 });
  });

  it("has no tick for a matched account with only rows that need their own", () => {
    const flagged = rows.filter((r) => r.ref === "saver" && r.status !== "overwrite");
    expect(saver && accountTickState(flagged, saver, false, INITIAL_CHOICES)).toBe("nothing");
    expect(isa && accountTickState([], isa, true, INITIAL_CHOICES)).toBe("all");
  });

  it("sends a new name for a new account only, trimmed", () => {
    const named = { ...INITIAL_CHOICES, names: { isa: "  House ISA ", saver: "Other" } };
    expect(importCommit(PREVIEW, MAP, named).accountNames).toEqual({ isa: "House ISA" });
    expect(
      importCommit(PREVIEW, MAP, { ...named, names: { isa: "Stocks ISA" } }).accountNames,
    ).toBeUndefined();
  });

  it("keeps an account left out when more of its months arrive", () => {
    const out = toggleAccount(rows, INITIAL_CHOICES, "isa", false);
    const late: typeof rows = rows
      .slice(3, 4)
      .map((r) => ({ ...r, key: "isa:2026-11", month: "2026-11" }));
    const grown = [...rows, ...late];
    const kept = choicesAfterArrival(rows, grown, out);
    expect(importPlan({ accounts, rows: grown }, MAP, kept)).toMatchObject({ accounts: 0, new: 0 });
    const one = toggleRows(grown, kept, ["isa:2026-08"], true);
    expect(importPlan({ accounts, rows: grown }, MAP, one)).toMatchObject({ new: 1 });
  });

  it("keeps a matched account in the import when only its flagged row is ticked and unticked", () => {
    const flagged = rows.filter((r) => r.needsTick);
    const key = flagged[0]?.key ?? "";
    const ticked = toggleRows(flagged, INITIAL_CHOICES, [key], true);
    const back = toggleRows(flagged, ticked, [key], false);
    expect([...back.leftAccounts]).toEqual([]);
    expect(importCommit({ accounts, rows: flagged }, MAP, back)).toEqual({
      accountMap: MAP,
      overwriteManual: [],
    });
  });

  it("knows when a balance ticked to replace has changed since", () => {
    const key = rows.find((r) => r.needsTick)?.key ?? "";
    const ticked = toggleRows(rows, INITIAL_CHOICES, [key], true);
    const moved = rows.map((r) => (r.key === key ? { ...r, prior: (r.prior ?? 0) + 1 } : r));
    expect(losesReplaceTick(rows, rows, ticked)).toBe(false);
    expect(losesReplaceTick(rows, moved, ticked)).toBe(true);
    expect(losesReplaceTick(rows, moved, INITIAL_CHOICES)).toBe(false);
  });

  it("reads no name for a ref named like a part of every object", () => {
    const odd = { accounts: [{ ref: "constructor", name: "Pot", type: "Saving" }], rows: [] };
    expect(typedName(INITIAL_CHOICES, "constructor")).toBe("");
    expect(importCommit(odd, { constructor: null }, INITIAL_CHOICES)).toEqual({
      accountMap: { constructor: null },
      overwriteManual: [],
    });
  });
});

describe("the property a new mortgage is on", () => {
  const home = { ref: "home", name: "Our home", type: "Property", suggestedAccountId: null };
  const loan = {
    ...home,
    ref: "loan",
    name: "Loan",
    type: "Mortgage",
    details: { propertyRef: "home" },
  };
  const existing = [
    { id: "p", name: "Flat", type: "Property" },
    { id: "s", name: "Saver", type: "Saving" },
  ];
  const named = (map: Record<string, string | null>, choices: Partial<ImportChoices> = {}) =>
    propertyNameOf(loan, [home, loan], {
      map,
      choices: { ...INITIAL_CHOICES, ...choices },
      existing,
    });

  it("is named as it will be saved", () => {
    expect(named({ home: null })).toBe("Our home");
    expect(named({ home: null }, { names: { home: " Cottage " } })).toBe("Cottage");
    expect(named({ home: "p" })).toBe("Flat");
  });

  it("is not named when the mortgage will be saved on none", () => {
    expect(named({ home: null }, { leftAccounts: new Set(["home"]) })).toBeUndefined();
    expect(named({ home: "s" })).toBeUndefined();
    expect(
      propertyNameOf(home, [home], { map: {}, choices: INITIAL_CHOICES, existing }),
    ).toBeUndefined();
  });
});
