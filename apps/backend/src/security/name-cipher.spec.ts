import { NAME_CIPHERTEXT_PATTERN as CONTRACT_PATTERN } from "@flump/api-contract";
import { keyringFromSecret } from "@flump/banking/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { CIPHERTEXT_SQL_PATTERN } from "../integrity/name-encryption-sweep";
import {
  decryptName,
  encryptName,
  nameAad,
  NAME_CIPHERTEXT_PATTERN,
  NameCipherError,
  nameCiphertextVersion,
  nameEncryptionMode,
  readName,
  writeName,
} from "./name-cipher";
import type { NameCipherErrorCode } from "./name-cipher";

const SECRET_A = "a".repeat(40);
const SECRET_B = "b".repeat(40);
const RING_A = keyringFromSecret(SECRET_A);
const RING_B = keyringFromSecret(SECRET_B);
const ID_A = "0b0c3c1e-7a8d-4c55-9a51-2f6a0e9a1a01";
const ID_B = "0b0c3c1e-7a8d-4c55-9a51-2f6a0e9a1a02";

/** Runs fn and returns the NameCipherError it throws, failing the test otherwise. */
function cipherError(fn: () => void): NameCipherError {
  try {
    fn();
  } catch (error) {
    if (error instanceof NameCipherError) {
      return error;
    }
    throw error;
  }
  throw new Error("expected a NameCipherError");
}

function expectCode(fn: () => void, code: NameCipherErrorCode): NameCipherError {
  const error = cipherError(fn);
  expect(error.code).toBe(code);
  expect(error.name).toBe("NameCipherError");
  return error;
}

/**
 * The cipher functions as an untyped caller (raw JS, a bad cast) sees them, so a test can pass a
 * table or column the types forbid. Method signatures compare their parameters both ways.
 */
interface LooseNameCalls {
  encrypt(table: string, column: string, ...rest: Array<unknown>): void;
  read(table: string, column: string, ...rest: Array<unknown>): void;
  write(table: string, column: string, ...rest: Array<unknown>): void;
}
const loose: LooseNameCalls = { encrypt: encryptName, read: readName, write: writeName };

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("hand-checked vector (independent tool)", () => {
  // Made with openssl and Python's `cryptography`, not with this code:
  //   secret = "name-vector-secret-for-the-hand-check-0001"
  //   key    = SHA-256(secret)  (printf %s "$secret" | openssl dgst -sha256)
  //          = b22777774a78c5b315a75b89307ea3441ffa38abf488b71130d6a78155de1512
  //   iv     = 000102030405060708090a0b (12 bytes)
  //   aad    = "name:accounts:11111111-2222-4333-8444-555555555555:name"
  //   pt     = "Joint current £" (UTF-8: 4a6f696e742063757272656e7420c2a3, 16 bytes: "£" is c2a3)
  //   AESGCM(key).encrypt(iv, pt, aad) gives 16 ciphertext bytes then the 16-byte tag:
  //   ct     = a9cca083cc732c097978a6dc9dd1daa1
  //   tag    = 72c4a1fb2aa7ea86807c94b4f3f64aad
  // Stored as v1:<iv>:<tag>:<ct>.
  // Built at runtime so no literal secret is committed (AGENTS.md section 15).
  const VECTOR_SEED = ["name-vector-secret", "for-the-hand-check-0001"].join("-");
  const ID = "11111111-2222-4333-8444-555555555555";
  const STORED =
    "v1:000102030405060708090a0b:72c4a1fb2aa7ea86807c94b4f3f64aad:a9cca083cc732c097978a6dc9dd1daa1";

  it("binds the AAD as name:<table>:<id>:<column>", () => {
    expect(nameAad("accounts", "name", ID)).toBe(
      "name:accounts:11111111-2222-4333-8444-555555555555:name",
    );
    expect(nameAad("account_goals", "label", ID)).toBe(`name:account_goals:${ID}:label`);
    expect(nameAad("mcp_tokens", "name", ID)).toBe(`name:mcp_tokens:${ID}:name`);
  });

  it("decrypts the literal to the plaintext", () => {
    expect(decryptName("accounts", "name", ID, STORED, keyringFromSecret(VECTOR_SEED))).toBe(
      "Joint current £",
    );
  });

  it("does not decrypt the literal under the column name in another place", () => {
    expectCode(
      () => decryptName("mcp_tokens", "name", ID, STORED, keyringFromSecret(VECTOR_SEED)),
      "decrypt_failed",
    );
  });
});

