import { BadRequestException } from "@nestjs/common";
import { describe, expect, it } from "vite-plus/test";
import type { ImportBatch } from "../../entities/import-batch.entity";
import {
  cellKey,
  changeKindsOf,
  checkAliasMatches,
  classifyRows,
  holdsOf,
  parseStageInput,
} from "./import-helpers";
import type { StageImportInput } from "./imports.types";

const stage = (
  accounts: StageImportInput["accounts"],
  balances: StageImportInput["balances"],
): StageImportInput => ({ idempotencyKey: "overdraft-alias-1", accounts, balances });

describe("parseStageInput: an incoming Overdraft is a current account below zero", () => {
  it("stages an Overdraft row as Current and its balances as minus the amount overdrawn", () => {
    const parsed = parseStageInput(
      stage(
        [
          { ref: "od", name: "Bank overdraft", type: "Overdraft", details: { interestRate: 39.9 } },
          { ref: "cur", name: "Everyday", type: "Current" },
        ],
        [
          // 300 overdrawn, sent positive: stored as -300.
          { accountRef: "od", month: "2026-10", value: 300 },
          // Sent already negative: stays -120.5.
          { accountRef: "od", month: "2026-11", value: -120.5 },
          // Nothing overdrawn: 0, never -0.
          { accountRef: "od", month: "2026-09", value: 0 },
          // A current account's own balance keeps its sign: +250.
          { accountRef: "cur", month: "2026-10", value: 250 },
        ],
      ),
    );
    expect(parsed.accounts).toEqual([
      {
        ref: "od",
        name: "Bank overdraft",
        type: "Current",
        importedAs: "Overdraft",
        details: { interestRate: 39.9 },
      },
      { ref: "cur", name: "Everyday", type: "Current" },
    ]);
    expect(parsed.balances.map((b) => b.value)).toEqual([-300, -120.5, 0, 250]);
    expect(Object.is(parsed.balances[2]?.value, -0)).toBe(false);
  });

  it("still refuses a type it does not know", () => {
    expect(() => parseStageInput(stage([{ ref: "x", name: "X", type: "Overdrafts" }], []))).toThrow(
      BadRequestException,
    );
  });

  it("refuses an account ref listed twice, naming the ref", () => {
    expect(() =>
      parseStageInput(
        stage(
          [
            { ref: "od", name: "Bank overdraft", type: "Overdraft" },
            { ref: "od", name: "Bank overdraft", type: "Current" },
          ],
          [],
        ),
      ),
    ).toThrow("account ref od is listed more than once");
  });

  it("leaves a numeric string as sent for stage to refuse as bad_value, never unsigned", () => {
    const balance = { accountRef: "od", month: "2026-10", value: 300 };
    // As a client that skips the contract could send it: the value as a numeric string.
    Reflect.set(balance, "value", "300");
    const parsed = parseStageInput(
      stage([{ ref: "od", name: "Bank overdraft", type: "Overdraft" }], [balance]),
    );
    expect(parsed.balances[0]?.value).toBe("300");
  });
});

describe("checkAliasMatches: a staged overdraft matches only a current account", () => {
  const ACCOUNT = "00000000-0000-4000-8000-000000000001";
  const overdraft = [
    { ref: "od", name: "Bank overdraft", type: "Current", importedAs: "Overdraft" },
  ];
  const toAccount = new Map([["od", ACCOUNT]]);

  it("lets it match a Current account", () => {
    expect(() =>
      checkAliasMatches(overdraft, toAccount, new Map([[ACCOUNT, "Current"]])),
    ).not.toThrow();
  });

  // "Overdraft": no saved account has that type any more (OverdraftToCurrent1796930000000).
  it.each(["Saving", "Credit Card", "Loan", "Overdraft"])(
    "refuses to match it to a %s account",
    (type) => {
      expect(() => checkAliasMatches(overdraft, toAccount, new Map([[ACCOUNT, type]]))).toThrow(
        "Imported account in row od: an overdraft can be matched only to a current account",
      );
    },
  );

  it("lets a ref staged as Current, or left unmatched, through as before", () => {
    const plain = [{ ref: "od", name: "Everyday", type: "Current" }];
    expect(() => checkAliasMatches(plain, toAccount, new Map([[ACCOUNT, "Saving"]]))).not.toThrow();
    expect(() => checkAliasMatches(overdraft, new Map([["od", null]]), new Map())).not.toThrow();
  });
});

