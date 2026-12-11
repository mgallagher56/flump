import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { describe, expect, it } from "vite-plus/test";
import {
  bankingTokenNeedsReencrypt,
  decryptBankingToken,
  decryptReceiptBytes,
  decryptReceiptData,
  encryptBankingToken,
  encryptReceiptBytes,
  encryptReceiptData,
  encryptedTokenVersion,
  isEncryptedToken,
  keyringFromSecret,
  RECEIPT_BYTES_OVERHEAD,
  receiptAad,
  resolveBankingKey,
  resolveBankingKeyring,
  resolveNameKeyring,
  resolveReceiptKey,
  resolveReceiptKeyring,
  safeDecryptBankingToken,
} from "./crypto.js";
import type { BankingKeyring } from "./crypto.js";

const KEY_A = "a".repeat(32);
const KEY_B = "b".repeat(32);
const RING_A = keyringFromSecret(KEY_A);
const RING_B = keyringFromSecret(KEY_B);

/** Builds a legacy (unprefixed `iv:tag:ct`) token directly with node:crypto. */
function legacyEncrypt(plaintext: string, secret: string): string {
  const key = createHash("sha256").update(secret).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
  const ct = cipher.update(plaintext, "utf8", "hex") + cipher.final("hex");
  return `${iv.toString("hex")}:${cipher.getAuthTag().toString("hex")}:${ct}`;
}

function messageOf(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    if (!(error instanceof Error)) {
      throw new Error("expected an Error to be thrown", { cause: error });
    }
    return error.message;
  }
  throw new Error("expected function to throw");
}

describe("banking server: crypto (AES-256-GCM)", () => {
  it("round trips in the versioned format", () => {
    const rawToken = "access-sandbox-9b8132-monzo-open-banking-token-secret-12345";
    const encrypted = encryptBankingToken(rawToken, { keyring: RING_A });

    const parts = encrypted.split(":");
    expect(parts).toHaveLength(4);
    expect(parts[0]).toBe("v1");
    expect(parts[1]?.length).toBe(24); // 12 bytes
    expect(parts[2]?.length).toBe(32); // 16 bytes
    expect(isEncryptedToken(encrypted)).toBe(true);

    expect(decryptBankingToken(encrypted, { keyring: RING_A })).toBe(rawToken);
  });

  it("round trips with the default keyring from process.env", () => {
    const enc = encryptBankingToken("tok-default");
    expect(safeDecryptBankingToken(enc)).toBe("tok-default");
  });

  it("fails decryption with tampered ciphertext", () => {
    const encrypted = encryptBankingToken("super-secret-token", { keyring: RING_A });
    const tampered = `${encrypted.slice(0, -2)}${encrypted.endsWith("ff") ? "00" : "ff"}`;
    expect(() => decryptBankingToken(tampered, { keyring: RING_A })).toThrow();
  });

  it("throws for malformed token format", () => {
    expect(() => decryptBankingToken("not-a-valid-token", { keyring: RING_A })).toThrow(
      /Invalid encrypted banking token format/,
    );
  });

  it("binds associated data: matching AAD decrypts, mismatched or missing AAD fails", () => {
    const enc = encryptBankingToken("tok-aad", { keyring: RING_A, aad: "conn-1:accessToken" });
    expect(safeDecryptBankingToken(enc, { keyring: RING_A, aad: "conn-1:accessToken" })).toBe(
      "tok-aad",
    );
    expect(() =>
      safeDecryptBankingToken(enc, { keyring: RING_A, aad: "conn-2:accessToken" }),
    ).toThrow(/wrong key or corrupted data/);
    expect(() => safeDecryptBankingToken(enc, { keyring: RING_A })).toThrow();
  });

  it("refuses legacy unprefixed tokens that lack a version prefix (S4)", () => {
    const legacy = legacyEncrypt("legacy-tok", KEY_A);
    expect(isEncryptedToken(legacy)).toBe(false);
    expect(() => decryptBankingToken(legacy, { keyring: RING_A })).toThrow(
      /Invalid encrypted banking token format/,
    );
    expect(() =>
      safeDecryptBankingToken(legacy, { keyring: RING_A, aad: "conn-1:accessToken" }),
    ).toThrow(/not in the encrypted format/);
    expect(bankingTokenNeedsReencrypt(legacy, RING_A)).toBe(false);
  });

  it("rotates: old v1 tokens decrypt under a ring whose active key is v2", () => {
    const enc1 = encryptBankingToken("tok-rotate", { keyring: RING_A, aad: "x" });
    const rotated: BankingKeyring = {
      activeVersion: 2,
      keys: new Map([
        [2, KEY_B],
        [1, KEY_A],
      ]),
    };

    expect(bankingTokenNeedsReencrypt(enc1, RING_A)).toBe(false);
    expect(bankingTokenNeedsReencrypt(enc1, rotated)).toBe(true);
    const plain = safeDecryptBankingToken(enc1, { keyring: rotated, aad: "x" });
    expect(plain).toBe("tok-rotate");

    const enc2 = encryptBankingToken(plain, { keyring: rotated, aad: "x" });
    expect(enc2.startsWith("v2:")).toBe(true);
    expect(bankingTokenNeedsReencrypt(enc2, rotated)).toBe(false);
    expect(safeDecryptBankingToken(enc2, { keyring: rotated, aad: "x" })).toBe("tok-rotate");
  });

  it("fails on a key version that is not in the keyring", () => {
    const enc = encryptBankingToken("tok", { keyring: keyringFromSecret(KEY_B, 3) });
    expect(() => decryptBankingToken(enc, { keyring: RING_A })).toThrow(/version 3/);
    expect(() => safeDecryptBankingToken(enc, { keyring: RING_A })).toThrow(/version 3/);
  });

  it("does not flag non-encrypted input for re-encryption", () => {
    expect(bankingTokenNeedsReencrypt("plaintext", RING_A)).toBe(false);
  });
});

