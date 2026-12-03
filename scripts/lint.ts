/**
 * `bun run lint`: builds what the lint's type check reads (scripts/lib/typed-packages.ts), then
 * runs `vp check` with the given arguments and exits with its status. A failed pre-build exits 2
 * without linting, so it can never pass.
 *
 *   bun scripts/lint.ts            the whole repo, as CI's Lint job runs it
 *   bun scripts/lint.ts <args>     passed through to `vp check`
 */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { buildTypedPackages, insideTurboTask, LINT_PREBUILD } from "./lib/typed-packages";
import type { PrebuildOutcome, StepResult } from "./lib/typed-packages";

export interface LintSteps {
  prebuild: () => PrebuildOutcome;
  check: (args: ReadonlyArray<string>) => StepResult;
}

/** The exit code: the pre-build's failure (2), else `vp check`'s status (1 if it had none). */
export function lint(args: ReadonlyArray<string>, steps: LintSteps): number {
  const prebuilt = steps.prebuild();
  if (!prebuilt.ok) {
    console.error(`lint: the ${prebuilt.failed} step before the type check failed`);
    return 2;
  }
  const checked = steps.check(args);
  if (checked.error !== undefined || checked.signal !== null) {
    console.error(`lint: vp check did not run (${checked.error?.message ?? checked.signal})`);
    return 2;
  }
  return checked.status ?? 1;
}

if (import.meta.main) {
  const repoRoot = resolve(import.meta.dir, "..");
  const vp = resolve(repoRoot, "node_modules/.bin/vp");
  process.exit(
    lint(process.argv.slice(2), {
      // Inside `turbo run lint` each package would start its own Turbo run; there the outer run
      // owns the builds.
      prebuild: () =>
        insideTurboTask() ? { ok: true } : buildTypedPackages(repoRoot, LINT_PREBUILD),
      // In the caller's folder, as `vp check` ran from a package script before.
      check: (args) => spawnSync(vp, ["check", ...args], { stdio: "inherit" }),
    }),
  );
}
