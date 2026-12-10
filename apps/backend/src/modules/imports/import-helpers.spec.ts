import { BadRequestException } from "@nestjs/common";
import { describe, expect, it } from "vite-plus/test";
import { parseStageInput } from "./import-helpers";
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
      { ref: "od", name: "Bank overdraft", type: "Current", details: { interestRate: 39.9 } },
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
});
