import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { COPY_OWNERS, copyOwner } from "./lib/copy-owners";
import { COPY_RULES, findCopyHits } from "./lib/copy-rules";
import type { CopyHit, CopyRule } from "./lib/copy-rules";
import { extractCopyStrings, extractJsonStrings } from "./lib/copy-strings";
import { readCountBaseline } from "./lib/count-baseline";
import { compareToBaseline } from "./lib/design-tokens";
import { collectFiles, MOBILE_SCAN_DIRS, readSource, repoRoot } from "./lib/scan";

export { COPY_RULES, type CopyHit, type CopyRule, findCopyHits };

/**
 * Copy guard: the mechanical rules of docs/copy/COPY-GUIDE.md (banned words, Title Case,
 * exclamation marks, jargon, en-US spelling, and E35 N1–N3 no-shaming/gamification rules) as a
 * ratchet. Existing hits sit in scripts/copy-baseline.json; a file may never gain hits, and the
 * baseline shrinks as copy is fixed. Strict rules (the E28 Making Tax Digital claims) are not a
 * ratchet: any hit fails, and none is ever written to the baseline.
 *
 *   bun scripts/check-copy.ts                    check against the baseline
 *   bun scripts/check-copy.ts --write-baseline   regenerate after fixing copy
 *   bun scripts/check-copy.ts --list [path]      print every current hit (optionally one path prefix)
 *   bun scripts/check-copy.ts --inventory <dir>  write every user-facing string, one file per owner
 */

export const COPY_SCAN_DIRS = [
  "apps/web/app",
  "apps/marketing/src",
  "packages/ui/src",
  "packages/mcp/src",
  "packages/finance-engine/src",
  "packages/copy/src",
  ...MOBILE_SCAN_DIRS,
];
const LOCALE_FILES = ["apps/web/public/locales/en/common.json"];
const EMAIL_LAYOUT = "apps/backend/src/mail/email-layout.ts";
const isEmailTemplate = (path: string) => path === EMAIL_LAYOUT || path.endsWith("-email.ts");
// Rule text, lexicons and generated code name the banned words on purpose.
const SKIP =
  /\.styles\.ts$|\/(policy|compliance|evals|testing|testUtils|test|ratchets|foundations|__tests__|__fixtures__)\/|advice-allowlist\.ts$/;

function sourceFiles(): Array<string> {
  return [
    ...collectFiles(repoRoot, COPY_SCAN_DIRS).filter((f) => !SKIP.test(f)),
    ...collectFiles(repoRoot, ["apps/backend/src"]).filter((path) => isEmailTemplate(path)),
    ...LOCALE_FILES,
  ];
}

function main() {
  const args = process.argv.slice(2);
  const files = sourceFiles();

  const inventoryAt = args.indexOf("--inventory");
  if (inventoryAt >= 0) {
    const dir = resolve(args[inventoryAt + 1] ?? "copy-inventory");
    mkdirSync(dir, { recursive: true });
    const byOwner = new Map<string, Array<string>>(COPY_OWNERS.map((o) => [o, []]));
    for (const file of files) {
      const source = readSource(repoRoot, file);
      const strings = file.endsWith(".json")
        ? extractJsonStrings(source)
        : extractCopyStrings(source, file);
      if (!strings.length) {
        continue;
      }
      const flagged = new Map<string, Array<string>>();
      for (const h of findCopyHits(source, file)) {
        const key = `${h.line}\t${h.text}`;
        flagged.set(key, [...(flagged.get(key) ?? []), h.rule]);
      }
      const lines = byOwner.get(copyOwner(file)) ?? [];
      lines.push(`## ${file}`);
      for (const s of strings) {
        const rules = flagged.get(`${s.line}\t${s.text}`);
        lines.push(`${s.line}\t${s.text}${rules ? `\t[${rules.join(", ")}]` : ""}`);
      }
      lines.push("");
      byOwner.set(copyOwner(file), lines);
    }
    for (const [owner, lines] of byOwner) {
      const path = join(dir, `${owner.toLowerCase().replace(" ", "-")}.txt`);
      writeFileSync(path, `${lines.join("\n")}\n`);
      console.log(`${owner}: ${lines.filter((l) => /^\d+\t/.test(l)).length} string(s) -> ${path}`);
    }
    return;
  }

  const hits: Record<string, Array<CopyHit>> = {};
  for (const file of files) {
    const found = findCopyHits(readSource(repoRoot, file), file);
    if (found.length) {
      hits[file] = found;
    }
  }
  const counts = Object.fromEntries(
    Object.entries(hits)
      .map(([f, h]) => [f, h.filter((x) => !x.strict).length] as const)
      .filter(([, n]) => n > 0),
  );
  const strictHits = Object.values(hits)
    .flat()
    .filter((h) => h.strict);
  const print = (file: string) => {
    for (const h of hits[file] ?? []) {
      console.error(`  ${file}:${h.line} [${h.rule}, guide ${h.guide}] "${h.text}" -> ${h.use}`);
    }
  };

  if (args.includes("--list")) {
    const prefix = args[args.indexOf("--list") + 1] ?? "";
    for (const file of Object.keys(hits)) {
      if (file.startsWith(prefix)) {
        print(file);
      }
    }
    return;
  }

  const baselinePath = resolve(import.meta.dir, "copy-baseline.json");
  if (args.includes("--write-baseline")) {
    writeFileSync(baselinePath, `${JSON.stringify(counts, null, 2)}\n`);
    if (strictHits.length) {
      console.error(
        `Note: ${strictHits.length} strict hit(s) are never baselined and still fail the check (run: bun scripts/check-copy.ts --list)`,
      );
    }
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    console.log(
      `Wrote ${total} hit(s) in ${Object.keys(counts).length} file(s) to ${baselinePath}`,
    );
    return;
  }

  for (const [file, found] of Object.entries(hits)) {
    for (const h of found.filter((x) => x.strict)) {
      console.error(
        `FAIL ${file}:${h.line} [${h.rule}, guide ${h.guide}] "${h.text}" -> ${h.use} (never allowed; not baselined)`,
      );
    }
  }
  const baseline = readCountBaseline(baselinePath);
  const { failures, stale } = compareToBaseline(counts, baseline);
  for (const f of failures) {
    console.error(`FAIL ${f.replace("violation(s)", "copy hit(s)")} (docs/copy/COPY-GUIDE.md)`);
    print(f.slice(0, f.indexOf(":")));
  }
  for (const s of stale) {
    console.error(`STALE ${s} (run: bun scripts/check-copy.ts --write-baseline)`);
  }
  if (strictHits.length || failures.length || stale.length) {
    process.exit(1);
  }
  console.log("check-copy: OK");
}

if (import.meta.main) {
  main();
}
