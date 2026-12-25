import { keyringFromSecret, resolveNameKeyring } from "@flump/banking/server";
import { describe, expect, it } from "vite-plus/test";
import { decryptName, encryptName } from "../security/name-cipher";
import {
  ciphertextVersion,
  classifyName,
  countNames,
  describeNameCounts,
  frozenEncryptName,
  frozenNameMode,
  NAME_TARGETS,
  refuseUndecryptable,
  resolveFrozenNameKeyring,
} from "./name-encryption-sweep";

const SECRET = "f".repeat(44);
const ID = "7a0d2b5e-91c4-4d3f-8e6a-1b2c3d4e5f60";
const OTHER_ID = "7a0d2b5e-91c4-4d3f-8e6a-1b2c3d4e5f61";
const [ACCOUNTS, GOALS, TOKENS] = NAME_TARGETS;
const RING = resolveFrozenNameKeyring({ NODE_ENV: "test", NAME_ENCRYPTION_KEY: SECRET });

describe("frozen copy agrees with name-cipher.ts", () => {
  it("frozen ciphertext decrypts with decryptName, for each table and column", () => {
    expect(
      decryptName(
        "accounts",
        "name",
        ID,
        frozenEncryptName(ACCOUNTS, ID, "Joint £", RING),
        keyringFromSecret(SECRET),
      ),
    ).toBe("Joint £");
    expect(
      decryptName(
        "account_goals",
        "label",
        ID,
        frozenEncryptName(GOALS, ID, "Deposit", RING),
        keyringFromSecret(SECRET),
      ),
    ).toBe("Deposit");
    expect(
      decryptName(
        "mcp_tokens",
        "name",
        ID,
        frozenEncryptName(TOKENS, ID, "Laptop", RING),
        keyringFromSecret(SECRET),
      ),
    ).toBe("Laptop");
  });

  it("classifyName decrypts what encryptName wrote", () => {
    const stored = encryptName(
      "account_goals",
      "label",
      ID,
      "Holiday 🏝",
      keyringFromSecret(SECRET),
    );
    expect(classifyName(GOALS, ID, stored, RING)).toEqual({
      kind: "ciphertext",
      version: 1,
      plain: "Holiday 🏝",
    });
  });

  it("resolves the same keyring as resolveNameKeyring for the same environment", () => {
    const envs = [
      { NODE_ENV: "development" },
      { NODE_ENV: "test", NAME_ENCRYPTION_KEY: "short" },
      { NODE_ENV: "production", NAME_ENCRYPTION_KEY: SECRET },
      { NODE_ENV: "production", NAME_ENCRYPTION_KEYS: ` 3:${SECRET} , 1:${"g".repeat(40)}` },
      { NODE_ENV: "test", NAME_ENCRYPTION_KEYS: "2:x" },
    ];
    for (const env of envs) {
      const frozen = resolveFrozenNameKeyring(env);
      const live = resolveNameKeyring(env);
      expect(frozen.activeVersion).toBe(live.activeVersion);
      expect([...frozen.keys]).toEqual([...live.keys]);
    }
  });

  it("refuses the same environments as resolveNameKeyring, with the same message", () => {
    const bad = [
      {},
      { NODE_ENV: "production" },
      { NODE_ENV: "test", RAILWAY_ENVIRONMENT: "staging" },
      { NODE_ENV: "production", NAME_ENCRYPTION_KEY: "x".repeat(31) },
      { NODE_ENV: "production", NAME_ENCRYPTION_KEYS: `1:${"x".repeat(31)}` },
      { NODE_ENV: "test", NAME_ENCRYPTION_KEYS: "nocolon" },
      { NODE_ENV: "test", NAME_ENCRYPTION_KEYS: ":secret" },
      { NODE_ENV: "test", NAME_ENCRYPTION_KEYS: "0:secret" },
      { NODE_ENV: "test", NAME_ENCRYPTION_KEYS: "99999999999999999999:secret" },
      { NODE_ENV: "test", NAME_ENCRYPTION_KEYS: "1:" },
      { NODE_ENV: "test", NAME_ENCRYPTION_KEYS: "1:a,1:b" },
    ];
    for (const env of bad) {
      let liveMessage = "";
      try {
        resolveNameKeyring(env);
      } catch (error) {
        liveMessage = error instanceof Error ? error.message : "";
      }
      expect(liveMessage).not.toBe("");
      expect(() => resolveFrozenNameKeyring(env)).toThrow(liveMessage);
    }
  });
});

describe("classifyName", () => {
  it("sorts empty, plaintext, ciphertext and undecryptable values", () => {
    expect(classifyName(GOALS, ID, null, RING)).toEqual({ kind: "empty" });
    expect(classifyName(GOALS, ID, "", RING)).toEqual({ kind: "empty" });
    expect(classifyName(ACCOUNTS, ID, "Current", RING)).toEqual({ kind: "plaintext" });
    const stored = frozenEncryptName(ACCOUNTS, ID, "Current", RING);
    expect(classifyName(ACCOUNTS, OTHER_ID, stored, RING)).toEqual({
      kind: "undecryptable",
      version: 1,
      reason: "decrypt_failed",
    });
    expect(classifyName(TOKENS, ID, stored, RING)).toEqual({
      kind: "undecryptable",
      version: 1,
      reason: "decrypt_failed",
    });
    expect(classifyName(ACCOUNTS, ID, stored.replace(/^v1:/, "v5:"), RING)).toEqual({
      kind: "undecryptable",
      version: 5,
      reason: "unknown_key_version",
    });
  });

  it("frozenEncryptName keeps empty strings and needs an id", () => {
    expect(frozenEncryptName(GOALS, ID, "", RING)).toBe("");
    expect(() => frozenEncryptName(GOALS, "", "x", RING)).toThrow(
      "account_goals.label needs its row id to be encrypted.",
    );
    expect(() =>
      frozenEncryptName(GOALS, ID, "x", { activeVersion: 2, keys: new Map([[1, SECRET]]) }),
    ).toThrow("No name key is configured for version 2.");
  });

  it("ciphertextVersion reads the version or null", () => {
    expect(ciphertextVersion(`v23:${"a".repeat(24)}:${"b".repeat(32)}:cd`)).toBe(23);
    expect(ciphertextVersion("v1:short")).toBeNull();
  });

  it("frozenNameMode reads the mode like name-cipher", () => {
    expect(frozenNameMode({})).toBe("off");
    expect(frozenNameMode({ NAME_ENCRYPTION_MODE: " Write" })).toBe("write");
    expect(frozenNameMode({ NAME_ENCRYPTION_MODE: "strict" })).toBe("strict");
    expect(() => frozenNameMode({ NAME_ENCRYPTION_MODE: "read" })).toThrow(
      "NAME_ENCRYPTION_MODE must be write or strict.",
    );
  });
});

