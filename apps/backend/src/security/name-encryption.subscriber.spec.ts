import { keyringFromSecret } from "@flump/banking/server";
import type { ObjectLiteral } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { AccountGoal } from "../entities/account-goal.entity";
import { Account } from "../entities/account.entity";
import { BudgetEntry } from "../entities/budget-entry.entity";
import { McpToken } from "../entities/mcp-token.entity";
import { SavedPlan } from "../entities/saved-plan.entity";
import { UserProfile } from "../entities/user-profile.entity";
import { decryptName, encryptName, NameCipherError } from "./name-cipher";
import {
  decryptLoadedName,
  encryptInsertedName,
  encryptUpdatedName,
  NameEncryptionSubscriber,
  restorePlainName,
} from "./name-encryption.subscriber";
import type { NameEntityMetadata } from "./name-encryption.subscriber";

const SECRET = "s".repeat(48);
const RING = keyringFromSecret(SECRET);
const ID = "5d1f1f7c-3b0e-4f43-9e43-7d7b8d2b0c11";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Just enough metadata: the table name and the column lookup the subscriber uses. */
function metadata(tableName: string, column: string, propertyName: string): NameEntityMetadata {
  return {
    tableName,
    findColumnWithDatabaseName: (name) => (name === column ? { propertyName } : undefined),
  };
}

const ACCOUNTS = metadata("accounts", "name", "name");
// A property name that differs from the column, to prove the lookup is used.
const GOALS = metadata("account_goals", "label", "goalLabel");
// No column metadata at all: the column name is used as the property.
const TOKENS = metadata("mcp_tokens", "unused", "unused");
const BUDGET = metadata("budget_entries", "name", "name");

/** The subscriber's hooks with only the event fields it reads. */
interface LooseSubscriber {
  afterLoad(entity: ObjectLiteral, event?: { metadata: NameEntityMetadata }): void;
  beforeInsert(event: { metadata: NameEntityMetadata; entity: ObjectLiteral }): void;
  afterInsert(event: { entity: ObjectLiteral }): void;
  beforeUpdate(event: {
    metadata: NameEntityMetadata;
    entity: ObjectLiteral | undefined;
    databaseEntity: ObjectLiteral;
  }): void;
  afterUpdate(event: { entity: ObjectLiteral | undefined }): void;
}

const account = (fields: Partial<Account>) => Object.assign(new Account(), fields);
const profile = (fields: Partial<UserProfile>) => Object.assign(new UserProfile(), fields);
const token = (fields: Partial<McpToken>) => Object.assign(new McpToken(), fields);
const goal = (fields: Partial<AccountGoal>, goalLabel: string | null) =>
  Object.assign(new AccountGoal(), fields, { goalLabel });

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("RAILWAY_ENVIRONMENT", "");
  vi.stubEnv("NAME_ENCRYPTION_KEYS", "");
  vi.stubEnv("NAME_ENCRYPTION_KEY", SECRET);
  vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("with the mode off", () => {
  it("leaves every value and id alone", () => {
    vi.stubEnv("NAME_ENCRYPTION_MODE", "");
    const stored = encryptName("accounts", "name", ID, "Kept", RING);
    const loaded = account({ id: ID, name: stored });
    decryptLoadedName(ACCOUNTS, loaded);
    expect(loaded.name).toBe(stored);

    const fresh = account({ name: "Plain" });
    encryptInsertedName(ACCOUNTS, fresh);
    expect(fresh.id).toBeUndefined();
    expect(fresh.name).toBe("Plain");

    const valuesOnly = account({ name: "Plain" });
    encryptUpdatedName(ACCOUNTS, valuesOnly, undefined);
    expect(valuesOnly.name).toBe("Plain");
  });
});

const readPlan = (row: SavedPlan) => [
  decryptName("plans", "name", ID, row.name, RING),
  decryptName("plans", "changes", ID, row.changes, RING),
];

