/**
 * Sign-off workflow for UK tax vectors (E22). Pure helpers; the CLI is scripts/tax-signoff.ts.
 * Who may run `apply`: the coordinator, applying a recorded Fable decider decision, or the owner
 * (owner rule of 20 Nov 2026, DECISIONS). The signer's name is written to `signedOffBy` as given.
 * The CLI refuses in CI.
 */
import { isValidSigner, signVector } from "../../packages/finance-engine/src/test-vectors/signoff";
import type { SignableVector } from "../../packages/finance-engine/src/test-vectors/signoff";

/** Core (`uk-tax.vectors.ts`) and E25 what-if (`uk-whatif.vectors.ts`) vectors are both accepted. */
type UkTaxVector = SignableVector;

const VECTOR_FILE_SIGNED_NULL = "signedOffBy: null,";

export function generateSheet(year: string, vectors: ReadonlyArray<UkTaxVector>): string {
  const ys = vectors.filter((v) => v.taxYear === year);
  const lines = [
    `# Tax vector sign-off sheet: ${year}`,
    "",
    "Tick `[x]` only the vectors the decider has checked against the source. UNVERIFIED vectors also",
    "need a `ruling:` line (the decider's written judgement call). Then the coordinator, applying the",
    "recorded decision, or the owner runs:",
    "",
    "```bash",
    `bun run tax:signoff apply --year ${year} --sheet <this file> --signer <name>`,
    "```",
    "",
    "Convention: takeHome vectors with children are net of the HICBC charge and exclude the Child Benefit received.",
    "",
    `${ys.length} vectors. Already signed ones are marked and skipped.`,
    "",
  ];
  for (const v of ys) {
    const signed = v.signedOffBy !== null;
    lines.push(
      `- [${signed ? "x" : " "}] \`${v.id}\` ${v.kind} ${v.region} ${JSON.stringify(v.input)} => ${v.expected}${signed ? " (already signed)" : ""}`,
      `  - source: ${v.source}`,
      `  - derivation: ${v.derivation.replaceAll(/\s+/g, " ").trim()}`,
    );
    if (v.status === "UNVERIFIED") {
      lines.push(`  - ${v.unverifiedReason ?? "UNVERIFIED"}`, "  - ruling: ");
    }
  }
  return `${lines.join("\n")}\n`;
}

export interface Ticked {
  id: string;
  ruling?: string;
}

export function parseTicked(sheet: string): Array<Ticked> {
  const out: Array<Ticked> = [];
  const rows = sheet.split("\n");
  for (let i = 0; i < rows.length; i++) {
    const m = /^- \[[xX]\] `([^`]+)`/.exec(rows[i] ?? "");
    if (!m?.[1]) {
      continue;
    }
    let ruling: string | undefined;
    for (let j = i + 1; j < rows.length && !(rows[j] ?? "").startsWith("- ["); j++) {
      const r = /^\s+- ruling:\s*(.+)$/.exec(rows[j] ?? "");
      if (r?.[1]?.trim()) {
        ruling = r[1].trim();
      }
    }
    out.push({ id: m[1], ...(ruling ? { ruling } : {}) });
  }
  return out;
}

export interface ApplyResult {
  text: string;
  signed: Array<string>;
  skipped: Array<{ id: string; reason: string }>;
}

/** Rewrites the vectors source text, setting sign-off fields for ticked, not-yet-signed vectors. */
export function applySignoff(
  fileText: string,
  year: string,
  ticked: ReadonlyArray<Ticked>,
  vectors: ReadonlyArray<UkTaxVector>,
  isoDate: string,
  signer: string,
): ApplyResult {
  if (!isValidSigner(signer)) {
    throw new Error(`not a valid signer name: ${JSON.stringify(signer)}`);
  }
  let text = fileText;
  const signed: Array<string> = [];
  const skipped: Array<{ id: string; reason: string }> = [];
  for (const { id, ruling } of ticked) {
    const v = vectors.find((x) => x.id === id);
    if (!v) {
      skipped.push({ id, reason: "unknown vector id" });
      continue;
    }
    if (v.taxYear !== year) {
      skipped.push({ id, reason: `belongs to ${v.taxYear}, not ${year}` });
      continue;
    }
    if (v.signedOffBy !== null) {
      skipped.push({ id, reason: "already signed" });
      continue;
    }
    if (v.status === "UNVERIFIED" && !ruling) {
      skipped.push({ id, reason: "UNVERIFIED: needs a ruling: line" });
      continue;
    }
    const at = text.indexOf(`id: "${id}",`);
    const spot = at === -1 ? -1 : text.indexOf(VECTOR_FILE_SIGNED_NULL, at);
    if (spot === -1) {
      skipped.push({ id, reason: "could not find it in the vectors file" });
      continue;
    }
    const indent = "    ";
    const block = [
      `signedOffBy: ${JSON.stringify(signer)},`,
      `${indent}signedOffAt: "${isoDate}",`,
      `${indent}signedOffHash: "${signVector(v, signer, isoDate, ruling).signedOffHash}",`,
      ...(ruling ? [`${indent}rulingRef: ${JSON.stringify(ruling)},`] : []),
    ].join("\n");
    text = text.slice(0, spot) + block + text.slice(spot + VECTOR_FILE_SIGNED_NULL.length);
    signed.push(id);
  }
  return { text, signed, skipped };
}

/** IDs of vectors with no sign-off (`signedOffBy: null`), sorted and de-duplicated. */
export function unsignedVectorIds(vectors: ReadonlyArray<Pick<UkTaxVector, "id" | "signedOffBy">>) {
  return [...new Set(vectors.filter((v) => v.signedOffBy === null).map((v) => v.id))].sort();
}

export interface UnsignedRatchetResult {
  /** Unsigned now but not in the baseline: a vector was added (or edited) without sign-off. */
  added: Array<string>;
  /** In the baseline but no longer unsigned (signed off or removed): regenerate the baseline. */
  stale: Array<string>;
}

/**
 * BE-08 ratchet: the set of unsigned vectors may shrink (vectors are signed) but never grow. New
 * vectors must be signed (decider decision, applied with tax:signoff) before merge, or the baseline
 * consciously regenerated.
 */
export function compareUnsignedToBaseline(
  unsigned: ReadonlyArray<string>,
  baseline: ReadonlyArray<string>,
): UnsignedRatchetResult {
  const base = new Set(baseline);
  const now = new Set(unsigned);
  return {
    added: [...now].filter((id) => !base.has(id)).sort(),
    stale: [...base].filter((id) => !now.has(id)).sort(),
  };
}
