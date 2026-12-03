/**
 * Sign-off tooling for tax vectors (E22). See docs/runbooks/tax-year-update.md.
 *
 *   bun run tax:signoff sheet --year 2026/27 [--out docs/tax-vector-signoff-2026-27.md]
 *   bun run tax:signoff apply --year 2026/27 --sheet <ticked sheet> --signer <name>
 *
 * `apply` writes `--signer` to `signedOffBy` exactly as given (a decider signs as "fable-decider").
 * Who may run it: the coordinator, applying a recorded Fable decider decision, or the owner (owner
 * rule of 20 Nov 2026 in DECISIONS, superseding round 3 item 13). It refuses to run in CI.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { isValidSigner } from "../packages/finance-engine/src/test-vectors/signoff";
import { UK_RETIREMENT_VECTORS } from "../packages/finance-engine/src/test-vectors/uk-retirement.vectors";
import { UK_SELF_ASSESSMENT_VECTORS } from "../packages/finance-engine/src/test-vectors/uk-self-assessment.vectors";
import { UK_TAX_VECTORS } from "../packages/finance-engine/src/test-vectors/uk-tax.vectors";
import { UK_WHATIF_VECTORS } from "../packages/finance-engine/src/test-vectors/uk-whatif.vectors";
import { applySignoff, generateSheet, parseTicked } from "./lib/tax-signoff";

const repoRoot = resolve(import.meta.dir, "..");
const vectorsDir = resolve(repoRoot, "packages/finance-engine/src/test-vectors");
// The core, what-if, Self Assessment and retirement catalogues are separate files; sign-off covers all four.
const catalogues = [
  { file: resolve(vectorsDir, "uk-tax.vectors.ts"), vectors: UK_TAX_VECTORS },
  { file: resolve(vectorsDir, "uk-whatif.vectors.ts"), vectors: UK_WHATIF_VECTORS },
  {
    file: resolve(vectorsDir, "uk-self-assessment.vectors.ts"),
    vectors: UK_SELF_ASSESSMENT_VECTORS,
  },
  { file: resolve(vectorsDir, "uk-retirement.vectors.ts"), vectors: UK_RETIREMENT_VECTORS },
] as const;
const allVectors = [
  ...UK_TAX_VECTORS,
  ...UK_WHATIF_VECTORS,
  ...UK_SELF_ASSESSMENT_VECTORS,
  ...UK_RETIREMENT_VECTORS,
];

const [cmd, ...rest] = process.argv.slice(2);
const flag = (name: string) => {
  const i = rest.indexOf(`--${name}`);
  return i === -1 ? undefined : rest[i + 1];
};
const year = flag("year");
const die = (msg: string): never => {
  console.error(msg);
  process.exit(2);
};

if (!year || !/^\d{4}\/\d{2}$/.test(year)) {
  die("--year YYYY/YY is required");
}

if (cmd === "sheet") {
  const out =
    flag("out") ??
    resolve(repoRoot, `docs/tax-vector-signoff-${String(year).replace("/", "-")}.md`);
  writeFileSync(out, generateSheet(String(year), allVectors));
  console.log(`Wrote ${out}`);
} else if (cmd === "apply") {
  if (process.env.CI) {
    die(
      "Refusing to sign off in CI. Sign-off is run by the coordinator, applying a recorded Fable decider decision, or by the owner.",
    );
  }
  const signer = flag("signer");
  if (!signer || !isValidSigner(signer)) {
    die(
      "--signer <name> is required: letters, digits, dot, underscore or hyphen, such as fable-decider.",
    );
  }
  const sheet = flag("sheet") ?? die("--sheet <file> is required");
  const ticked = parseTicked(readFileSync(String(sheet), "utf8"));
  let signed = 0;
  let skipped = 0;
  for (const { file, vectors } of catalogues) {
    const ids = new Set(vectors.map((v) => v.id));
    const result = applySignoff(
      readFileSync(file, "utf8"),
      String(year),
      ticked.filter((t) => ids.has(t.id)),
      vectors,
      new Date().toISOString().slice(0, 10),
      String(signer),
    );
    writeFileSync(file, result.text);
    signed += result.signed.length;
    skipped += result.skipped.length;
    for (const s of result.skipped) {
      console.log(`  skipped ${s.id}: ${s.reason}`);
    }
  }
  for (const t of ticked) {
    if (!allVectors.some((v) => v.id === t.id)) {
      console.log(`  skipped ${t.id}: unknown vector id`);
    }
  }
  console.log(`Signed ${signed}. Skipped ${skipped}.`);
} else {
  die(
    "usage: tax-signoff.ts sheet|apply --year YYYY/YY [--out <file>] [--sheet <file> --signer <name>]",
  );
}
