/**
 * Backend module-boundary law (BE-13; audit M22, architecture dimension). `apps/backend/src` has
 * three layers, and imports only point down:
 *
 * - the composition root (`main.ts`, `app.module.ts`, the two `platform.*.ts` files, the `jobs/retention-purge.ts` command, and `product/`, which lists what each feature
 *   gives the shared parts), which may import anything;
 * - domain modules (`src/modules/<name>/`), one Nest module each, which may import platform code
 *   and only the other domain modules listed for them in `MODULE_DEPENDENCIES`;
 * - platform code (everything else: auth, config, contract, entities, security, observability and
 *   so on), which never imports a domain module. Within it, `entities/` imports only `entities/`.
 *
 * `MODULE_DEPENDENCIES` is the domain graph. It must name every folder under `src/modules` and
 * stay acyclic. Adding an edge is a design decision: change it here, in review, on purpose.
 * Tests, `testing/` helpers and `__fixtures__/` are exempt (a spec may reach across to wire a
 * real dependency).
 *
 * Standalone: exit 0 passes. Run by scripts/check-backend-laws.ts in `check:laws`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const repoRoot = resolve(import.meta.dir, "../..");
export const BACKEND_SRC = "apps/backend/src";

/** Each domain module and the domain modules it may import. Keep it a DAG. */
export const MODULE_DEPENDENCIES: Readonly<Record<string, ReadonlyArray<string>>> = {
  snapshots: [],
  budget: ["plans"],
  plans: [],
  // The advert that brought each person to their account: imports no other module.
  adverts: [],
  tax: [],
  invoicing: ["tax"],
  // The caller's own WorkOS session (mobile sign-out, E12 S2b): identity is platform code.
  session: [],
  // Flump's own sign-in page (behind `OWN_SIGN_IN`): invites and the shared limits are platform code.
  "sign-in": [],
  banking: ["snapshots"],
  // privacy: commit and undo hold the person's household open (keepHouseholdOpen) before deleting
  // shared rows.
  imports: ["snapshots", "finance", "privacy"],
  finance: ["banking", "snapshots"],
  privacy: ["banking"],
  profile: ["banking", "privacy", "snapshots"],
  retirement: ["privacy"],
  // privacy: the user-data lock, the erased-account check and the one leave function (E34 C3).
  // exchange-rates: a day's public rates, for two people who use different currencies.
  household: ["exchange-rates", "privacy"],
  // What a person lets AI read (owner, 20 Dec 2026): read by every AI feature, imports nothing.
  "ai-data-access": [],
  // privacy: /mcp writes run as the token's user under the user-data write fence (finding F1).
  // ai-data-access: which data sets /mcp, the context pack and token minting may use.
  // business: list_business reads the owner's business through its access check and versions.
  agent: ["ai-data-access", "business", "finance", "imports", "privacy", "profile", "retirement"],
  // In-app AI questions: the figure pack is built from agent's one server-side picture assembler;
  // ai-data-access: each question needs its data set shared.
  ask: ["agent", "ai-data-access"],
  // Reading a receipt into an expense draft (behind the `receiptReading` flag): imports no other module.
  "receipt-reading": [],
  // privacy: Stripe webhook writes run under the shared user-data lock and erased-account check.
  billing: ["privacy"],
  // privacy: each legal change email is sent under the shared user-data lock and erased-account check.
  "legal-notices": ["privacy"],
  // Check-in reminder emails: imports' web origin for the links, privacy's user-data lock and
  // erased-account check on each send, snapshots' London calendar.
  "check-in-reminders": ["imports", "privacy", "snapshots"],
  // News and offers by email: imports' web origin for the confirm link, privacy's user-data lock and
  // erased-account check before a website sign-up joins an account.
  "news-emails": ["imports", "privacy"],
  "plus-emails": ["imports", "privacy"],
  // Split costs: plain group records; who may see a group is decided inside the module.
  "split-costs": [],
  // Business: a company's own costs, kept apart from the person's money, so of the other modules it
  // imports only privacy: the user-data lock, the erased-account check and the one leave function.
  business: ["privacy"],
  // The world's exchange rates by day: public figures, with nothing about a person.
  "exchange-rates": [],
  // GET /workspace: each list read by its own module's service inside one read-only transaction;
  // privacy: that transaction runs outside the user-data write fence, as the export's does.
  workspace: ["budget", "finance", "privacy", "profile", "tax"],
  // View-only access: one person's accounts and profile, read by their own modules' services;
  // privacy: the user-data lock, the erased-account check, and one read-only transaction that runs
  // outside the write fence, as the workspace's does.
  "view-access": ["finance", "privacy", "profile"],
};