type Held = Pick<ImportBatch, "status" | "payload" | "revertData">;
const payload = (
  accounts: ImportBatch["payload"]["accounts"],
  balances: ImportBatch["payload"]["balances"],
) => ({ accounts, balances, chunkKeys: [] });
const revertRow = (accountId: string, month: number) => ({
  accountId,
  year: 2026,
  month,
  written: 10,
  prior: null,
});
describe("holdsOf: what an import in the list is about", () => {
  const committed: Held = {
    status: "committed",
    payload: payload([], []),
    revertData: {
      rows: [revertRow("id-1", 12), revertRow("id-1", 9), revertRow("gone", 1)],
      createdAccountIds: [],
      balances: [],
      skippedManual: [],
    },
  };

  it("names up to three staged accounts, counts them all, and gives the first and last month", () => {
    const refs = ["a", "b", "c", "d"];
    const batch: Held = {
      status: "staged",
      payload: payload(
        refs.map((ref) => ({ ref, name: `Account ${ref}`, type: "Saving" })),
        refs.map((accountRef, i) => ({ accountRef, month: `2026-0${9 - i}`, value: 1 })),
      ),
      revertData: null,
    };
    expect(holdsOf(batch, new Map())).toEqual({
      accounts: ["Account a", "Account b", "Account c"],
      accountCount: 4,
      from: "2026-06",
      to: "2026-09",
    });
  });

  it("names a saved import's accounts as they are called now, leaving out a deleted one and its months", () => {
    expect(holdsOf(committed, new Map([["id-1", "House ISA"]]))).toEqual({
      accounts: ["House ISA"],
      accountCount: 1,
      from: "2026-09",
      to: "2026-12",
    });
  });

  it("counts two accounts that share a name", () => {
    const same = new Map([
      ["id-1", "House ISA"],
      ["gone", "House ISA"],
    ]);
    expect(holdsOf(committed, same)).toMatchObject({
      accounts: ["House ISA", "House ISA"],
      accountCount: 2,
    });
  });

  it("is null once undone or expired, and on a change set", () => {
    expect(holdsOf({ ...committed, status: "reverted" }, new Map())).toBeNull();
    const cleared: Held = { status: "expired", payload: payload([], []), revertData: null };
    expect(holdsOf(cleared, new Map())).toBeNull();
    expect(holdsOf({ ...cleared, status: "staged" }, new Map())).toBeNull();
  });
});

describe("classifyRows: a closed account takes only the months before it closed", () => {
  const NOW = new Date("2027-01-15T12:00:00Z");
  const balances = ["2026-11", "2026-12", "2027-01"].map((month) => ({
    accountRef: "old",
    month,
    value: 300,
  }));
  const statuses = (closedOn: string | null) =>
    classifyRows(
      balances,
      new Map([["old", { id: "acc", type: "Saving", connected: false, closedOn }]]),
      new Map(),
      NOW,
    ).map((row) => row.status);

  it("leaves out the closing month and later, and takes them all while it is open", () => {
    expect(statuses("2026-12-22")).toEqual(["new", "error", "error"]);
    expect(statuses(null)).toEqual(["new", "new", "new"]);
  });
});

const bankRow = (month: string, value: number) => ({ accountRef: "bank", month, value });

describe("classifyRows: a bank-connected account keeps the months its bank recorded", () => {
  const NOW = new Date("2026-11-14T12:00:00Z");
  const classify = (firstBankMonth: string | null) =>
    classifyRows(
      [
        bankRow("2026-07", 1),
        bankRow("2026-08", 2),
        bankRow("2026-08", 800),
        bankRow("2026-09", 3),
        bankRow("2026-11", 4),
      ],
      new Map([["bank", { id: "acc", type: "Saving", connected: true, firstBankMonth }]]),
      new Map([
        [
          cellKey("acc", 2026, 8),
          { value: 800, asOfDate: "2026-08-31", source: "connected", importBatchId: null },
        ],
      ]),
      NOW,
    ).map((r) => [r.status, "needsTick" in r && r.needsTick]);

  it("leaves out a bank month and a gap after it, and takes earlier months and the current one", () => {
    expect(classify("2026-08")).toEqual([
      ["new", false],
      ["error", false],
      ["unchanged", false],
      ["error", false],
      ["new", true],
    ]);
  });
});

const change = (ref: string, kind: "work_log" | "invoice") => ({
  ref,
  kind,
  action: "delete" as const,
  id: ref,
  version: "1",
});

describe("changeKindsOf: what a waiting change set is about", () => {
  const changes = [change("w1", "work_log"), change("i1", "invoice"), change("w2", "work_log")];

  it("counts each kind in staged order, and only while it waits", () => {
    const held = { payload: { ...payload([], []), changes } };
    expect(changeKindsOf({ ...held, status: "staged" })).toEqual([
      { kind: "work_log", count: 2 },
      { kind: "invoice", count: 1 },
    ]);
    expect(changeKindsOf({ ...held, status: "committed" })).toEqual([]);
    expect(changeKindsOf({ status: "staged", payload: payload([], []) })).toEqual([]);
  });
});