describe("encryptName and decryptName", () => {
  it("round trips multi-byte text with a fresh IV each time, never holding the plaintext", () => {
    const plain = "Compte épargne 🏠";
    const first = encryptName("accounts", "name", ID_A, plain, RING_A);
    const second = encryptName("accounts", "name", ID_A, plain, RING_A);
    expect(first).toMatch(/^v1:[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]+$/);
    expect(first).not.toBe(second);
    expect(first).not.toContain("Compte");
    expect(decryptName("accounts", "name", ID_A, first, RING_A)).toBe(plain);
    expect(decryptName("accounts", "name", ID_A, second, RING_A)).toBe(plain);
  });

  it("encrypts under the active version and decrypts an older configured version", () => {
    const ring = {
      activeVersion: 2,
      keys: new Map([
        [2, SECRET_B],
        [1, SECRET_A],
      ]),
    };
    const fresh = encryptName("accounts", "name", ID_A, "Savings", ring);
    expect(fresh.startsWith("v2:")).toBe(true);
    const old = encryptName("accounts", "name", ID_A, "Old", RING_A);
    expect(decryptName("accounts", "name", ID_A, old, ring)).toBe("Old");
  });

  it("keeps the empty string empty, since an encrypted empty string would not parse", () => {
    expect(encryptName("account_goals", "label", ID_A, "", RING_A)).toBe("");
  });

  it("uses NAME_ENCRYPTION_KEY from the environment when no keyring is passed", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RAILWAY_ENVIRONMENT", "");
    vi.stubEnv("NAME_ENCRYPTION_KEYS", "");
    vi.stubEnv("NAME_ENCRYPTION_KEY", SECRET_B);
    const stored = encryptName("accounts", "name", ID_A, "Env key", undefined);
    expect(decryptName("accounts", "name", ID_A, stored, RING_B)).toBe("Env key");
    expect(decryptName("accounts", "name", ID_A, stored, undefined)).toBe("Env key");
    expectCode(() => decryptName("accounts", "name", ID_A, stored, RING_A), "decrypt_failed");
  });

  it("refuses an unknown table or column pair and a missing row id", () => {
    expect(
      expectCode(() => loose.encrypt("accounts", "label", ID_A, "x", RING_A), "unknown_column")
        .message,
    ).toBe("accounts.label is not an encrypted name.");
    expectCode(() => loose.encrypt("users", "name", ID_A, "x", RING_A), "unknown_column");
    expectCode(() => loose.encrypt("toString", "name", ID_A, "x", RING_A), "unknown_column");
    expect(
      expectCode(() => encryptName("accounts", "name", "", "x", RING_A), "missing_id").message,
    ).toBe("accounts.name needs its row id to be encrypted.");
  });
});