describe("resolveBankingKey", () => {
  it("throws naming the variable in production", () => {
    expect(() => resolveBankingKey({ NODE_ENV: "production" })).toThrow(
      /BANKING_TOKEN_ENCRYPTION_KEY/,
    );
  });

  it("throws when NODE_ENV is unset", () => {
    expect(() => resolveBankingKey({})).toThrow(/BANKING_TOKEN_ENCRYPTION_KEY/);
  });

  it("throws for a 31-character key without leaking it", () => {
    const short = "s3cretShortKeyValue_0123456789x".slice(0, 31);
    expect(short.length).toBe(31);
    const message = messageOf(() =>
      resolveBankingKey({ NODE_ENV: "production", BANKING_TOKEN_ENCRYPTION_KEY: short }),
    );
    expect(message).toMatch(/BANKING_TOKEN_ENCRYPTION_KEY/);
    expect(message).not.toContain(short);
  });

  it("returns a 32-character key in production", () => {
    expect(resolveBankingKey({ NODE_ENV: "production", BANKING_TOKEN_ENCRYPTION_KEY: KEY_A })).toBe(
      KEY_A,
    );
  });

  it.each(["development", "test"])("returns the default when unset in %s", (NODE_ENV) => {
    const key = resolveBankingKey({ NODE_ENV });
    expect(key.length).toBeGreaterThanOrEqual(32);
  });

  it.each(["development", "test"])(
    "never uses the default on Railway, even with NODE_ENV=%s (S3)",
    (NODE_ENV) => {
      const onRailway = { NODE_ENV, RAILWAY_ENVIRONMENT: "staging" };
      expect(() => resolveBankingKey(onRailway)).toThrow(
        "BANKING_TOKEN_ENCRYPTION_KEY must be set",
      );
      expect(() =>
        resolveBankingKey({ ...onRailway, BANKING_TOKEN_ENCRYPTION_KEY: "short" }),
      ).toThrow("BANKING_TOKEN_ENCRYPTION_KEY must be set");
      expect(resolveBankingKey({ ...onRailway, BANKING_TOKEN_ENCRYPTION_KEY: KEY_A })).toBe(KEY_A);
      expect(() => resolveBankingKeyring(onRailway)).toThrow("BANKING_TOKEN_ENCRYPTION_KEY");
    },
  );

  it.each(["development", "test"])("returns the variable when set in %s", (NODE_ENV) => {
    expect(resolveBankingKey({ NODE_ENV, BANKING_TOKEN_ENCRYPTION_KEY: "short" })).toBe("short");
  });
});

