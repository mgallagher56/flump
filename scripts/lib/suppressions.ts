/**
 * New lint, type and scanner suppressions must be named on the PR's "Guard changes" line
 * (AGENTS.md section 15). This reads a `git diff` and lists the ones it adds; the CLI is
 * scripts/check-pr-body.ts, in the "PR description" workflow.
 */
import { basename, extname } from "node:path";

/**
 * A linter or type checker reads its directive only where the comment opens, so a sentence that
 * mentions one does not count. Literal patterns, not built from strings (Semgrep regex_dos).
 */
const DIRECTIVE =
  /(?:\/\/|\/\*+|^\s*\*)\s*((?:oxlint|eslint)-disable(?:-next-line|-line)?|@ts-(?:expect-error|ignore|nocheck))\b:?/g;
/** Semgrep reads its word anywhere in a comment, so a mention there counts. */
const SEMGREP = /(?:\/\/|\/\*|#|<!--).*?\b(nose[m](?:grep)?)\b:?/g;
/** Gitleaks reads its word anywhere in a line, in any file. */
const GITLEAKS = /gitleaks[:]allow/;
/** Where a directive's rule names stop: its reason, the end of its comment, or the next one. */
const END_OF_RULES = /\s--|\*\/|--!?>|\/\//;

/** Files that are themselves lists of things a scanner lets through. */
const SUPPRESSION_FILES = new Map([
  [".gitleaks.toml", /^[^#]*\w/],
  [".gitleaksignore", /^[^#]*\w/],
  [".semgrepignore", /^[^#]*\w/],
  ["audit-allowlist.json", /\w/],
]);

const CODE_EXTENSIONS = new Set(
  ".js .jsx .cjs .mjs .ts .tsx .cts .mts .sh .yaml .yml .css .html .toml".split(" "),
);

function isCode(file: string): boolean {
  return CODE_EXTENSIONS.has(extname(file)) || basename(file).startsWith("Dockerfile");
}

export interface Suppression {
  file: string;
  /** The word that must appear on the "Guard changes" line: such as `oxlint-disable`. */
  name: string;
  /** The directive with its rules, without the reason: what a moved line keeps. */
  text: string;
}

/** The word that declares a directive: `eslint-disable-line` goes by `eslint-disable`. */
function family(directive: string): string {
  return directive === "nosem"
    ? "nosemgrep"
    : directive.replace(/^((?:oxlint|eslint)-disable).*$/, "$1");
}

function suppressionsIn(file: string, raw: string): Array<Suppression> {
  const line = raw.trimEnd();
  const listed = SUPPRESSION_FILES.get(file);
  if (listed) {
    return listed.test(line) ? [{ file, name: file, text: line.trim() }] : [];
  }
  const found: Array<Suppression> = [];
  if (GITLEAKS.test(line)) {
    // Joined here, so that this line is not itself one Gitleaks skips.
    const name = ["gitleaks", "allow"].join(":");
    found.push({ file, name, text: name });
  }
  if (!isCode(file)) {
    return found;
  }
  for (const pattern of [DIRECTIVE, SEMGREP]) {
    for (const match of line.matchAll(pattern)) {
      const directive = match[1] ?? "";
      const rest = line.slice(match.index + match[0].length);
      // TypeScript's directives take no rule names, so everything after one is its reason.
      const rules = directive.startsWith("@ts-") ? "" : (rest.split(END_OF_RULES)[0] ?? "");
      const text = `${directive} ${rules.trim().replaceAll(/\s+/g, " ")}`.trim();
      found.push({ file, name: family(directive), text });
    }
  }
  return found;
}

/** The path in a `--- a/x` or `+++ b/x` header. Git ends one that holds a space with a tab. */
function headerPath(line: string): string {
  return line
    .slice(4)
    .replace(/^[ab]\//, "")
    .trimEnd();
}

/**
 * The suppressions a `git diff --unified=0` adds. One that was only moved, or had its reason
 * reworded, is removed and added with the same text, so the pair cancels out.
 */
export function addedSuppressions(diff: string): Array<Suppression> {
  const added: Array<Suppression> = [];
  const removed: Array<string> = [];
  let oldFile = "";
  let newFile = "";
  // Inside a hunk every line is content, so a removed `-- x` is not read as a `---` file header.
  let left = { removed: 0, added: 0 };
  for (const line of diff.split("\n")) {
    if (left.removed > 0 && line.startsWith("-")) {
      left.removed--;
      removed.push(...suppressionsIn(oldFile, line.slice(1)).map((found) => found.text));
    } else if (left.added > 0 && line.startsWith("+")) {
      left.added--;
      added.push(...suppressionsIn(newFile, line.slice(1)));
    } else if (line.startsWith("--- ")) {
      oldFile = headerPath(line);
    } else if (line.startsWith("+++ ")) {
      newFile = headerPath(line);
    } else {
      const hunk = /^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/.exec(line);
      if (hunk) {
        left = { removed: Number(hunk[1] ?? 1), added: Number(hunk[2] ?? 1) };
      }
    }
  }
  return added.filter((s) => {
    const pair = removed.indexOf(s.text);
    if (pair !== -1) {
      removed.splice(pair, 1);
    }
    return pair === -1;
  });
}

export const LINT_CONFIG = ".oxlintrc.json";

type RuleSetting = string | number | [string | number, ...Array<object>];
type Rules = Partial<Record<string, RuleSetting>>;

interface LintConfig {
  rules?: Rules;
  ignorePatterns?: Array<string>;
  overrides?: Array<{ files: Array<string>; rules?: Rules }>;
}

const STRENGTH = new Map<string | number, number>([
  ["off", 0],
  ["allow", 0],
  [0, 0],
  ["warn", 1],
  [1, 1],
  ["error", 2],
  ["deny", 2],
  [2, 2],
]);

function isLintConfig(value: unknown): value is LintConfig {
  return typeof value === "object" && value !== null && "rules" in value;
}

/** Oxlint itself checks the config's shape, so this only refuses a file that is not one. */
function parseLintConfig(text: string): LintConfig {
  const parsed: unknown = JSON.parse(text);
  if (!isLintConfig(parsed)) {
    throw new Error(`${LINT_CONFIG} has no rules`);
  }
  return parsed;
}

/** Oxlint matches a pattern with no slash at any depth, Bun only at the root. */
function lintGlob(pattern: string): Bun.Glob {
  return new Bun.Glob(pattern.includes("/") ? pattern : `**/${pattern}`);
}

/**
 * Finds the settings a file is linted with: the whole config's, then each override that matches,
 * in order. Files matched by the same overrides share one object.
 */
function settingsByFile(config: LintConfig): (file: string) => Rules {
  const ignored = (config.ignorePatterns ?? []).map((pattern) => lintGlob(pattern));
  const overrides = (config.overrides ?? []).map(({ files, rules }) => ({
    globs: files.map((pattern) => lintGlob(pattern)),
    rules,
  }));
  const shared = new Map<string, Rules>();
  return (file) => {
    if (ignored.some((glob) => glob.match(file))) {
      return {};
    }
    const matching = overrides.filter(({ globs }) => globs.some((glob) => glob.match(file)));
    const key = matching.map((override) => overrides.indexOf(override)).join();
    let settings = shared.get(key);
    if (!settings) {
      settings = { ...config.rules };
      for (const { rules } of matching) {
        settings = { ...settings, ...rules };
      }
    }
    shared.set(key, settings);
    return settings;
  };
}

function strength(setting: RuleSetting): number {
  return STRENGTH.get(Array.isArray(setting) ? setting[0] : setting) ?? 0;
}

/**
 * Off, down or gone. A rule this config did not set may be on in the base it extends, so turning
 * one off counts too.
 */
function isWeaker(before: RuleSetting | undefined, after: RuleSetting | undefined): boolean {
  if (before === undefined) {
    return after !== undefined && strength(after) === 0;
  }
  return strength(after ?? "off") < strength(before);
}

/**
 * Each lint rule the config turns off, down or takes away for a file in the repo. It compares the
 * settings each file ends up with, not lines: a rule can go off across several lines, by its line
 * being deleted, or by an override reaching more files, and none of those reads as "off" in a diff.
 */
export function weakenedLintRules(
  before: string,
  after: string,
  files: ReadonlyArray<string>,
): Array<Suppression> {
  if (before === after) {
    return [];
  }
  const settingsBefore = settingsByFile(parseLintConfig(before));
  const settingsAfter = settingsByFile(parseLintConfig(after));
  const weakened = new Map<string, Array<string>>();
  for (const file of files) {
    const old = settingsBefore(file);
    const now = settingsAfter(file);
    for (const rule of Object.keys({ ...old, ...now })) {
      if (isWeaker(old[rule], now[rule])) {
        const found = weakened.get(rule) ?? [];
        found.push(file);
        weakened.set(rule, found);
      }
    }
  }
  return [...weakened].map(([rule, [example, ...others]]) => ({
    file: LINT_CONFIG,
    name: LINT_CONFIG,
    text: `${rule} weaker for ${example}${others.length ? ` and ${others.length} more` : ""}`,
  }));
}
