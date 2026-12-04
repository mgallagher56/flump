// The key-size law (E36 H5, docs/security/crypto-inventory.md). No tracked source names a broken or
// short algorithm: MD5 or SHA-1 for a hash or HMAC, a cipher below 256-bit AES, an unauthenticated
// mode (ECB, CBC, CTR), DES, RC4 or Blowfish, expo-crypto's 128 or 192-bit AES key, or an RSA key
// under 3072 bits outside test fixtures. Tests and stories count too, so a weak call cannot be
// copied from a fixture. No allow-list, no baseline: the tree is clean today.
import { readSource, repoRoot, trackedFiles } from "./lib/scan";

/** A string literal naming a weak hash or cipher, in any quote style and any case. */
const WEAK_ALGORITHM =
  /["'`]((?:(?:rsa|id|hmac|ecdsa-with|dsa-with)-)?(?:md[45]|sha-?1|aes-?(?:128|192)[a-z0-9-]*|des(?:3|-ede3?)?(?:-[a-z0-9]+)?|rc4(?:-[a-z0-9]+)?|bf(?:-[a-z0-9]+)?|blowfish)|[a-z0-9-]+-(?:ecb|cbc|ctr))["'`]/gi;

/** expo-crypto's AES key sizes below 256 bits, and its MD5 and SHA-1 digests. */
const WEAK_EXPO_AES = /\b(AESKeySize\.(?:AES128|AES192)|CryptoDigestAlgorithm\.(?:MD5|SHA1))\b/g;

/** `modulusLength: 2048` and the like. */
const RSA_MODULUS = /\bmodulusLength["']?\s*:\s*(\d+)/g;

/** The smallest RSA key for production code (NCSC and NIST guidance for keys used past 2030). */
export const MIN_RSA_BITS = 3072;
/** Test fixtures sign short-lived tokens only, so they may use 2048. */
export const MIN_RSA_BITS_FIXTURE = 2048;

const FIXTURE =
  /(?:^|\/)(?:e2e|test|tests|__mocks__|fixtures?)\/|\.(?:test|spec|stories)\.[cm]?[jt]sx?$/;

/** The weak algorithms a source file names, as found. */
export function findWeakCrypto(source: string, isFixture = false): Array<string> {
  const found: Array<string> = [];
  for (const match of source.matchAll(WEAK_ALGORITHM)) {
    found.push(match[1] ?? "");
  }
  for (const match of source.matchAll(WEAK_EXPO_AES)) {
    found.push(match[1] ?? "");
  }
  const floor = isFixture ? MIN_RSA_BITS_FIXTURE : MIN_RSA_BITS;
  for (const match of source.matchAll(RSA_MODULUS)) {
    if (Number(match[1]) < floor) {
      found.push(`RSA ${match[1]} bits`);
    }
  }
  return found;
}

const SOURCE = /\.(?:[cm]?[jt]sx?)$/;
const SKIP_DIRS = new Set(["node_modules", "dist", "build", "styled-system", ".expo"]);
/** This law and its test name the weak algorithms on purpose. */
const SELF = new Set(["scripts/check-crypto-strength.ts", "scripts/check-crypto-strength.test.ts"]);

export function runCryptoStrengthCheck(root = repoRoot): Array<string> {
  const errors: Array<string> = [];
  for (const file of trackedFiles(root)) {
    if (!SOURCE.test(file) || SELF.has(file)) {
      continue;
    }
    if (file.split("/").some((part) => SKIP_DIRS.has(part))) {
      continue;
    }
    const weak = findWeakCrypto(readSource(root, file), FIXTURE.test(file));
    if (weak.length) {
      errors.push(`${file}: ${[...new Set(weak)].join(", ")}`);
    }
  }
  return errors;
}

if (import.meta.main) {
  const errors = runCryptoStrengthCheck();
  for (const e of errors) {
    console.error(
      `FAIL ${e}: use SHA-256 or better, AES-256-GCM, and RSA of at least ${MIN_RSA_BITS} bits (docs/security/crypto-inventory.md)`,
    );
  }
  if (errors.length) {
    process.exit(1);
  }
  console.log("check-crypto-strength: OK");
}