describe("a table with two protected columns", () => {
  const PLANS: NameEntityMetadata = {
    tableName: "plans",
    findColumnWithDatabaseName: (name) => ({ propertyName: name }),
  };
  it("encrypts both under their own column, puts both back, and decrypts both", () => {
    const row = Object.assign(new SavedPlan(), { id: ID, name: "Move", changes: "[]" });
    encryptInsertedName(PLANS, row);
    expect(readPlan(row)).toEqual(["Move", "[]"]);
    expect(() => decryptName("plans", "changes", ID, row.name, RING)).toThrow(NameCipherError);
    const stored = Object.assign(new SavedPlan(), row);
    restorePlainName(row);
    expect([row.name, row.changes]).toEqual(["Move", "[]"]);
    decryptLoadedName(PLANS, stored);
    expect([stored.name, stored.changes]).toEqual(["Move", "[]"]);
    encryptUpdatedName(PLANS, stored, undefined);
    expect(readPlan(stored)).toEqual(["Move", "[]"]);
  });

  it("refuses an update of either column with no row id", () => {
    for (const values of [{ name: "Move" }, { changes: "[]" }]) {
      const row = Object.assign(new SavedPlan(), values);
      expect(() => encryptUpdatedName(PLANS, row, undefined)).toThrow(
        `plans.${Object.keys(values)[0]} is updated without its row id`,
      );
    }
  });
});

describe("a person's first and last name (user_profiles)", () => {
  const PROFILES: NameEntityMetadata = {
    tableName: "user_profiles",
    findColumnWithDatabaseName: (name) =>
      ({ first_name: { propertyName: "firstName" }, last_name: { propertyName: "lastName" } })[
        name
      ],
  };
  it("encrypts both names under the profile row and their own column, and leaves other fields", () => {
    const row = profile({
      userId: "user_1",
      firstName: "Ada",
      lastName: "Lovelace",
      currency: "GBP",
    });
    encryptInsertedName(PROFILES, row);
    expect(row.id).toMatch(UUID);
    const id = row.id;
    expect(decryptName("user_profiles", "first_name", id, row.firstName ?? "", RING)).toBe("Ada");
    expect(decryptName("user_profiles", "last_name", id, row.lastName ?? "", RING)).toBe(
      "Lovelace",
    );
    // Bound to its column: the first name does not decrypt as the last name.
    expect(() => decryptName("user_profiles", "last_name", id, row.firstName ?? "", RING)).toThrow(
      NameCipherError,
    );
    expect([row.userId, row.currency]).toEqual(["user_1", "GBP"]);
    const stored = profile({ id, firstName: row.firstName, lastName: row.lastName });
    restorePlainName(row);
    expect([row.firstName, row.lastName]).toEqual(["Ada", "Lovelace"]);
    decryptLoadedName(PROFILES, stored);
    expect([stored.firstName, stored.lastName]).toEqual(["Ada", "Lovelace"]);
  });

  it("keeps null and empty names as they are", () => {
    const row = profile({ id: ID, firstName: null, lastName: "" });
    encryptInsertedName(PROFILES, row);
    expect([row.firstName, row.lastName]).toEqual([null, ""]);
  });

  it("changes nothing with the mode off", () => {
    vi.stubEnv("NAME_ENCRYPTION_MODE", "");
    const row = profile({ firstName: "Ada", lastName: "Lovelace" });
    encryptInsertedName(PROFILES, row);
    expect(row.id).toBeUndefined();
    expect([row.firstName, row.lastName]).toEqual(["Ada", "Lovelace"]);
  });

  it("refuses a values-only update of a name, which has no row id to bind it to", () => {
    expect(() => encryptUpdatedName(PROFILES, profile({ lastName: "Byron" }), undefined)).toThrow(
      "user_profiles.last_name is updated without its row id",
    );
  });
});