describe("AAD swaps and tampering are refused with a specific error", () => {
  const stored = encryptName("accounts", "name", ID_A, "Joint current", RING_A);

  it("refuses row A's ciphertext under row B's id", () => {
    const error = expectCode(
      () => decryptName("accounts", "name", ID_B, stored, RING_A),
      "decrypt_failed",
    );
    expect(error.message).toBe(
      "accounts.name did not decrypt: wrong key, another row or corrupted data.",
    );
  });

  it("refuses accounts.name against account_goals.label for the same id", () => {
    expectCode(() => decryptName("account_goals", "label", ID_A, stored, RING_A), "decrypt_failed");
  });

  it("refuses another table with the same column name", () => {
    expectCode(() => decryptName("mcp_tokens", "name", ID_A, stored, RING_A), "decrypt_failed");
  });

  it("refuses a flipped tag bit", () => {
    const [version, iv, tag = "", ct] = stored.split(":");
    const first = Number.parseInt(tag.slice(0, 2), 16) ^ 0x01;
    const flipped = `${version}:${iv}:${first.toString(16).padStart(2, "0")}${tag.slice(2)}:${ct}`;
    expectCode(() => decryptName("accounts", "name", ID_A, flipped, RING_A), "decrypt_failed");
  });

  it("refuses an unknown key version, naming only the version", () => {
    const v7 = stored.replace(/^v1:/, "v7:");
    const error = expectCode(
      () => decryptName("accounts", "name", ID_A, v7, RING_A),
      "unknown_key_version",
    );
    expect(error.message).toBe("accounts.name uses name key version 7, which is not configured.");
  });

  it("refuses a wrong key and plaintext, never echoing the value", () => {
    expectCode(() => decryptName("accounts", "name", ID_A, stored, RING_B), "decrypt_failed");
    const error = expectCode(
      () => decryptName("accounts", "name", ID_A, "Joint current", RING_A),
      "not_ciphertext",
    );
    expect(error.message).toBe("accounts.name is not in the encrypted format.");
  });
});

describe("nameEncryptionMode", () => {
  it("is off when unset or blank, and reads write and strict in any case", () => {
    expect(nameEncryptionMode({})).toBe("off");
    expect(nameEncryptionMode({ NAME_ENCRYPTION_MODE: "  " })).toBe("off");
    expect(nameEncryptionMode({ NAME_ENCRYPTION_MODE: "write" })).toBe("write");
    expect(nameEncryptionMode({ NAME_ENCRYPTION_MODE: " STRICT " })).toBe("strict");
  });

  it("refuses any other value, including the retired read mode", () => {
    for (const value of ["read", "off", "true"]) {
      expect(
        expectCode(() => nameEncryptionMode({ NAME_ENCRYPTION_MODE: value }), "invalid_mode")
          .message,
      ).toBe("NAME_ENCRYPTION_MODE must be write or strict.");
    }
  });
});

