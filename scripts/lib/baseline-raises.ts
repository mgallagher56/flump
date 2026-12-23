/**
 * No ratchet baseline may rise above main without a signed line in the commit (AGENTS.md sections
 * 5 and 15). Each baseline has its own shape, so each is read into limits, one number per name;
 * a limit that is higher than main's is a raise. The CLI is scripts/check-baseline-raises.ts.
 */
import { compareBaselines } from "./baseline-vs-main";
import { parseCountBaseline } from "./count-baseline";

/**
 * Limits by group, then by name. A group is compared as one file list, so a moved file keeps its
 * allowance (scripts/lib/baseline-vs-main.ts). A baseline with no groups uses the group "".
 */
type Limits = Record<string, Record<string, number>>;

export interface BaselineSpec {
  path: string;
  read: (text: string, path: string) => Limits;
  /** An entry main does not have at all is a first measurement, not a raise. */
  newEntriesPass?: true;
  /** An entry main has and this branch does not: a floor taken away holds nothing any more. */
  removalIsRaise?: true;
}

/** A JSON object's entries; anything else throws, so a broken baseline fails instead of passing. */
function entries(value: unknown, where: string): Array<[string, unknown]> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${where} is not an object`);
  }
  return Object.entries(value);
}

/** The entries of the object held under `name`. */
function fieldEntries(value: unknown, name: string, where: string): Array<[string, unknown]> {
  return entries(new Map(entries(value, where)).get(name), `${where}: ${name}`);
}

function numbers(list: Array<[string, unknown]>, where: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [name, n] of list) {
    if (typeof n !== "number") {
      throw new Error(`${where}: ${name} is not a number`);
    }
    out[name] = n;
  }
  return out;
}

/** `{ "a.ts": 2 }` */
const counts: BaselineSpec["read"] = (text, path) => ({ "": parseCountBaseline(text, path) });

/** `{ "rule": { "a.ts": 2 } }` */
const countsByRule: BaselineSpec["read"] = (text, path) =>
  Object.fromEntries(
    entries(JSON.parse(text), path).map(([rule, perFile]) => [
      rule,
      numbers(entries(perFile, `${path}: ${rule}`), `${path}: ${rule}`),
    ]),
  );

/** One name per line, each allowed once. */
const lines: BaselineSpec["read"] = (text) => ({
  "": Object.fromEntries(
    text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => [line, 1]),
  ),
});

/** `["id"]`, each allowed once. */
const ids: BaselineSpec["read"] = (text, path) => {
  const parsed: unknown = JSON.parse(text);
  if (!Array.isArray(parsed)) {
    throw new Error(`${path} is not a list`);
  }
  return { "": Object.fromEntries(parsed.map((id) => [String(id), 1])) };
};

/** Page weights: one group per number stored (`baseline.cssGzip`), each holding every page. */
const weights =
  (key: string): BaselineSpec["read"] =>
  (text, path) => {
    const limits: Limits = {};
    for (const [page, entry] of fieldEntries(JSON.parse(text), key, path)) {
      for (const [part, sizes] of entries(entry, `${path}: ${page}`)) {
        const where = `${path}: ${page} ${part}`;
        for (const [name, n] of Object.entries(numbers(entries(sizes, where), where))) {
          const group = limits[`${part}.${name}`] ?? {};
          limits[`${part}.${name}`] = group;
          group[page] = n;
        }
      }
    }
    return limits;
  };

/** Known problems count once each; second formulas count per file and kind. */
const valueMap: BaselineSpec["read"] = (text, path) => {
  const parsed: unknown = JSON.parse(text);
  const limits: Limits = {
    problems: Object.fromEntries(fieldEntries(parsed, "problems", path).map(([key]) => [key, 1])),
  };
  for (const [file, entry] of fieldEntries(parsed, "secondFormulas", path)) {
    const where = `${path}: ${file}`;
    const perKind = numbers(fieldEntries(entry, "counts", where), where);
    for (const [kind, n] of Object.entries(perKind)) {
      const group = limits[kind] ?? {};
      limits[kind] = group;
      group[file] = n;
    }
  }
  return limits;
};

/** A mutation floor is a minimum, so the limit is the share of faults that may survive. */
const mutationFloors: BaselineSpec["read"] = (text, path) => ({
  "faults allowed to survive (%)": Object.fromEntries(
    fieldEntries(JSON.parse(text), "packages", path).map(([name, entry]) => {
      const floor = new Map(entries(entry, `${path}: ${name}`)).get("floor");
      if (typeof floor !== "number") {
        throw new Error(`${path}: ${name} has no floor`);
      }
      return [name, 100 - floor];
    }),
  ),
});

export const BASELINES: ReadonlyArray<BaselineSpec> = [
  { path: "scripts/backend-laws/explicit-any-baseline.json", read: counts },
  { path: "scripts/copy-baseline.json", read: counts },
  { path: "scripts/design-token-baseline.json", read: counts },
  { path: "scripts/input-types-baseline.json", read: counts },
  { path: "scripts/judgement-baseline.json", read: counts },
  { path: "scripts/lint-ratchet-baseline.json", read: countsByRule },
  {
    path: "scripts/marketing-weight-baseline.json",
    read: weights("pages"),
    newEntriesPass: true,
  },
  {
    path: "scripts/mutation-baseline.json",
    read: mutationFloors,
    newEntriesPass: true,
    removalIsRaise: true,
  },
  { path: "scripts/react-icons-baseline.json", read: counts },
  { path: "scripts/style-literals-baseline.json", read: countsByRule },
  { path: "scripts/tabular-baseline.txt", read: lines },
  { path: "scripts/tax-signoff-baseline.json", read: ids },
  { path: "scripts/value-map-baseline.json", read: valueMap },
  { path: "scripts/web-weight-baseline.json", read: weights("routes"), newEntriesPass: true },
];

/** Baselines whose own check already compares them with main, and the check that does. */
export const COMPARED_BY_THEIR_OWN_CHECK: Readonly<Record<string, string>> = {
  "scripts/doc-dashes-baseline.json": "scripts/check-doc-dashes.ts",
  "scripts/layer-imports-baseline.json": "scripts/check-layers.ts",
  "scripts/layer-words-baseline.json": "scripts/check-layers.ts",
  "scripts/london-dates-baseline.json": "scripts/check-london-dates.ts",
  "scripts/typed-currency-baseline.json": "scripts/check-typed-currency.ts",
};

/** Every limit in `here` above the one in `onMain`, as `<name>: 2 on main, 3 here`. */
export function raisedLimits(
  spec: BaselineSpec,
  onMain: string,
  here: string,
  renames: Readonly<Record<string, string>> = {},
): Array<string> {
  const before = spec.read(onMain, spec.path);
  const known = new Set(Object.values(before).flatMap((limits) => Object.keys(limits)));
  const after = spec.read(here, spec.path);
  const raises: Array<string> = [];
  if (spec.removalIsRaise) {
    const kept = new Set(Object.values(after).flatMap((limits) => Object.keys(limits)));
    for (const name of known) {
      if (!kept.has(name)) {
        raises.push(`${name}: removed here`);
      }
    }
  }
  for (const [group, limits] of Object.entries(after)) {
    const judged = spec.newEntriesPass
      ? Object.fromEntries(Object.entries(limits).filter(([name]) => known.has(name)))
      : limits;
    for (const raise of compareBaselines(before[group] ?? {}, judged, renames)) {
      raises.push(group === "" ? raise : `${group}, ${raise}`);
    }
  }
  return raises;
}

const SIGNED_RAISE = /^Baseline-raise:[ \t]*(\S+)[ \t]+\(signed by ([^)\s][^)]*)\):[ \t]*(\S.*)$/;

export interface SignedRaise {
  path: string;
  signer: string;
  reason: string;
}

/**
 * The `Baseline-raise: <file> (signed by <who>): <why>` lines in commit messages. The line records
 * who agreed; the check cannot know whether they did, so the reviewer reads it.
 */
export function signedRaises(commitMessages: string): Array<SignedRaise> {
  return commitMessages.split("\n").flatMap((line) => {
    const [, path, signer, reason] = SIGNED_RAISE.exec(line.trim()) ?? [];
    return path && signer && reason ? [{ path, signer, reason }] : [];
  });
}