describe("resolveBankingKeyring", () => {
  it("falls back to the single key as version 1 when KEYS is unset or empty", () => {
    for (const keys of [undefined, "", "   "]) {
      const ring = resolveBankingKeyring({
        NODE_ENV: "production",
        BANKING_TOKEN_ENCRYPTION_KEY: KEY_A,
        BANKING_TOKEN_ENCRYPTION_KEYS: keys,
      });
      expect(ring.activeVersion).toBe(1);
      expect(ring.keys.get(1)).toBe(KEY_A);
      expect(ring.keys.size).toBe(1);
    }
  });

  it("parses versioned entries with the first as active", () => {
    const ring = resolveBankingKeyring({
      NODE_ENV: "production",
      BANKING_TOKEN_ENCRYPTION_KEYS: `2:${KEY_B}, 1:${KEY_A}`,
    });
    expect(ring.activeVersion).toBe(2);
    expect(ring.keys.get(2)).toBe(KEY_B);
    expect(ring.keys.get(1)).toBe(KEY_A);
  });

  it.each([
    ["missing separator", KEY_A],
    ["non-numeric version", `x:${KEY_A}`],
    ["zero version", `0:${KEY_A}`],
    ["negative version", `-1:${KEY_A}`],
    ["empty secret", "1:"],
    ["duplicate version", `1:${KEY_A},1:${KEY_B}`],
    ["empty entry", `1:${KEY_A},`],
  ])("rejects a malformed entry (%s) naming the variable without leaking keys", (_, value) => {
    const message = messageOf(() =>
      resolveBankingKeyring({ NODE_ENV: "test", BANKING_TOKEN_ENCRYPTION_KEYS: value }),
    );
    expect(message).toMatch(/BANKING_TOKEN_ENCRYPTION_KEYS/);
    expect(message).not.toContain(KEY_A);
    expect(message).not.toContain(KEY_B);
  });

  it("rejects a short secret in strict mode without leaking it", () => {
    const short = "short-secret-value";
    const message = messageOf(() =>
      resolveBankingKeyring({
        NODE_ENV: "production",
        BANKING_TOKEN_ENCRYPTION_KEYS: `2:${short},1:${KEY_A}`,
      }),
    );
    expect(message).toMatch(/BANKING_TOKEN_ENCRYPTION_KEYS/);
    expect(message).not.toContain(short);
    expect(message).not.toContain(KEY_A);
  });

  it("accepts a short secret outside strict mode", () => {
    const ring = resolveBankingKeyring({
      NODE_ENV: "development",
      BANKING_TOKEN_ENCRYPTION_KEYS: "1:dev",
    });
    expect(ring.keys.get(1)).toBe("dev");
  });
});

describe("strict decrypt", () => {
  it("throws under a different key without returning the ciphertext", () => {
    const enc = encryptBankingToken("tok-123", { keyring: RING_A });
    expect(() => decryptBankingToken(enc, { keyring: RING_B })).toThrow();
    expect(() => safeDecryptBankingToken(enc, { keyring: RING_B })).toThrow();
  });

  it("throws on non-encrypted input without echoing it", () => {
    const message = messageOf(() => safeDecryptBankingToken("plaintext-token"));
    expect(message).not.toContain("plaintext-token");
  });

  it("never puts key material, plaintext or ciphertext in error messages", () => {
    const plaintext = "very-secret-plaintext-token";
    const enc = encryptBankingToken(plaintext, { keyring: RING_A, aad: "a" });
    const tampered = `${enc.slice(0, -2)}${enc.endsWith("ff") ? "00" : "ff"}`;
    const messages = [
      messageOf(() => safeDecryptBankingToken(enc, { keyring: RING_B, aad: "a" })),
      messageOf(() => safeDecryptBankingToken(enc, { keyring: RING_A, aad: "b" })),
      messageOf(() => safeDecryptBankingToken(tampered, { keyring: RING_A, aad: "a" })),
      messageOf(() => safeDecryptBankingToken(enc, { keyring: keyringFromSecret(KEY_A, 9) })),
    ];
    for (const message of messages) {
      expect(message).not.toContain(plaintext);
      expect(message).not.toContain(KEY_A);
      expect(message).not.toContain(KEY_B);
      expect(message).not.toContain(enc);
      expect(message).not.toContain(tampered);
    }
  });

  it("returns empty input unchanged", () => {
    expect(safeDecryptBankingToken("")).toBe("");
  });
});