describe("readName (dual read, fail closed)", () => {
  const stored = encryptName("accounts", "name", ID_A, "Mortgage", RING_A);
  // Matches the format but was never encrypted: a typed lookalike or a value under a lost key.
  const lookalike = `v1:${"0".repeat(24)}:${"1".repeat(32)}:abcd`;

  it("changes nothing when the mode is off, even for ciphertext", () => {
    expect(readName("accounts", "name", ID_A, stored, { mode: "off", keyring: RING_A })).toBe(
      stored,
    );
    expect(readName("accounts", "name", undefined, "Plain", { mode: "off" })).toBe("Plain");
  });

  it("decrypts ciphertext in write and strict", () => {
    expect(readName("accounts", "name", ID_A, stored, { mode: "write", keyring: RING_A })).toBe(
      "Mortgage",
    );
    expect(readName("accounts", "name", ID_A, stored, { mode: "strict", keyring: RING_A })).toBe(
      "Mortgage",
    );
  });

  it("passes plaintext in write and throws in strict", () => {
    expect(
      readName("accounts", "name", ID_A, "Plain name", { mode: "write", keyring: RING_A }),
    ).toBe("Plain name");
    const error = expectCode(
      () => readName("accounts", "name", ID_A, "Plain name", { mode: "strict", keyring: RING_A }),
      "plaintext_in_strict",
    );
    expect(error.message).not.toContain("Plain name");
  });

  it("treats a value in the format that does not decrypt as an error in every on mode", () => {
    expectCode(
      () => readName("accounts", "name", ID_A, lookalike, { mode: "write", keyring: RING_A }),
      "decrypt_failed",
    );
    expectCode(
      () => readName("accounts", "name", ID_B, stored, { mode: "write", keyring: RING_A }),
      "decrypt_failed",
    );
    expectCode(
      () =>
        readName("accounts", "name", ID_A, stored.replace(/^v1:/, "v2:"), {
          mode: "strict",
          keyring: RING_A,
        }),
      "unknown_key_version",
    );
  });

  it("treats a value that does not match the format at all as plaintext before strict", () => {
    const near = `v1:${"0".repeat(23)}:${"1".repeat(32)}:abcd`;
    expect(readName("accounts", "name", ID_A, near, { mode: "write", keyring: RING_A })).toBe(near);
  });

  it("passes empty and null through in every mode, without a row id", () => {
    for (const mode of ["write", "strict"] as const) {
      expect(
        readName("account_goals", "label", undefined, null, { mode, keyring: RING_A }),
      ).toBeNull();
      expect(readName("account_goals", "label", undefined, "", { mode, keyring: RING_A })).toBe("");
    }
  });

  it("needs the row id for a non-empty value and checks the column", () => {
    expectCode(
      () => readName("accounts", "name", undefined, stored, { mode: "write", keyring: RING_A }),
      "missing_id",
    );
    expectCode(
      () => loose.read("accounts", "label", ID_A, stored, { mode: "off" }),
      "unknown_column",
    );
  });

  it("reads the mode from the environment by default", () => {
    vi.stubEnv("NAME_ENCRYPTION_MODE", "strict");
    expectCode(
      () => readName("accounts", "name", ID_A, "Plain", { keyring: RING_A }),
      "plaintext_in_strict",
    );
    vi.stubEnv("NAME_ENCRYPTION_MODE", "");
    expect(readName("accounts", "name", ID_A, "Plain", { keyring: RING_A })).toBe("Plain");
  });
});

describe("writeName", () => {
  it("changes nothing when the mode is off", () => {
    expect(writeName("accounts", "name", undefined, "Plain", { mode: "off" })).toBe("Plain");
  });

  it("encrypts plaintext for its row in write and strict", () => {
    for (const mode of ["write", "strict"] as const) {
      const stored = writeName("mcp_tokens", "name", ID_A, "Claude desktop", {
        mode,
        keyring: RING_A,
      });
      expect(stored).toMatch(/^v1:/);
      expect(decryptName("mcp_tokens", "name", ID_A, stored ?? "", RING_A)).toBe("Claude desktop");
    }
  });

  it("keeps a value already encrypted for this row as it is", () => {
    const stored = encryptName("account_goals", "label", ID_A, "House deposit", RING_A);
    expect(
      writeName("account_goals", "label", ID_A, stored, { mode: "write", keyring: RING_A }),
    ).toBe(stored);
  });

  it("throws on ciphertext made for another row and never encrypts it again", () => {
    const other = encryptName("account_goals", "label", ID_B, "Other", RING_A);
    for (const mode of ["write", "strict"] as const) {
      expectCode(
        () => writeName("account_goals", "label", ID_A, other, { mode, keyring: RING_A }),
        "decrypt_failed",
      );
    }
  });

  it("throws on its own ciphertext under a wrong key or an unconfigured version", () => {
    const stored = encryptName("accounts", "name", ID_A, "Joint account", RING_A);
    expectCode(
      () => writeName("accounts", "name", ID_A, stored, { mode: "write", keyring: RING_B }),
      "decrypt_failed",
    );
    const onlyV2 = keyringFromSecret(SECRET_A, 2);
    expectCode(
      () => writeName("accounts", "name", ID_A, stored, { mode: "write", keyring: onlyV2 }),
      "unknown_key_version",
    );
  });

  it("throws on a value in the format that was never encrypted", () => {
    const lookalike = `v1:${"0".repeat(24)}:${"1".repeat(32)}:abcd`;
    expectCode(
      () => writeName("mcp_tokens", "name", ID_A, lookalike, { mode: "write", keyring: RING_A }),
      "decrypt_failed",
    );
  });

  it("encrypts upper-case hex as plaintext, since the format is lower-case only", () => {
    const upper = encryptName("accounts", "name", ID_A, "Shouty", RING_A).toUpperCase().slice(1);
    const typed = `v${upper}`;
    const stored = writeName("accounts", "name", ID_A, typed, { mode: "write", keyring: RING_A });
    expect(stored).not.toBe(typed);
    expect(decryptName("accounts", "name", ID_A, stored ?? "", RING_A)).toBe(typed);
    expect(readName("accounts", "name", ID_A, typed, { mode: "write", keyring: RING_A })).toBe(
      typed,
    );
  });

  it("passes empty and null through and needs the row id otherwise", () => {
    expect(
      writeName("account_goals", "label", undefined, null, { mode: "write", keyring: RING_A }),
    ).toBeNull();
    expect(
      writeName("account_goals", "label", undefined, "", { mode: "write", keyring: RING_A }),
    ).toBe("");
    expectCode(
      () => writeName("accounts", "name", undefined, "x", { mode: "write", keyring: RING_A }),
      "missing_id",
    );
    expectCode(
      () => loose.write("accounts", "label", ID_A, "x", { mode: "off" }),
      "unknown_column",
    );
  });

  it("reads the mode and key from the environment by default", () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("RAILWAY_ENVIRONMENT", "");
    vi.stubEnv("NAME_ENCRYPTION_KEYS", `4:${SECRET_B}`);
    vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
    const stored = writeName("accounts", "name", ID_A, "From env");
    expect(stored?.startsWith("v4:")).toBe(true);
    expect(readName("accounts", "name", ID_A, stored)).toBe("From env");
  });
});

