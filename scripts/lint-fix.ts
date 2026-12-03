/**
 * `bun run lint:fix` (Vite+ migration, 3 Dec 2026): applies the safe autofixes of the rule table's
 * group A, then formats. `vp lint --fix` on the repo config would also apply the fixes of every
 * other enabled rule, warnings included, and some of those change behaviour (prefer-optional-chain
 * turns `typeof window === "undefined" || ...` into `window?.x`, which throws where `window` is
 * undeclared). So this lints with a temporary config holding only the group A rules, at the
 * settings the base gives them.
 *
 * With file arguments it fixes, formats and checks only those files: lint-staged and the edit hook
 * use it that way, as raw `vp lint --fix` and `vp check --fix` would apply unsafe fixes.
 *
 * One pass skips fixes that overlap (nested `curly`, say), so it repeats until a pass changes
 * nothing, at most five times. Then `vp fmt`, since a fix's text is not formatted. It exits with
 * the everyday lint's status.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import cloudflare from "@cloudflare/oxlint-config";
import { prebuildIfMissing } from "./lib/typed-packages";

/**
 * Group A: rules whose fix is safe. catch-error-name and prefer-dom-node-append were in the group
 * but their fixes are not safe; they are ratcheted instead (scripts/lib/lint-ratchet.ts).
 */
export const SAFE_FIX_RULES = [
  "curly",
  "unicorn/numeric-separators-style",
  "@typescript-eslint/array-type",
  "import/consistent-type-specifier-style",
  "unicorn/prefer-string-replace-all",
  "unicorn/prefer-string-raw",
  "unicorn/text-encoding-identifier-case",
  "unicorn/no-hex-escape",
  "unicorn/prefer-import-meta-properties",
  "object-shorthand",
  "unicorn/no-useless-promise-resolve-reject",
] as const;

const OFF_CATEGORIES = ["correctness", "suspicious", "pedantic", "perf", "style", "restriction"];

/** The temporary config: the base's settings for the group A rules, every other rule off. */
export function safeFixConfig(base: {
  rules?: Record<string, unknown>;
  plugins?: Array<string>;
  ignorePatterns?: Array<string>;
}) {
  const rules: Record<string, unknown> = {};
  for (const rule of SAFE_FIX_RULES) {
    const setting = base.rules?.[rule];
    if (setting === undefined) {
      throw new Error(`lint:fix: the base no longer sets ${rule}`);
    }
    rules[rule] = setting;
  }
  return {
    plugins: [...new Set([...(base.plugins ?? []), "eslint"])],
    categories: Object.fromEntries(OFF_CATEGORIES.map((category) => [category, "off"])),
    ignorePatterns: base.ignorePatterns ?? [],
    rules,
  };
}

if (import.meta.main) {
  const repoRoot = resolve(import.meta.dir, "..");
  // With file arguments (lint-staged, the edit hook) only those files are fixed and checked.
  const files = process.argv.slice(2);
  const unmatched = "--no-error-on-unmatched-pattern";
  // Beside .oxlintrc.json, so ignore patterns resolve from the repo root; one per process, as
  // hooks in several sessions may run at once.
  const configPath = join(repoRoot, `.oxlintrc.lint-fix.${process.pid}.json`);
  const vp = join(repoRoot, "node_modules/.bin/vp");
  const run = (args: Array<string>) =>
    spawnSync(vp, args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  /** A fingerprint of what a pass can change, to tell whether it changed anything. */
  const tree = () => {
    const hash = createHash("sha256");
    if (files.length === 0) {
      hash.update(
        spawnSync("git", ["diff"], { cwd: repoRoot, encoding: "utf8", maxBuffer: 2 ** 30 }).stdout,
      );
    }
    for (const file of files) {
      const path = resolve(repoRoot, file);
      hash.update(existsSync(path) ? readFileSync(path) : "");
    }
    return hash.digest("hex");
  };

  writeFileSync(configPath, JSON.stringify(safeFixConfig(cloudflare)));
  try {
    let before = tree();
    for (let pass = 1; pass <= 5; pass += 1) {
      run(["lint", "-c", configPath, "--fix", ...files]);
      const after = tree();
      if (after === before) {
        break;
      }
      before = after;
    }
  } finally {
    rmSync(configPath, { force: true });
  }
  // The final check type-checks, so it needs what the lint's type check reads (as bun run lint):
  // built only when missing, as this runs on every commit and edit. Needed and failed: exit 2.
  const prebuilt = prebuildIfMissing(repoRoot);
  if (!prebuilt.ok) {
    console.error(`lint:fix: the ${prebuilt.failed} step before the type check failed`);
    process.exit(2);
  }
  if (files.length === 0) {
    run(["fmt"]);
    const lint = run(["lint"]);
    process.stdout.write(lint.stdout.split("\n").slice(-3).join("\n"));
    process.exit(lint.status ?? 1);
  }
  run(["fmt", unmatched, ...files]);
  const check = run(["check", unmatched, ...files]);
  process.stdout.write(check.stdout);
  process.stderr.write(check.stderr);
  process.exit(check.status ?? 1);
}