describe("receipt encryption (SEC-D, finding L4)", () => {
  it("round trips receipt_data bound to its record id as AAD", () => {
    const dataUrl = "data:image/png;base64,iVBORw0KGgo=";
    const encrypted = encryptReceiptData(dataUrl, "rec-1", RING_A);
    expect(encrypted).toMatch(/^v1:/);
    expect(encrypted).not.toContain("iVBORw0KGgo");
    expect(decryptReceiptData(encrypted, "rec-1", RING_A)).toBe(dataUrl);
  });

  it("rejects cross-record AAD swaps, tampering, and unencrypted plaintext", () => {
    const encrypted = encryptReceiptData("data:image/png;base64,AA==", "rec-1", RING_A);
    expect(() => decryptReceiptData(encrypted, "rec-2", RING_A)).toThrow(/wrong key or corrupted/);
    const tampered = `${encrypted.slice(0, -2)}${encrypted.endsWith("ff") ? "00" : "ff"}`;
    expect(() => decryptReceiptData(tampered, "rec-1", RING_A)).toThrow(/wrong key or corrupted/);
    expect(() => decryptReceiptData("data:image/png;base64,AA==", "rec-1", RING_A)).toThrow(
      /not in the encrypted format/,
    );
    expect(() => receiptAad("")).toThrow(/record id is required/);
    expect(decryptReceiptData("", "rec-1", RING_A)).toBe("");
  });

  it("requires RECEIPT_ENCRYPTION_KEY in production and on Railway", () => {
    expect(() => resolveReceiptKey({ NODE_ENV: "production" })).toThrow(/RECEIPT_ENCRYPTION_KEY/);
    expect(() => resolveReceiptKey({ NODE_ENV: "test", RAILWAY_ENVIRONMENT: "staging" })).toThrow(
      /RECEIPT_ENCRYPTION_KEY/,
    );
    expect(resolveReceiptKey({ NODE_ENV: "production", RECEIPT_ENCRYPTION_KEY: KEY_A })).toBe(
      KEY_A,
    );
    const ring = resolveReceiptKeyring({
      NODE_ENV: "production",
      RECEIPT_ENCRYPTION_KEYS: `2:${KEY_B},1:${KEY_A}`,
    });
    expect(ring.activeVersion).toBe(2);
    expect(ring.keys.get(1)).toBe(KEY_A);
  });
});

describe("token format edges", () => {
  it("round trips under a multi-digit key version", () => {
    const ring = keyringFromSecret(KEY_A, 10);
    const enc = encryptBankingToken("secret-value", { keyring: ring });
    expect(enc.startsWith("v10:")).toBe(true);
    expect(isEncryptedToken(enc)).toBe(true);
    expect(decryptBankingToken(enc, { keyring: ring })).toBe("secret-value");
  });

  it("does not treat a token with text before or after it as encrypted", () => {
    const enc = encryptBankingToken("secret-value", { keyring: RING_A });
    expect(isEncryptedToken(`x${enc}`)).toBe(false);
    expect(isEncryptedToken(`${enc}zz`)).toBe(false);
    expect(() => decryptBankingToken(`${enc}zz`, { keyring: RING_A })).toThrow(/format/);
  });
});

describe("keyringFromSecret version check", () => {
  it.each([0, -1, 1.5])("rejects version %s", (version) => {
    expect(() => keyringFromSecret(KEY_A, version)).toThrow(/positive integer/);
  });
});

describe("resolveBankingKeyring entry parsing", () => {
  it("rejects an entry with no separator even when it is all digits", () => {
    expect(() =>
      resolveBankingKeyring({ NODE_ENV: "test", BANKING_TOKEN_ENCRYPTION_KEYS: "12345" }),
    ).toThrow(/BANKING_TOKEN_ENCRYPTION_KEYS/);
  });

  it("names the 1-based position of the bad entry", () => {
    const message = messageOf(() =>
      resolveBankingKeyring({
        NODE_ENV: "test",
        BANKING_TOKEN_ENCRYPTION_KEYS: `1:${KEY_A},x:${KEY_B}`,
      }),
    );
    expect(message).toMatch(/entry 2\b/);
  });

  it("accepts multi-digit versions and spaces around the separator", () => {
    const ring = resolveBankingKeyring({
      NODE_ENV: "production",
      BANKING_TOKEN_ENCRYPTION_KEYS: `12 : ${KEY_B},1:${KEY_A}`,
    });
    expect(ring.activeVersion).toBe(12);
    expect(ring.keys.get(12)).toBe(KEY_B);
  });

  it("rejects a version too large to be an exact integer", () => {
    // 10^20 is above Number.MAX_SAFE_INTEGER (about 9.007 x 10^15).
    expect(() =>
      resolveBankingKeyring({
        NODE_ENV: "test",
        BANKING_TOKEN_ENCRYPTION_KEYS: `100000000000000000000:${KEY_A}`,
      }),
    ).toThrow(/too large/);
  });
});