describe("NAME_CIPHERTEXT_PATTERN and nameCiphertextVersion", () => {
  it("match what encryptName writes, case-sensitively", () => {
    const stored = encryptName("accounts", "name", ID_A, "Current account", RING_A);
    expect(NAME_CIPHERTEXT_PATTERN.test(stored)).toBe(true);
    expect(nameCiphertextVersion(stored)).toBe(1);
    expect(NAME_CIPHERTEXT_PATTERN.flags).toBe("");
    const iv = "0".repeat(24);
    const tag = "1".repeat(32);
    expect(nameCiphertextVersion(`v12:${iv}:${tag}:ab`)).toBe(12);
    expect(nameCiphertextVersion(`v1:${iv}:${tag}:AB`)).toBeNull();
    expect(nameCiphertextVersion(`v1:${"A".repeat(24)}:${tag}:ab`)).toBeNull();
    expect(nameCiphertextVersion(`V1:${iv}:${tag}:ab`)).toBeNull();
    expect(nameCiphertextVersion(`v0:${iv}:${tag}:ab`)).toBeNull();
    expect(nameCiphertextVersion(`v1:${iv}:${tag}:`)).toBeNull();
    expect(nameCiphertextVersion(`v1:${iv}0:${tag}:ab`)).toBeNull();
    expect(nameCiphertextVersion(` v1:${iv}:${tag}:ab`)).toBeNull();
    expect(nameCiphertextVersion(`v1:${iv}:${tag}:ab `)).toBeNull();
  });

  it("is the same pattern as the API contract's lookalike refusal and the SQL sweep", () => {
    // The contract has no capture groups and the SQL copy has none either.
    const bare = NAME_CIPHERTEXT_PATTERN.source.replaceAll("(", "").replaceAll(")", "");
    expect(bare).toBe(CONTRACT_PATTERN.source);
    expect(bare).toBe(CIPHERTEXT_SQL_PATTERN);
    expect(CONTRACT_PATTERN.flags).toBe("");
  });
});