const COMPOSITION_ROOT = new Set([
  "main.ts",
  "app.module.ts",
  "platform.data.ts",
  "platform.module.ts",
  "jobs/retention-purge.ts",
]);

export type Layer =
  | { kind: "root" }
  | { kind: "module"; name: string }
  | { kind: "platform"; area: string };

export interface BoundaryViolation {
  file: string;
  line: number;
  rule:
    | "platform-imports-module"
    | "platform-imports-root"
    | "undeclared-module-edge"
    | "entities-import"
    | "graph";
  text: string;
}

/** Layer of a path relative to `apps/backend/src`. */
export function layerOf(srcRelative: string): Layer {
  if (COMPOSITION_ROOT.has(srcRelative) || srcRelative.startsWith("product/")) {
    return { kind: "root" };
  }
  const parts = srcRelative.split("/");
  // The length checks keep each read in range; the `?? ""` fallbacks never apply.
  if (parts[0] === "modules" && parts.length > 2) {
    return { kind: "module", name: parts[1] ?? "" };
  }
  return { kind: "platform", area: parts.length > 1 ? (parts[0] ?? "") : "" };
}

/** Production source only: no specs, tests, `testing/` helpers or fixtures. */
export function isCoveredFile(srcRelative: string): boolean {
  if (!srcRelative.endsWith(".ts") || srcRelative.endsWith(".d.ts")) {
    return false;
  }
  if (/\.(spec|test)\.ts$/.test(srcRelative)) {
    return false;
  }
  if (/(^|\/)(testing|__fixtures__)\//.test(srcRelative)) {
    return false;
  }
  return true;
}

const Q = "[\"'`]";
/**
 * Specifiers of `import ... from`, `export ... from`, side-effect `import "x"`, dynamic
 * `import("x")`, `require("x")` and `import x = require("x")`, quoted with ', " or a backtick.
 */
const IMPORT_SPEC = new RegExp(
  [
    `\\b(?:import|export)\\b[^"'\`;]*?\\bfrom\\s*${Q}([^"'\`]+)${Q}`,
    `\\b(?:import|require)\\s*\\(\\s*${Q}([^"'\`]+)${Q}\\s*\\)`,
    `\\bimport\\s*${Q}([^"'\`]+)${Q}`,
  ].join("|"),
  "g",
);

/** Relative import specifiers in `source`, with their line numbers. */
export function relativeImports(source: string): Array<{ spec: string; line: number }> {
  const out: Array<{ spec: string; line: number }> = [];
  IMPORT_SPEC.lastIndex = 0;
  for (let m = IMPORT_SPEC.exec(source); m !== null; m = IMPORT_SPEC.exec(source)) {
    const spec = m[1] ?? m[2] ?? m[3];
    if (!spec?.startsWith(".")) {
      continue;
    }
    const at = m.index + m[0].indexOf(spec);
    out.push({ spec, line: source.slice(0, at).split("\n").length });
  }
  return out;
}

