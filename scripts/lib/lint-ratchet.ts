/**
 * The lint ratchet (Vite+ migration, 3 Dec 2026). Rules from the `@cloudflare/oxlint-config` base
 * that today's code breaks in large numbers are off in the everyday lint and counted here instead,
 * per rule and per file, against a committed baseline that can only fall. `vite.config.ts` leaves
 * them on only when `FLUMP_LINT_RATCHET=1`, so the ratchet sees exactly the repo's lint config.
 *
 * Type-aware rules count only on files a type-checked tsconfig covers: elsewhere every value is
 * `any` to the checker and the findings mean nothing. Bringing tests and scripts under a tsconfig
 * is a follow-up.
 */

/** Oxlint's JSON reporter output (`vp lint -f json`), reduced to the fields the ratchet reads. */
export interface OxlintReport {
  diagnostics?: Array<{ code?: string; filename?: string }>;
}

export interface RatchetRule {
  /** The key in the lint config, as the base names it. */
  rule: string;
  /** The code Oxlint reports it under. */
  code: string;
  /** Needs type information, so counts only on tsconfig-covered files. */
  typeAware: boolean;
  /** Fixed in app and package source rather than ratcheted: the baseline may hold it only in tests. */
  fixInSource?: boolean;
  /** Rule options, when ours differ from the base's. */
  options?: Record<string, unknown>;
}

export const RATCHET_ENV = "FLUMP_LINT_RATCHET";

const typed = (name: string, extra: Partial<RatchetRule> = {}): RatchetRule => ({
  rule: `typescript/${name}`,
  code: `typescript(${name})`,
  typeAware: true,
  ...extra,
});

const plain = (rule: string, code: string): RatchetRule => ({ rule, code, typeAware: false });

/** Group B in the rule table: the base's type-aware rules. */
const TYPE_AWARE: Array<RatchetRule> = [
  typed("no-unsafe-call"),
  typed("no-unsafe-type-assertion"),
  typed("no-unsafe-member-access"),
  typed("no-unsafe-assignment"),
  typed("no-unsafe-return"),
  typed("no-unsafe-argument"),
  typed("unbound-method"),
  typed("no-floating-promises", { fixInSource: true }),
  typed("no-misused-promises", { fixInSource: true }),
  typed("use-unknown-in-catch-callback-variable"),
  // React Router's control flow throws a Response (`redirect()`, `new Response()`) or `data()`'s
  // DataWithResponseInit, as its docs prescribe: those two types only (R1, coordinator signature,
  // 3 Dec 2026).
  typed("only-throw-error", {
    options: {
      allow: [
        { from: "lib", name: "Response" },
        { from: "package", package: "react-router", name: "DataWithResponseInit" },
      ],
    },
  }),
  typed("require-array-sort-compare"),
  typed("no-misused-spread"),
  typed("await-thenable"),
  // Autofixable, but its fix trusts the types, so it is ratcheted with the type-aware rules
  // instead of joining the scripted lint:fix.
  typed("no-unnecessary-type-assertion"),
];

/**
 * Group E in the rule table: large judgement rules with no autofix. The base turned
 * quality/no-known-value-widening, quality/no-object-parameters and unicorn/prefer-top-level-await
 * off in @cloudflare/oxlint-config 0.3.0, so they left the ratchet with it (21 Dec 2026).
 */
const JUDGEMENT: Array<RatchetRule> = [
  plain("unicorn/consistent-function-scoping", "unicorn(consistent-function-scoping)"),
  plain("quality/no-unsafe-dictionary-type", "quality(no-unsafe-dictionary-type)"),
  plain("quality/no-chained-type-assertions", "quality(no-chained-type-assertions)"),
  plain(
    "quality/no-conditional-empty-object-spread",
    "quality(no-conditional-empty-object-spread)",
  ),
  plain("quality/no-unknown-returns", "quality(no-unknown-returns)"),
  plain("no-promise-executor-return", "eslint(no-promise-executor-return)"),
  plain("quality/no-array-filter-map", "quality(no-array-filter-map)"),
  plain("react/refs", "react(refs)"),
  {
    ...plain("import-x/no-namespace", "import(no-namespace)"),
    // The vendors' documented namespace APIs (`* as Dialog`, `* as Sentry`): coordinator ruling,
    // 3 Dec 2026.
    options: { ignore: ["@radix-ui/*", "@sentry/*", "expo-*", "three"] },
  },
  plain("react/set-state-in-effect", "react(set-state-in-effect)"),
  plain("unicorn/prefer-single-call", "unicorn(prefer-single-call)"),
  plain("unicorn/prefer-at", "unicorn(prefer-at)"),
];

