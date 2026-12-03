/**
 * Sign-off validation for UK tax vectors (E22). Since 20 Nov 2026 a Fable decider decides the figures
 * and is recorded as the signer (DECISIONS, owner rule of 20 Nov 2026, superseding round 3 item 13);
 * signatures made earlier by the owner (`signedOffBy: "owner"`, version 1 hash) stay valid unchanged.
 * New signatures use the version 2 hash, which also binds the signer, status, ruling and reason.
 * Pure (own sha256, no Node types needed): used by tests and scripts/tax-signoff.ts, never by app code.
 */
import type { UkTaxVector } from "./uk-tax.vectors.js";

/**
 * Anything with the vector fields the sign-off covers: the core catalogue (`UkTaxVector`) and the E25
 * what-if catalogue (`UkWhatIfVector`, other `kind` values) both qualify.
 */
export type SignableVector = Omit<UkTaxVector, "kind"> & { kind: string };

/**
 * A signer name as written to `signedOffBy`: for example "owner" (signatures before 20 Nov 2026) or
 * "fable-decider". Letters, digits, dot, underscore and hyphen, up to 64 characters, starting with a
 * letter or digit, so it can be written into the vectors source as a plain string literal.
 */
const SIGNER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export function isValidSigner(name: string): boolean {
  return SIGNER_PATTERN.test(name);
}

function stableInput(input: UkTaxVector["input"]): string {
  return JSON.stringify(
    Object.keys(input)
      .sort()
      .map((k) => [k, input[k]]),
  );
}

function v1Fields(v: SignableVector) {
  return [v.id, v.taxYear, v.region, v.kind, stableInput(v.input), v.expected, v.source] as const;
}

/**
 * Version 1 hash (no marker): id, year, region, kind, input, expected value and source. Used by the
 * owner's signatures of 20 Nov 2026, which stay byte for byte; it is accepted only with
 * `signedOffBy: "owner"`, since it does not bind the signer, status or ruling.
 */
export function vectorSignoffHashV1(v: SignableVector): string {
  return sha256Hex(v1Fields(v).join("|"));
}

const V2 = "v2:";
/** The last day a v1 (owner) signature could be made: the owner's rule of 20 Nov 2026. */
const LAST_V1_SIGNOFF_DATE = "2026-11-20";

/**
 * Version 2 hash, written by `tax:signoff apply`: "v2:" plus the sha256 of the version 1 fields and
 * the signer, status, ruling and UNVERIFIED reason. Changing any of them after signing invalidates
 * the signature. The hash is unkeyed: it catches an edit made after signing, but it cannot stop
 * someone computing a valid signature by hand. That is caught in review, by the vector diff and
 * the tax-signoff baseline diff that must come with it.
 */
export function vectorSignoffHash(v: SignableVector): string {
  const canonical = JSON.stringify([
    "v2",
    ...v1Fields(v),
    v.signedOffBy ?? "",
    v.status,
    v.rulingRef ?? "",
    v.unverifiedReason ?? "",
  ]);
  return `${V2}${sha256Hex(canonical)}`;
}

/** The vector signed by `signer` on `isoDate`, with any ruling, and its version 2 hash. */
export function signVector<T extends SignableVector>(
  v: T,
  signer: string,
  isoDate: string,
  rulingRef?: string,
): T {
  const signed: T = {
    ...v,
    signedOffBy: signer,
    signedOffAt: isoDate,
    ...(rulingRef === undefined ? {} : { rulingRef }),
  };
  return { ...signed, signedOffHash: vectorSignoffHash(signed) };
}

type SignoffState =
  | { state: "unsigned" }
  | { state: "signed" }
  | { state: "invalid"; reason: string };

export function evaluateSignoff(v: SignableVector): SignoffState {
  if (v.signedOffBy === null) {
    if (v.signedOffAt !== undefined || v.signedOffHash !== undefined) {
      return { state: "invalid", reason: "signedOffAt/signedOffHash set without signedOffBy" };
    }
    return { state: "unsigned" };
  }
  if (!isValidSigner(v.signedOffBy)) {
    return { state: "invalid", reason: "signedOffBy must be a signer name, such as fable-decider" };
  }
  if (
    !v.signedOffAt ||
    !/^\d{4}-\d{2}-\d{2}$/.test(v.signedOffAt) ||
    Number.isNaN(Date.parse(v.signedOffAt))
  ) {
    return { state: "invalid", reason: "signedOffAt must be an ISO date (YYYY-MM-DD)" };
  }
  const isV2 = v.signedOffHash?.startsWith(V2) === true;
  if (!isV2 && v.signedOffBy !== "owner") {
    return {
      state: "invalid",
      reason: 'a signature without the v2: marker is valid only for signedOffBy "owner"',
    };
  }
  // The owner's rule of 20 Nov 2026 ended owner sign-off; every later signature is v2.
  if (!isV2 && v.signedOffAt > LAST_V1_SIGNOFF_DATE) {
    return {
      state: "invalid",
      reason: `a signature without the v2: marker must be dated on or before ${LAST_V1_SIGNOFF_DATE}`,
    };
  }
  if (v.signedOffHash !== (isV2 ? vectorSignoffHash(v) : vectorSignoffHashV1(v))) {
    return {
      state: "invalid",
      reason: "vector changed after sign-off (hash mismatch): sign it off again",
    };
  }
  if (v.status === "UNVERIFIED" && !v.rulingRef) {
    return { state: "invalid", reason: "an UNVERIFIED vector can only be signed with a rulingRef" };
  }
  return { state: "signed" };
}