describe("development receipt key", () => {
  it("falls back to a committed receipt key of full length, separate from the banking key", () => {
    const receipt = resolveReceiptKey({ NODE_ENV: "development" });
    expect(receipt.length).toBeGreaterThanOrEqual(32);
    expect(receipt).not.toBe(resolveBankingKey({ NODE_ENV: "development" }));
  });
});

describe("decryptReceiptData empty input", () => {
  it("returns empty input unchanged without needing a record id", () => {
    expect(decryptReceiptData("", "", RING_A)).toBe("");
  });
});

describe("name keyring (E36 H4)", () => {
  it("requires a name key outside development and test and on Railway, naming the variable", () => {
    expect(messageOf(() => resolveNameKeyring({ NODE_ENV: "production" }))).toBe(
      "NAME_ENCRYPTION_KEY must be set to at least 32 characters.",
    );
    expect(messageOf(() => resolveNameKeyring({}))).toBe(
      "NAME_ENCRYPTION_KEY must be set to at least 32 characters.",
    );
    expect(
      messageOf(() => resolveNameKeyring({ NODE_ENV: "test", RAILWAY_ENVIRONMENT: "staging" })),
    ).toBe("NAME_ENCRYPTION_KEY must be set to at least 32 characters.");
    // 31 characters is one short of the minimum; 32 is accepted.
    expect(
      messageOf(() =>
        resolveNameKeyring({ NODE_ENV: "production", NAME_ENCRYPTION_KEY: "n".repeat(31) }),
      ),
    ).toBe("NAME_ENCRYPTION_KEY must be set to at least 32 characters.");
    const single = resolveNameKeyring({ NODE_ENV: "production", NAME_ENCRYPTION_KEY: KEY_A });
    expect(single.activeVersion).toBe(1);
    expect([...single.keys]).toEqual([[1, KEY_A]]);
  });

  it("reads the versioned list, first entry active, with the same strict length rule", () => {
    const ring = resolveNameKeyring({
      NODE_ENV: "production",
      NAME_ENCRYPTION_KEYS: `3:${KEY_B}, 1:${KEY_A}`,
      NAME_ENCRYPTION_KEY: "ignored-when-the-list-is-set-xxxxxxxx",
    });
    expect(ring.activeVersion).toBe(3);
    expect([...ring.keys]).toEqual([
      [3, KEY_B],
      [1, KEY_A],
    ]);
    expect(
      messageOf(() =>
        resolveNameKeyring({ NODE_ENV: "production", NAME_ENCRYPTION_KEYS: "1:short" }),
      ),
    ).toBe("NAME_ENCRYPTION_KEYS version 1 must be at least 32 characters.");
  });

  it("uses its own committed development key, apart from the banking and receipt keys", () => {
    const name = resolveNameKeyring({ NODE_ENV: "development" }).keys.get(1) ?? "";
    expect(name.length).toBeGreaterThanOrEqual(32);
    expect(name).not.toBe(resolveBankingKey({ NODE_ENV: "development" }));
    expect(name).not.toBe(resolveReceiptKey({ NODE_ENV: "development" }));
    expect(resolveNameKeyring({ NODE_ENV: "test", NAME_ENCRYPTION_KEY: "x" }).keys.get(1)).toBe(
      "x",
    );
  });
});

describe("encryptedTokenVersion", () => {
  it("returns the version of a versioned token and null for anything else", () => {
    expect(encryptedTokenVersion(`v12:${"a".repeat(24)}:${"b".repeat(32)}:c0`)).toBe(12);
    expect(encryptedTokenVersion(encryptBankingToken("x", { keyring: RING_A }))).toBe(1);
    expect(encryptedTokenVersion(`v1:${"a".repeat(24)}:${"b".repeat(32)}:`)).toBeNull();
    expect(encryptedTokenVersion("Joint current account")).toBeNull();
    expect(encryptedTokenVersion("")).toBeNull();
  });
});