/**
 * Group C in the rule table, the findings left after the hand fixes: each fix would change
 * behaviour with no test covering the line (coordinator ruling, 3 Dec 2026).
 */
const HAND_FIX_LEFT: Array<RatchetRule> = [
  plain("react/exhaustive-deps", "react-hooks(exhaustive-deps)"),
  plain("react/purity", "react(purity)"),
  plain("react/immutability", "react(immutability)"),
  plain("react/preserve-manual-memoization", "react(preserve-manual-memoization)"),
  plain("react/static-components", "react(static-components)"),
  plain("quality/no-reflect-get", "quality(no-reflect-get)"),
  plain("unicorn/no-useless-spread", "unicorn(no-useless-spread)"),
  plain("unicorn/prefer-set-has", "unicorn(prefer-set-has)"),
  // The JSON round trips copy the wire format on purpose: Dates become strings, undefined drops.
  plain("unicorn/prefer-structured-clone", "unicorn(prefer-structured-clone)"),
];

/**
 * Rules whose autofix is not safe, kept out of the scripted lint:fix (Vite+ migration, 3 Dec 2026):
 * catch-error-name renames a shorthand `{ cause }` to `{ error }` and can shadow an outer `error`;
 * prefer-dom-node-append turns `const el = parent.appendChild(child)` into `append`, which
 * returns undefined.
 */
const UNSAFE_FIX: Array<RatchetRule> = [
  plain("unicorn/catch-error-name", "unicorn(catch-error-name)"),
  plain("unicorn/prefer-dom-node-append", "unicorn(prefer-dom-node-append)"),
];

/** Our own rules with findings left from before the rule (AGENTS.md section 17, 23 Dec 2026). */
const OWN_RULES: Array<RatchetRule> = [plain("flump/no-weak-test", "flump(no-weak-test)")];

export const RATCHET_RULES: ReadonlyArray<RatchetRule> = [
  ...TYPE_AWARE,
  ...JUDGEMENT,
  ...HAND_FIX_LEFT,
  ...UNSAFE_FIX,
  ...OWN_RULES,
];

/** Every lintable file: the override that carries the ratcheted rules applies to all of them. */
const RATCHET_FILES = ["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"];

type RuleSetting = "off" | "error" | ["error", Record<string, unknown>];

/**
 * The last override in the lint config. In the everyday lint it turns every ratcheted rule off;
 * it has to be an override, not a top-level rule, because the base's own overrides turn some of
 * them back on for TypeScript files. When the ratchet runs, the base's settings stand (its test
 * file exceptions included) and only rules with options of ours are set here.
 */
export function ratchetOverride(enabled: boolean): {
  files: Array<string>;
  rules: Record<string, RuleSetting>;
} {
  const rules: Record<string, RuleSetting> = {};
  for (const r of RATCHET_RULES) {
    if (!enabled) {
      rules[r.rule] = "off";
    } else if (r.options) {
      rules[r.rule] = ["error", r.options];
    }
  }
  return { files: RATCHET_FILES, rules };
}

/**
 * The type-checked tsconfigs, one per project: those `bun run check-types` checks, plus the root's,
 * scripts/ and its value-map fixtures, which only the lint's type check (`typeCheck` in
 * vite.config.ts) covers. The files they list are the ones the type-aware rules count on.
 * `lint-ratchet.test.ts` keeps this in step with the workspaces.
 */
export const TYPECHECKED_PROJECTS = [
  "tsconfig.json",
  "scripts/tsconfig.json",
  "scripts/__fixtures__/value-map/tsconfig.json",
  "apps/backend/tsconfig.json",
  "apps/backend/tsconfig.test.json",
  "apps/e2e/tsconfig.json",
  "apps/marketing/tsconfig.app.json",
  "apps/marketing/tsconfig.node.json",
  "apps/marketing/tsconfig.scripts.json",
  "apps/mobile/tsconfig.json",
  "apps/web/tsconfig.json",
  "packages/api-client/tsconfig.json",
  "packages/api-contract/tsconfig.json",
  "packages/banking/tsconfig.json",
  "packages/business-details/tsconfig.json",
  "packages/copy/tsconfig.json",
  "packages/example/tsconfig.json",
  "packages/finance-engine/tsconfig.json",
  "packages/format/tsconfig.json",
  "packages/icons/tsconfig.json",
  "packages/mcp/tsconfig.json",
  "packages/observability/tsconfig.json",
  "packages/product/tsconfig.json",
  "packages/tokens/tsconfig.json",
  "packages/ui/tsconfig.json",
] as const;