describe("decryptLoadedName (afterLoad)", () => {
  it("decrypts the protected column through its property name", () => {
    const row = goal({ id: ID }, encryptName("account_goals", "label", ID, "Deposit", RING));
    decryptLoadedName(GOALS, row);
    expect(row.goalLabel).toBe("Deposit");
  });

  it("falls back to the column name when the metadata has no such column", () => {
    const row = token({ id: ID, name: encryptName("mcp_tokens", "name", ID, "Laptop", RING) });
    decryptLoadedName(TOKENS, row);
    expect(row.name).toBe("Laptop");
  });

  it("leaves other entities, missing metadata, absent columns and null labels alone", () => {
    const stored = encryptName("accounts", "name", ID, "x", RING);
    const budget = Object.assign(new BudgetEntry(), { id: ID, name: stored });
    decryptLoadedName(BUDGET, budget);
    expect(budget.name).toBe(stored);

    const noMetadata = account({ id: ID, name: stored });
    decryptLoadedName(undefined, noMetadata);
    expect(noMetadata.name).toBe(stored);

    // A partial select with neither the name nor the id: nothing to decrypt, nothing to bind.
    const partial = account({ balance: 4 });
    decryptLoadedName(ACCOUNTS, partial);
    expect([partial.name, partial.balance]).toEqual([undefined, 4]);

    const nullLabel = goal({ id: ID }, null);
    decryptLoadedName(GOALS, nullLabel);
    expect(nullLabel.goalLabel).toBeNull();
  });

  it("throws on a name loaded without its id, and on ciphertext for another row", () => {
    const stored = encryptName("accounts", "name", ID, "x", RING);
    expect(() => decryptLoadedName(ACCOUNTS, account({ name: stored }))).toThrow(
      "accounts.name needs its row id to be encrypted.",
    );
    expect(() => decryptLoadedName(ACCOUNTS, account({ id: "other", name: stored }))).toThrow(
      NameCipherError,
    );
  });

  it("refuses plaintext in strict mode", () => {
    vi.stubEnv("NAME_ENCRYPTION_MODE", "strict");
    expect(() => decryptLoadedName(TOKENS, token({ id: ID, name: "Plain" }))).toThrow(
      "mcp_tokens.name holds plaintext, which strict mode refuses.",
    );
  });
});

describe("encryptInsertedName (beforeInsert) and restorePlainName", () => {
  it("gives the row an id first, encrypts under it, then puts the plaintext back", () => {
    const row = token({ name: "Laptop" });
    encryptInsertedName(TOKENS, row);
    expect(row.id).toMatch(UUID);
    expect(row.name).toMatch(/^v1:/);
    expect(decryptName("mcp_tokens", "name", row.id, row.name, RING)).toBe("Laptop");

    restorePlainName(row);
    expect(row.name).toBe("Laptop");
    // Restoring twice changes nothing: the pending plaintext is used once.
    row.name = "Changed later";
    restorePlainName(row);
    expect(row.name).toBe("Changed later");
  });

  it("replaces an empty id and keeps one the caller set", () => {
    const empty = account({ id: "", name: "Fresh" });
    encryptInsertedName(ACCOUNTS, empty);
    expect(empty.id).toMatch(UUID);
    const mine = account({ id: ID, name: "Mine" });
    encryptInsertedName(ACCOUNTS, mine);
    expect(mine.id).toBe(ID);
    expect(decryptName("accounts", "name", ID, mine.name, RING)).toBe("Mine");
  });

  it("stores an empty label as it is and skips other entities and missing rows", () => {
    const row = goal({ id: ID }, "");
    encryptInsertedName(GOALS, row);
    expect(row.goalLabel).toBe("");
    const budget = Object.assign(new BudgetEntry(), { name: "Rent" });
    encryptInsertedName(BUDGET, budget);
    expect(budget.id).toBeUndefined();
    expect(budget.name).toBe("Rent");
    encryptInsertedName(undefined, budget);
    expect(budget.id).toBeUndefined();
    encryptInsertedName(ACCOUNTS, undefined);
    restorePlainName(undefined);
    expect(restorePlainName(account({ name: "untouched" }))).toBeUndefined();
  });
});