describe("binary receipt encryption (receipts in object storage)", () => {
  const bytes = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x00, 0xff]);

  it("round trips the bytes bound to the record id, with a 31-byte envelope", () => {
    const sealed = encryptReceiptBytes(bytes, "rec-1", RING_A);
    // 1 format byte + 2 key version bytes + 12 IV bytes + 16 tag bytes = 31.
    expect(RECEIPT_BYTES_OVERHEAD).toBe(31);
    expect(sealed.length).toBe(bytes.length + 31);
    expect(sealed[0]).toBe(1);
    expect(sealed.readUInt16BE(1)).toBe(1);
    expect(sealed.includes(Buffer.from("%PDF-1.4"))).toBe(false);
    expect(decryptReceiptBytes(sealed, "rec-1", RING_A)).toEqual(bytes);
  });

  it("writes the active key version and reads an older one from the keyring", () => {
    const ring2 = resolveReceiptKeyring({
      NODE_ENV: "production",
      RECEIPT_ENCRYPTION_KEYS: `2:${KEY_B},1:${KEY_A}`,
    });
    const old = encryptReceiptBytes(bytes, "rec-1", RING_A);
    const current = encryptReceiptBytes(bytes, "rec-1", ring2);
    expect(current.readUInt16BE(1)).toBe(2);
    expect(decryptReceiptBytes(old, "rec-1", ring2)).toEqual(bytes);
    expect(decryptReceiptBytes(current, "rec-1", ring2)).toEqual(bytes);
    expect(() => decryptReceiptBytes(current, "rec-1", RING_A)).toThrow(
      /key version 2 is not configured/,
    );
  });

  it("refuses another record's id, a wrong key, tampering and a non-envelope", () => {
    const sealed = encryptReceiptBytes(bytes, "rec-1", RING_A);
    expect(() => decryptReceiptBytes(sealed, "rec-2", RING_A)).toThrow(/wrong key or corrupted/);
    expect(() => decryptReceiptBytes(sealed, "rec-1", RING_B)).toThrow(/wrong key or corrupted/);
    const tampered = Buffer.from(sealed);
    tampered[tampered.length - 1] = (tampered.at(-1) ?? 0) ^ 0x01;
    expect(() => decryptReceiptBytes(tampered, "rec-1", RING_A)).toThrow(/wrong key or corrupted/);
    const wrongFormat = Buffer.from(sealed);
    wrongFormat[0] = 2;
    expect(() => decryptReceiptBytes(wrongFormat, "rec-1", RING_A)).toThrow(/binary encrypted/);
    expect(() => decryptReceiptBytes(sealed.subarray(0, 30), "rec-1", RING_A)).toThrow(
      /binary encrypted/,
    );
    expect(() => encryptReceiptBytes(bytes, "", RING_A)).toThrow(/record id is required/);
  });

  it("reads an envelope that sits inside a larger buffer", () => {
    const sealed = encryptReceiptBytes(bytes, "rec-1", RING_A);
    const padded = Buffer.concat([Buffer.from([9, 9, 9]), sealed]);
    const view = new Uint8Array(padded.buffer, padded.byteOffset + 3, sealed.length);
    expect(decryptReceiptBytes(view, "rec-1", RING_A)).toEqual(bytes);
  });

  it("is domain-separated from the text format and binds the header bytes", () => {
    const iv = randomBytes(12);
    const prefix = Buffer.from([1, 0, 1]);
    const key = createHash("sha256").update(KEY_A).digest();
    const seal = (aad: Buffer): Buffer => {
      const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
      cipher.setAAD(aad);
      const ct = Buffer.concat([cipher.update(bytes), cipher.final()]);
      return Buffer.concat([prefix, iv, cipher.getAuthTag(), ct]);
    };
    // A ciphertext sealed with the legacy text-format AAD must not open as a binary receipt.
    const legacy = seal(Buffer.from(receiptAad("rec-1"), "utf8"));
    expect(() => decryptReceiptBytes(legacy, "rec-1", RING_A)).toThrow(/wrong key or corrupted/);
    // The documented AAD: "receipt-bytes:v1:<recordId>" followed by format, version and IV bytes.
    const pinned = seal(Buffer.concat([Buffer.from("receipt-bytes:v1:rec-1", "utf8"), prefix, iv]));
    expect(decryptReceiptBytes(pinned, "rec-1", RING_A)).toEqual(bytes);

    // Editing the key version byte fails even when both versions hold the same secret.
    const twin: BankingKeyring = {
      activeVersion: 1,
      keys: new Map([
        [1, KEY_A],
        [2, KEY_A],
      ]),
    };
    const sealed = encryptReceiptBytes(bytes, "rec-1", twin);
    const bumped = Buffer.from(sealed);
    bumped.writeUInt16BE(2, 1);
    expect(() => decryptReceiptBytes(bumped, "rec-1", twin)).toThrow(/wrong key or corrupted/);
  });
});