/**
 * Repo-relative files a project covers, from `tsrs --listFilesOnly` output: only files inside the
 * project's own folder count (its imports from other workspaces are covered by their own project),
 * and nothing under node_modules. The root project's folder is the whole repo, so it also lists
 * the files it imports from elsewhere; the callers collect into a set, so none counts twice.
 */
export function coveredFiles(listing: string, projectDir: string, repoRoot: string): Array<string> {
  const prefix = `${repoRoot.replace(/\/$/, "")}/`;
  // The root project's folder is the whole repo: every file under it is its own.
  const dir = projectDir === "." ? "" : `${projectDir.replace(/\/$/, "")}/`;
  const out: Array<string> = [];
  for (const line of listing.split("\n")) {
    const path = line.trim();
    if (!path.startsWith(prefix) || path.includes("/node_modules/")) {
      continue;
    }
    const rel = path.slice(prefix.length);
    if (rel.startsWith(dir) && !rel.endsWith(".d.ts")) {
      out.push(rel);
    }
  }
  return out;
}

/** Test, story and fixture files: where a `fixInSource` rule may still sit in the baseline. */
export function isTestFile(path: string): boolean {
  return (
    /\.(?:test|spec|stories|states)\.[cm]?[jt]sx?$/.test(path) ||
    /(?:^|\/)(?:test|tests|__tests__|__mocks__|testing|e2e)\//.test(path)
  );
}

export type RatchetCounts = Record<string, Record<string, number>>;

/** Per-rule, per-file counts of the ratcheted rules in a report; type-aware ones on covered files only. */
export function countRatchet(report: OxlintReport, covered: ReadonlySet<string>): RatchetCounts {
  const byCode = new Map(RATCHET_RULES.map((r) => [r.code, r]));
  const counts: RatchetCounts = {};
  for (const d of report.diagnostics ?? []) {
    const rule = d.code ? byCode.get(d.code) : undefined;
    const file = d.filename;
    if (!rule || !file || (rule.typeAware && !covered.has(file))) {
      continue;
    }
    const perFile = counts[rule.rule] ?? {};
    counts[rule.rule] = perFile;
    perFile[file] = (perFile[file] ?? 0) + 1;
  }
  return sortCounts(counts);
}

function sortCounts(counts: RatchetCounts): RatchetCounts {
  const out: RatchetCounts = {};
  for (const rule of Object.keys(counts).sort()) {
    const perFile = counts[rule] ?? {};
    out[rule] = Object.fromEntries(Object.entries(perFile).sort(([a], [b]) => a.localeCompare(b)));
  }
  return out;
}

export interface RatchetResult {
  /** Files over their allowance: these fail. */
  increases: Array<string>;
  /** Files under it: the baseline is stale and must be lowered, so these fail too. */
  decreases: Array<string>;
  /** Baseline entries a `fixInSource` rule may not have, because they are in source. */
  sourceEntries: Array<string>;
}

export function compareRatchet(counts: RatchetCounts, baseline: RatchetCounts): RatchetResult {
  const increases: Array<string> = [];
  const decreases: Array<string> = [];
  const sourceEntries: Array<string> = [];
  for (const [rule, perFile] of Object.entries(counts)) {
    for (const [file, count] of Object.entries(perFile)) {
      const allowed = baseline[rule]?.[file] ?? 0;
      if (count > allowed) {
        increases.push(`${file}: ${count} ${rule}, baseline allows ${allowed}`);
      }
    }
  }
  for (const [rule, perFile] of Object.entries(baseline)) {
    const fixInSource = RATCHET_RULES.find((r) => r.rule === rule)?.fixInSource === true;
    for (const [file, allowed] of Object.entries(perFile)) {
      const count = counts[rule]?.[file] ?? 0;
      if (count < allowed) {
        decreases.push(`${file}: ${rule} baseline ${allowed}, now ${count}`);
      }
      if (fixInSource && !isTestFile(file)) {
        sourceEntries.push(`${file}: ${rule}`);
      }
    }
  }
  return { increases, decreases, sourceEntries };
}

export function total(counts: RatchetCounts): number {
  let sum = 0;
  for (const perFile of Object.values(counts)) {
    for (const n of Object.values(perFile)) {
      sum += n;
    }
  }
  return sum;
}