/** "verified" only when every vector for the year is validly signed (no vectors = unverified). */
export function yearVerification(
  year: string,
  vectors: ReadonlyArray<SignableVector>,
): "verified" | "unverified" {
  const ys = vectors.filter((v) => v.taxYear === year);
  return ys.length > 0 && ys.every((v) => evaluateSignoff(v).state === "signed")
    ? "verified"
    : "unverified";
}

// Minimal sha256 (FIPS 180-4) over UTF-8, so this file needs neither node:crypto nor DOM types.
function sha256Hex(text: string): string {
  const K = [
    0x42_8a_2f_98, 0x71_37_44_91, 0xb5_c0_fb_cf, 0xe9_b5_db_a5, 0x39_56_c2_5b, 0x59_f1_11_f1,
    0x92_3f_82_a4, 0xab_1c_5e_d5, 0xd8_07_aa_98, 0x12_83_5b_01, 0x24_31_85_be, 0x55_0c_7d_c3,
    0x72_be_5d_74, 0x80_de_b1_fe, 0x9b_dc_06_a7, 0xc1_9b_f1_74, 0xe4_9b_69_c1, 0xef_be_47_86,
    0x0f_c1_9d_c6, 0x24_0c_a1_cc, 0x2d_e9_2c_6f, 0x4a_74_84_aa, 0x5c_b0_a9_dc, 0x76_f9_88_da,
    0x98_3e_51_52, 0xa8_31_c6_6d, 0xb0_03_27_c8, 0xbf_59_7f_c7, 0xc6_e0_0b_f3, 0xd5_a7_91_47,
    0x06_ca_63_51, 0x14_29_29_67, 0x27_b7_0a_85, 0x2e_1b_21_38, 0x4d_2c_6d_fc, 0x53_38_0d_13,
    0x65_0a_73_54, 0x76_6a_0a_bb, 0x81_c2_c9_2e, 0x92_72_2c_85, 0xa2_bf_e8_a1, 0xa8_1a_66_4b,
    0xc2_4b_8b_70, 0xc7_6c_51_a3, 0xd1_92_e8_19, 0xd6_99_06_24, 0xf4_0e_35_85, 0x10_6a_a0_70,
    0x19_a4_c1_16, 0x1e_37_6c_08, 0x27_48_77_4c, 0x34_b0_bc_b5, 0x39_1c_0c_b3, 0x4e_d8_aa_4a,
    0x5b_9c_ca_4f, 0x68_2e_6f_f3, 0x74_8f_82_ee, 0x78_a5_63_6f, 0x84_c8_78_14, 0x8c_c7_02_08,
    0x90_be_ff_fa, 0xa4_50_6c_eb, 0xbe_f9_a3_f7, 0xc6_71_78_f2,
  ];
  const bytes: Array<number> = [];
  for (const ch of text) {
    const c = ch.codePointAt(0) as number;
    if (c < 0x80) {
      bytes.push(c);
    } else if (c < 0x8_00) {
      bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    } else if (c < 0x1_00_00) {
      bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    } else {
      bytes.push(
        0xf0 | (c >> 18),
        0x80 | ((c >> 12) & 63),
        0x80 | ((c >> 6) & 63),
        0x80 | (c & 63),
      );
    }
  }
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) {
    bytes.push(0);
  }
  const hi = Math.floor(bitLen / 0x1_00_00_00_00);
  for (const w of [hi, bitLen >>> 0]) {
    bytes.push(w >>> 24, (w >>> 16) & 255, (w >>> 8) & 255, w & 255);
  }
  const h = [
    0x6a_09_e6_67, 0xbb_67_ae_85, 0x3c_6e_f3_72, 0xa5_4f_f5_3a, 0x51_0e_52_7f, 0x9b_05_68_8c,
    0x1f_83_d9_ab, 0x5b_e0_cd_19,
  ];
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < bytes.length; o += 64) {
    const w = new Array<number>(64).fill(0);
    for (let i = 0; i < 16; i++) {
      w[i] =
        ((bytes[o + i * 4] as number) << 24) |
        ((bytes[o + i * 4 + 1] as number) << 16) |
        ((bytes[o + i * 4 + 2] as number) << 8) |
        (bytes[o + i * 4 + 3] as number);
    }
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15] as number;
      const b = w[i - 2] as number;
      const s0 = rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3);
      const s1 = rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10);
      w[i] = ((w[i - 16] as number) + s0 + (w[i - 7] as number) + s1) | 0;
    }
    let [a, b, c, d, e, f, g, hh] = h as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    for (let i = 0; i < 64; i++) {
      const t1 =
        (hh +
          (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) +
          ((e & f) ^ (~e & g)) +
          (K[i] as number) +
          (w[i] as number)) |
        0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, hh].forEach((v, i) => {
      h[i] = ((h[i] as number) + v) | 0;
    });
  }
  return h.map((v) => (v >>> 0).toString(16).padStart(8, "0")).join("");
}