describe("encryptUpdatedName (beforeUpdate)", () => {
  it("encrypts a save under the entity's id and restores the plaintext afterwards", () => {
    const row = account({ id: ID, name: "Renamed" });
    encryptUpdatedName(ACCOUNTS, row, undefined);
    expect(decryptName("accounts", "name", ID, row.name, RING)).toBe("Renamed");
    restorePlainName(row);
    expect(row.name).toBe("Renamed");
  });

  it("takes the id from the database entity when the saved object has none", () => {
    const row = account({ name: "From db id" });
    encryptUpdatedName(ACCOUNTS, row, account({ id: ID }));
    expect(decryptName("accounts", "name", ID, row.name, RING)).toBe("From db id");
  });

  it("throws on a values-only update carrying plaintext, changing nothing", () => {
    const row = account({ name: "No id" });
    let thrown: unknown;
    try {
      encryptUpdatedName(ACCOUNTS, row, undefined);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(NameCipherError);
    expect(thrown instanceof NameCipherError ? [thrown.code, thrown.message] : []).toEqual([
      "missing_id",
      "accounts.name is updated without its row id; use save, or raw SQL with writeName.",
    ]);
    expect(row.name).toBe("No id");
  });

  it("refuses a values-only update even when the value is ciphertext, since its row cannot be checked", () => {
    // Ciphertext made for another row would pass a format check: without the id it cannot be
    // verified, so every non-empty values-only write of a protected column is refused.
    const otherRow = encryptName("account_goals", "label", ID, "Copied from another row", RING);
    const row = goal({}, otherRow);
    expect(() => encryptUpdatedName(GOALS, row, undefined)).toThrow(
      "account_goals.label is updated without its row id; use save, or raw SQL with writeName.",
    );
    expect(row.goalLabel).toBe(otherRow);
  });

  it("refuses ciphertext made for another row on an update that carries the id", () => {
    const otherRow = encryptName("accounts", "name", ID, "Another row", RING);
    const row = account({ id: "0b5c2d7e-9a41-4c3d-8e8f-1a2b3c4d5e6f", name: otherRow });
    expect(() => encryptUpdatedName(ACCOUNTS, row, undefined)).toThrow(
      "accounts.name did not decrypt: wrong key, another row or corrupted data.",
    );
    expect(row.name).toBe(otherRow);
  });

  it("keeps ciphertext already made for this row on an update that carries the id", () => {
    const stored = encryptName("accounts", "name", ID, "Same row", RING);
    const row = account({ id: ID, name: stored });
    encryptUpdatedName(ACCOUNTS, row, undefined);
    expect(row.name).toBe(stored);
  });

  it("ignores updates that set no protected column, or an empty or null one", () => {
    const balanceOnly = account({ balance: 3 });
    encryptUpdatedName(ACCOUNTS, balanceOnly, undefined);
    expect([balanceOnly.name, balanceOnly.balance]).toEqual([undefined, 3]);
    const cleared = goal({}, null);
    encryptUpdatedName(GOALS, cleared, undefined);
    expect(cleared.goalLabel).toBeNull();
    const emptied = goal({}, "");
    encryptUpdatedName(GOALS, emptied, undefined);
    expect(emptied.goalLabel).toBe("");
    const other = Object.assign(new BudgetEntry(), { name: "No id needed" });
    encryptUpdatedName(BUDGET, other, undefined);
    expect(other.name).toBe("No id needed");
    encryptUpdatedName(ACCOUNTS, undefined, undefined);
  });
});

describe("NameEncryptionSubscriber", () => {
  it("routes each TypeORM event to its function", () => {
    const subscriber = new NameEncryptionSubscriber();
    // The events TypeORM's broadcaster passes carry more fields; the subscriber reads only these.
    const loose: LooseSubscriber = subscriber;
    const inserted = token({ name: "Via insert" });
    loose.beforeInsert({ metadata: TOKENS, entity: inserted });
    expect(decryptName("mcp_tokens", "name", inserted.id, inserted.name, RING)).toBe("Via insert");
    loose.afterInsert({ entity: inserted });
    expect(inserted.name).toBe("Via insert");

    const updated = account({ name: "Via update" });
    loose.beforeUpdate({ metadata: ACCOUNTS, entity: updated, databaseEntity: { id: ID } });
    expect(decryptName("accounts", "name", ID, updated.name, RING)).toBe("Via update");
    loose.afterUpdate({ entity: updated });
    expect(updated.name).toBe("Via update");

    const loaded = account({ id: ID, name: encryptName("accounts", "name", ID, "Via load", RING) });
    loose.afterLoad(loaded, { metadata: ACCOUNTS });
    expect(loaded.name).toBe("Via load");
    const noEvent = account({ id: ID, name: "stays" });
    subscriber.afterLoad(noEvent);
    expect(noEvent.name).toBe("stays");
  });
});
