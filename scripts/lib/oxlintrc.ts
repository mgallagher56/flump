/**
 * `.oxlintrc.json` as the typed lint config `vite.config.ts` spreads. A JSON import widens every
 * severity to `string` and every plugin name to `string`, which Oxlint's config type rejects, so
 * the values are checked here instead of cast: a value Oxlint would not accept throws when the
 * config loads, naming the rule.
 */
import type { UserConfig } from "vite-plus";

type LintConfig = NonNullable<UserConfig["lint"]>;
type LintOverride = NonNullable<LintConfig["overrides"]>[number];
type Categories = NonNullable<LintConfig["categories"]>;
type Severity = NonNullable<Categories["correctness"]>;
type Plugin = NonNullable<LintConfig["plugins"]>[number];
/** A value JSON can hold: what a rule's options are, before Oxlint reads them. */
type JsonValue =
  | string
  | number
  | boolean
  | null
  | ReadonlyArray<JsonValue>
  | { readonly [key: string]: JsonValue | undefined };
type RuleValue = Severity | [Severity, ...Array<JsonValue>];
/** Rule settings by rule name, checked. */
interface RuleSettings {
  [rule: string]: RuleValue;
}
// A JSON import types a key that only some overrides have as optional (`?: undefined`) in the rest.
type JsonRules = Readonly<Record<string, JsonValue | undefined>>;

const SEVERITIES = ["allow", "off", "warn", "error", "deny"] as const;
const PLUGINS = [
  "eslint",
  "react",
  "unicorn",
  "typescript",
  "oxc",
  "import",
  "jsdoc",
  "jest",
  "vitest",
  "jsx-a11y",
  "nextjs",
  "react-perf",
  "promise",
  "node",
  "vue",
] as const satisfies ReadonlyArray<Plugin>;

function severity(value: JsonValue, where: string): Severity {
  if (typeof value === "number") {
    return value;
  }
  const found = SEVERITIES.find((s) => s === value);
  if (found === undefined) {
    throw new Error(`.oxlintrc.json: ${where} has no valid severity`);
  }
  return found;
}

function ruleValue(value: JsonValue, where: string): RuleValue {
  if (isArray(value)) {
    const [first = null, ...rest] = value;
    return [severity(first, where), ...rest];
  }
  return severity(value, where);
}

function isArray(value: JsonValue): value is ReadonlyArray<JsonValue> {
  return Array.isArray(value);
}

function rules(value: JsonRules, where: string): RuleSettings {
  const out: RuleSettings = {};
  for (const [rule, setting] of Object.entries(value)) {
    if (setting !== undefined) {
      out[rule] = ruleValue(setting, `${where} ${rule}`);
    }
  }
  return out;
}

function plugins(value: ReadonlyArray<string>): Array<Plugin> {
  return value.map((name) => {
    const found = PLUGINS.find((p) => p === name);
    if (found === undefined) {
      throw new Error(`.oxlintrc.json: unknown plugin ${name}`);
    }
    return found;
  });
}

/** The shape `.oxlintrc.json` has: what the JSON import infers, before the checks. */
export interface OxlintrcJson {
  plugins: ReadonlyArray<string>;
  categories: Readonly<Record<string, string>>;
  rules: JsonRules;
  overrides: ReadonlyArray<{ files: Array<string>; rules: JsonRules }>;
  jsPlugins: NonNullable<LintConfig["jsPlugins"]>;
}

/** The checked config: the same values, typed as Oxlint takes them. */
export interface TypedOxlintrc {
  plugins: Array<Plugin>;
  categories: Categories;
  rules: RuleSettings;
  overrides: Array<LintOverride>;
  jsPlugins: NonNullable<LintConfig["jsPlugins"]>;
}

export function typedOxlintrc(json: OxlintrcJson): TypedOxlintrc {
  const categories: Categories = {};
  for (const [name, value] of Object.entries(json.categories)) {
    const key = CATEGORY_NAMES.find((c) => c === name);
    if (key === undefined) {
      throw new Error(`.oxlintrc.json: unknown category ${name}`);
    }
    categories[key] = severity(value, `category ${name}`);
  }
  return {
    plugins: plugins(json.plugins),
    categories,
    rules: rules(json.rules, "rule"),
    overrides: json.overrides.map((o) => ({
      files: o.files,
      rules: rules(o.rules, `override ${o.files.join(",")}`),
    })),
    jsPlugins: json.jsPlugins,
  };
}

const CATEGORY_NAMES = [
  "correctness",
  "nursery",
  "pedantic",
  "perf",
  "restriction",
  "style",
  "suspicious",
] as const satisfies ReadonlyArray<keyof Categories>;
