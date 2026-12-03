/**
 * Builds what the lint's type information reads before Oxlint runs. Workspace packages that a
 * consumer resolves through their built types (`"types": "./dist/..."`) and the generated route
 * declarations are missing in a fresh clone; without them the type check reports every import from
 * them as unresolved, and the type-aware rules see `any`. Turbo caches both steps, so a second run
 * costs little.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/** What a run of one step returned, as `spawnSync` reports it. */
export interface StepResult {
  status: number | null;
  signal: NodeJS.Signals | null;
  error?: Error;
}

export type RunStep = (command: string, args: ReadonlyArray<string>, cwd: string) => StepResult;

/** The steps, in order: the packages' builds, then the typegen tasks. */
export interface PrebuildPlan {
  packages: ReadonlyArray<string>;
  typegen: ReadonlyArray<string>;
}

export type PrebuildOutcome = { ok: true } | { ok: false; failed: "build" | "typegen" };

const runWithTurbo: RunStep = (command, args, cwd) =>
  spawnSync(command, [...args], { cwd, stdio: "inherit" });

const filters = (names: ReadonlyArray<string>) => names.map((name) => `--filter=${name}`);

const succeeded = (result: StepResult) =>
  result.error === undefined && result.signal === null && result.status === 0;

/**
 * Runs the plan with Turbo. A step that fails, is killed or cannot start stops the run and is
 * named in the outcome; nothing after it runs.
 */
export function buildTypedPackages(
  repoRoot: string,
  plan: PrebuildPlan,
  run: RunStep = runWithTurbo,
): PrebuildOutcome {
  if (plan.packages.length > 0) {
    const built = run(
      "bunx",
      ["turbo", "run", "build", ...filters(plan.packages), "--output-logs=errors-only"],
      repoRoot,
    );
    if (!succeeded(built)) {
      return { ok: false, failed: "build" };
    }
  }
  if (plan.typegen.length > 0) {
    const generated = run(
      "bunx",
      ["turbo", "run", "typegen", ...filters(plan.typegen), "--output-logs=errors-only"],
      repoRoot,
    );
    if (!succeeded(generated)) {
      return { ok: false, failed: "typegen" };
    }
  }
  return { ok: true };
}

/** Every workspace package typed from `dist`, at the top level or under `exports`. */
export function packagesTypedFromDist(repoRoot: string): Array<string> {
  return readdirSync(resolve(repoRoot, "packages")).flatMap((dir) => {
    const path = resolve(repoRoot, "packages", dir, "package.json");
    if (!existsSync(path)) {
      return [];
    }
    const text = readFileSync(path, "utf8");
    const parsed: unknown = JSON.parse(text);
    const name =
      typeof parsed === "object" && parsed !== null && "name" in parsed ? parsed.name : undefined;
    return typeof name === "string" && /"types":\s*"\.\/dist\//.test(text) ? [name] : [];
  });
}

/**
 * What the lint's type check cannot resolve in a fresh clone: the packages no consumer maps to
 * source through tsconfig `paths`, and the apps whose route types are generated. A package added
 * here later shows up as "Cannot find module" in a fresh clone's `bun run lint`.
 */
export const LINT_PREBUILD: PrebuildPlan = {
  packages: ["@flump/tokens", "@flump/format"],
  typegen: ["@flump/mobile", "@flump/web"],
};