/** Checks one import edge between two `src`-relative paths. */
export function checkEdge(from: string, to: string): BoundaryViolation["rule"] | null {
  const a = layerOf(from);
  const b = layerOf(to);
  if (a.kind === "root") {
    return null;
  }
  if (a.kind === "platform") {
    if (b.kind === "module") {
      return "platform-imports-module";
    }
    if (b.kind === "root") {
      return "platform-imports-root";
    }
    if (a.area === "entities" && !(b.kind === "platform" && b.area === "entities")) {
      return "entities-import";
    }
    return null;
  }
  if (b.kind === "module" && b.name !== a.name) {
    return (MODULE_DEPENDENCIES[a.name] ?? []).includes(b.name) ? null : "undeclared-module-edge";
  }
  if (b.kind === "root") {
    return "undeclared-module-edge";
  }
  return null;
}

/** Problems with the declared graph itself: unknown names, missing folders, cycles. */
export function checkGraph(moduleDirs: ReadonlyArray<string>): Array<string> {
  const problems: Array<string> = [];
  const declared = new Set(Object.keys(MODULE_DEPENDENCIES));
  for (const dir of moduleDirs) {
    if (!declared.has(dir)) {
      problems.push(`src/modules/${dir} is not in MODULE_DEPENDENCIES`);
    }
  }
  for (const [name, deps] of Object.entries(MODULE_DEPENDENCIES)) {
    if (!moduleDirs.includes(name)) {
      problems.push(`MODULE_DEPENDENCIES names ${name}, which has no folder`);
    }
    for (const dep of deps) {
      if (!declared.has(dep)) {
        problems.push(`${name} depends on unknown module ${dep}`);
      }
    }
  }
  const state = new Map<string, "visiting" | "done">();
  const visit = (name: string, path: Array<string>): void => {
    if (state.get(name) === "done") {
      return;
    }
    if (state.get(name) === "visiting") {
      problems.push(`cycle: ${[...path.slice(path.indexOf(name)), name].join(" -> ")}`);
      return;
    }
    state.set(name, "visiting");
    for (const dep of MODULE_DEPENDENCIES[name] ?? []) {
      visit(dep, [...path, name]);
    }
    state.set(name, "done");
  };
  for (const name of declared) {
    visit(name, []);
  }
  return problems;
}

function resolveImport(fromAbs: string, spec: string): string | null {
  const base = resolve(dirname(fromAbs), spec.replace(/\.js$/, ""));
  for (const candidate of [`${base}.ts`, join(base, "index.ts"), base]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

function walk(dir: string): Array<string> {
  const out: Array<string> = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...walk(full));
    } else {
      out.push(full);
    }
  }
  return out;
}

export function scanBackend(root: string = repoRoot): Array<BoundaryViolation> {
  const srcAbs = resolve(root, BACKEND_SRC);
  const violations: Array<BoundaryViolation> = [];
  const modulesAbs = join(srcAbs, "modules");
  const moduleDirs = existsSync(modulesAbs)
    ? readdirSync(modulesAbs).filter((d) => statSync(join(modulesAbs, d)).isDirectory())
    : [];
  for (const problem of checkGraph(moduleDirs)) {
    violations.push({
      file: "scripts/backend-laws/check-module-boundaries.ts",
      line: 0,
      rule: "graph",
      text: problem,
    });
  }
  for (const full of walk(srcAbs)) {
    const from = relative(srcAbs, full);
    if (!isCoveredFile(from)) {
      continue;
    }
    const source = readFileSync(full, "utf8");
    for (const { spec, line } of relativeImports(source)) {
      const target = resolveImport(full, spec);
      if (!target || !target.startsWith(srcAbs)) {
        continue;
      }
      const rule = checkEdge(from, relative(srcAbs, target));
      if (rule) {
        violations.push({ file: `${BACKEND_SRC}/${from}`, line, rule, text: spec });
      }
    }
  }
  return violations;
}

if (import.meta.main) {
  const violations = scanBackend();
  if (violations.length) {
    console.error(`check-module-boundaries: ${violations.length} violation(s)`);
    for (const v of violations) {
      console.error(`  ${v.file}:${v.line} [${v.rule}] ${v.text}`);
    }
    console.error(
      "Platform code never imports src/modules; a domain module imports only the modules MODULE_DEPENDENCIES lists for it.",
    );
    process.exit(1);
  }
  console.log("check-module-boundaries: OK");
}
