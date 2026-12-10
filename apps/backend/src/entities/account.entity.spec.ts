import "reflect-metadata";
import { ACCOUNT_TYPES } from "@flump/api-contract";
import { getMetadataArgsStorage } from "typeorm";
import { describe, expect, it } from "vite-plus/test";
import { ACCOUNT_TYPES_AT_1796930000000 } from "../migrations/OverdraftToCurrent1796930000000";
import { STORED_NEGATIVE_ACCOUNT_TYPES } from "../modules/snapshots/stored-balance";
import { Account } from "./account.entity";

const typesIn = (expression: string): Array<string> =>
  [...expression.matchAll(/'([^']+)'/g)].map((m) => m[1] as string);

/**
 * System audit slice 9: the database check on `accounts.type`, the entity's copy of it (so a
 * synchronize-built database keeps it) and the API contract's list name the same ten types (the
 * latest frozen list: OverdraftToCurrent1796930000000 removed Overdraft).
 * A new account type needs a migration that widens the check, and this test says so.
 */
describe("CHK_accounts_type", () => {
  it("the entity's check lists exactly the contract's account types", () => {
    const check = getMetadataArgsStorage().checks.find(
      (c) => c.target === Account && c.name === "CHK_accounts_type",
    );
    expect(check).toBeDefined();
    expect(typesIn(check?.expression ?? "").sort()).toEqual([...ACCOUNT_TYPES].sort());
  });

  it("the latest migration's frozen list is the contract's list", () => {
    expect([...ACCOUNT_TYPES_AT_1796930000000].sort()).toEqual([...ACCOUNT_TYPES].sort());
    expect(ACCOUNT_TYPES).not.toContain("Overdraft");
  });

  it("the entity's liability check lists exactly the stored-negative types", () => {
    const check = getMetadataArgsStorage().checks.find(
      (c) => c.target === Account && c.name === "CHK_accounts_liability_balance_non_positive",
    );
    expect(typesIn(check?.expression ?? "")).toEqual([...STORED_NEGATIVE_ACCOUNT_TYPES]);
  });
});