describe("refuseUndecryptable", () => {
  it("passes when nothing is found and names columns and counts only otherwise", () => {
    expect(() => refuseUndecryptable("EncryptNames", [])).not.toThrow();
    expect(() =>
      refuseUndecryptable("EncryptNames", [
        { target: ACCOUNTS, count: 2 },
        { target: TOKENS, count: 1 },
      ]),
    ).toThrow(
      "EncryptNames refused: 2 in accounts.name, 1 in mcp_tokens.name in the ciphertext format but not decrypting with the configured NAME_ENCRYPTION_KEYS versions. Check the key; nothing was changed.",
    );
  });
});

/** A fake runner that serves fixed rows per table, in keyset pages of the requested size. */
function fakeRunner(data: Record<string, Array<{ id: string; value: string | null }>>) {
  return {
    query: async (sql: string, params?: Array<unknown>) => {
      const table = /FROM "([a-z_]+)"/.exec(sql)?.[1] ?? "";
      const limit = Number(/LIMIT (\d+)/.exec(sql)?.[1]);
      const first = params?.[0];
      const after = typeof first === "string" ? first : null;
      return (data[table] ?? []).filter((r) => after === null || r.id > after).slice(0, limit);
    },
  };
}
const ids = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("countNames and describeNameCounts", () => {
  it("counts every row across pages, never decrypting without a keyring", async () => {
    const good = frozenEncryptName(ACCOUNTS, ids(3), "ab", RING);
    const runner = fakeRunner({
      accounts: [
        { id: ids(1), value: "Plain" },
        { id: ids(2), value: "" },
        { id: ids(3), value: good },
        // Ciphertext for another row: counted under v1 without verify, undecryptable with it.
        { id: ids(4), value: good },
        { id: ids(5), value: "ëëë" },
      ],
      account_goals: [{ id: ids(6), value: null }],
    });
    const plain = await countNames(runner, null, 2);
    expect(plain[0]).toEqual({
      column: "accounts.name",
      rows: 5,
      empty: 1,
      plaintext: 2,
      ciphertextByVersion: { v1: 2 },
      longest: good.length,
    });
    expect(plain[1]).toEqual({
      column: "account_goals.label",
      rows: 1,
      empty: 1,
      plaintext: 0,
      ciphertextByVersion: {},
      longest: 0,
    });
    const verified = await countNames(runner, RING, 2);
    expect(verified[0]?.undecryptable).toBe(1);
    expect(verified[2]?.undecryptable).toBe(0);
    expect(describeNameCounts(verified).split("\n")).toEqual([
      `accounts.name: rows=5 empty=1 plaintext=2 ciphertext=[v1=2] longest=${good.length} undecryptable=1`,
      "account_goals.label: rows=1 empty=1 plaintext=0 ciphertext=[] longest=0 undecryptable=0",
      "mcp_tokens.name: rows=0 empty=0 plaintext=0 ciphertext=[] longest=0 undecryptable=0",
      ...[
        "split_groups.name",
        "split_people.name",
        "split_costs.what",
        "split_activity.what",
        "split_links.token",
        "plans.name",
        "plans.changes",
        "user_profiles.first_name",
        "user_profiles.last_name",
        "view_accesses.email",
        "businesses.owner_name",
        "business_members.name",
      ].map(
        (column) => `${column}: rows=0 empty=0 plaintext=0 ciphertext=[] longest=0 undecryptable=0`,
      ),
    ]);
  });

  it("measures length in characters, not bytes, and sorts versions", async () => {
    const two = {
      activeVersion: 2,
      keys: new Map([
        [2, SECRET],
        [1, SECRET],
      ]),
    };
    const runner = fakeRunner({
      mcp_tokens: [
        { id: ids(1), value: frozenEncryptName(TOKENS, ids(1), "x", two) },
        { id: ids(2), value: frozenEncryptName(TOKENS, ids(2), "y", RING) },
        { id: ids(3), value: "😀😀" },
      ],
    });
    const all = await countNames(runner, null);
    expect(all[2]?.ciphertextByVersion).toEqual({ v1: 1, v2: 1 });
    expect(describeNameCounts(all.slice(2))).toContain("ciphertext=[v1=1 v2=1]");
    const emojiOnly = await countNames(
      fakeRunner({ mcp_tokens: [{ id: ids(3), value: "😀😀" }] }),
      null,
    );
    // Two emoji are 2 characters (4 UTF-16 units, 8 UTF-8 bytes).
    expect(emojiOnly[2]?.longest).toBe(2);
  });
});
