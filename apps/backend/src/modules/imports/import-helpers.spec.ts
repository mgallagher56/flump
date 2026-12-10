import { BadRequestException } from "@nestjs/common";
import { describe, expect, it } from "vite-plus/test";
import { checkAliasMatches, parseStageInput } from "./import-helpers";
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
