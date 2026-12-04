import { afterEach, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { findWeakCrypto, runCryptoStrengthCheck } from "./check-crypto-strength";

const q = (s: string) => JSON.stringify(s);

describe("findWeakCrypto (E36 H5 key-size law)", () => {
  it.each([
    [`createHash(${q("md5")})`, "md5"],
    [`createHash('sha1')`, "sha1"],
    [`crypto.subtle.digest(${q("SHA-1")}, data)`, "SHA-1"],
    [`createHmac(${q("sha1")}, key)`, "sha1"],
    [`createCipheriv(${q("aes-128-gcm")}, key, iv)`, "aes-128-gcm"],
    [`createCipheriv(${q("aes-192-gcm")}, key, iv)`, "aes-192-gcm"],
    [`createCipheriv(${q("aes-256-cbc")}, key, iv)`, "aes-256-cbc"],
    [`createCipheriv(${q("aes-256-ecb")}, key, null)`, "aes-256-ecb"],
    [`createCipheriv(${q("aes-256-ctr")}, key, iv)`, "aes-256-ctr"],
    [`createCipheriv(${q("des-ede3-cbc")}, key, iv)`, "des-ede3-cbc"],
    [`createCipheriv(${q("rc4")}, key, null)`, "rc4"],
    [`createCipheriv(${q("bf-cbc")}, key, iv)`, "bf-cbc"],
    ["const ALG = `aes128`;", "aes128"],
    [`createSign(${q("RSA-SHA1")})`, "RSA-SHA1"],
    [`createCipheriv(${q("des3")}, key, iv)`, "des3"],
    [`createHash(${q("md4")})`, "md4"],
    [`createCipheriv(${q("id-aes128-GCM")}, key, iv)`, "id-aes128-GCM"],
    [`const opts = { "modulusLength": 1024 };`, "RSA 1024 bits"],
    ["AESEncryptionKey.generate(AESKeySize.AES128)", "AESKeySize.AES128"],
    ["AESEncryptionKey.generate(AESKeySize.AES192)", "AESKeySize.AES192"],
    ["digestStringAsync(CryptoDigestAlgorithm.SHA1, s)", "CryptoDigestAlgorithm.SHA1"],
    ["digestStringAsync(CryptoDigestAlgorithm.MD5, s)", "CryptoDigestAlgorithm.MD5"],
    [`generateKeyPairSync(${q("rsa")}, { modulusLength: 2048 })`, "RSA 2048 bits"],
  ])("flags %s", (source, weak) => {
    expect(findWeakCrypto(source)).toEqual([weak]);
  });

  it.each([
    `createHash(${q("sha256")})`,
    `createHmac(${q("sha512")}, key)`,
    `createCipheriv(${q("aes-256-gcm")}, key, iv)`,
    "AESEncryptionKey.generate(AESKeySize.AES256)",
    "digestStringAsync(CryptoDigestAlgorithm.SHA256, s)",
    `generateKeyPairSync(${q("rsa")}, { modulusLength: 3072 })`,
    // Words that only contain an algorithm name are not algorithm names.
    `const label = ${q("md5sum of the file")};`,
    `const name = ${q("description")};`,
    `const word = ${q("modes")};`,
    `createSign(${q("RSA-SHA256")})`,
  ])("passes %s", (source) => {
    expect(findWeakCrypto(source)).toEqual([]);
  });

  it("holds production RSA to 3072 bits and fixtures to 2048", () => {
    const source = "generateKeyPairSync('rsa', { modulusLength: 2048 })";
    expect(findWeakCrypto(source, false)).toEqual(["RSA 2048 bits"]);
    expect(findWeakCrypto(source, true)).toEqual([]);
    expect(findWeakCrypto("generateKeyPairSync('rsa', { modulusLength: 2047 })", true)).toEqual([
      "RSA 2047 bits",
    ]);
  });
});

describe("runCryptoStrengthCheck", () => {
  let root = "";
  afterEach(() => {
    if (root) {
      rmSync(root, { recursive: true, force: true });
    }
  });

  const repo = (files: Record<string, string>) => {
    root = mkdtempSync(join(tmpdir(), "crypto-law-"));
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), content);
    }
    execFileSync("git", ["init", "-q"], { cwd: root });
    execFileSync("git", ["add", "-A"], { cwd: root });
    return root;
  };

  it("reports each tracked source file that names a weak algorithm, tests included", () => {
    const dir = repo({
      "apps/backend/src/hash.ts": `createHash(${q("sha1")});`,
      "apps/web/app/x.test.ts": `createHash(${q("md5")});`,
      "apps/backend/src/ok.ts": `createHash(${q("sha256")});`,
      "docs/notes.md": `createHash(${q("md5")});`,
      "apps/mobile/e2e/tokens.ts": "generateKeyPairSync('rsa', { modulusLength: 2048 });",
    });
    expect(runCryptoStrengthCheck(dir)).toEqual([
      "apps/backend/src/hash.ts: sha1",
      "apps/web/app/x.test.ts: md5",
    ]);
  });

  it("passes the repository as it is", () => {
    expect(runCryptoStrengthCheck()).toEqual([]);
  });
});
