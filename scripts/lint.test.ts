import { describe, expect, test } from "bun:test";
import {
  buildTypedPackages,
  insideTurboTask,
  LINT_PREBUILD,
  prebuildIfMissing,
} from "./lib/typed-packages";
import type { RunStep, StepResult } from "./lib/typed-packages";
import { lint } from "./lint";
import type { LintSteps } from "./lint";

const exited = (status: number | null, signal: NodeJS.Signals | null = null): StepResult => ({
  status,
  signal,
});

/** Steps that record what ran; the check returns `checkResult`. */
function steps(prebuildOk: boolean, checkResult: StepResult) {
  const ran: Array<string> = [];
  const checked: Array<ReadonlyArray<string>> = [];
  const fake: LintSteps = {
    prebuild: () => {
      ran.push("prebuild");
      return prebuildOk ? { ok: true } : { ok: false, failed: "build" };
    },
    check: (args) => {
      ran.push("check");
      checked.push(args);
      return checkResult;
    },
  };
  return { fake, ran, checked };
}

describe("lint", () => {
  test("passes with vp check's status after the pre-build, arguments passed through", () => {
    const { fake, ran, checked } = steps(true, exited(0));
    expect(lint(["apps/mobile", "--fix"], fake)).toBe(0);
    expect(ran).toEqual(["prebuild", "check"]);
    expect(checked).toEqual([["apps/mobile", "--fix"]]);
  });

  test("fails with vp check's status when the check fails", () => {
    expect(lint([], steps(true, exited(1)).fake)).toBe(1);
    expect(lint([], steps(true, exited(3)).fake)).toBe(3);
  });

  test("fails when vp check is killed or cannot start", () => {
    expect(lint([], steps(true, exited(null, "SIGKILL")).fake)).toBe(2);
    const missing = { ...exited(null), error: new Error("ENOENT") };
    expect(lint([], steps(true, missing).fake)).toBe(2);
  });

  test("a failed pre-build fails and never runs the check", () => {
    const { fake, ran } = steps(false, exited(0));
    expect(lint([], fake)).toBe(2);
    expect(ran).toEqual(["prebuild"]);
  });
});

/** A runner that fails the step whose turbo task is `failing`. */
function runner(failing: string | null, how: StepResult = exited(1)) {
  const calls: Array<Array<string>> = [];
  const run: RunStep = (command, args) => {
    calls.push([command, ...args]);
    return args[2] === failing ? how : exited(0);
  };
  return { run, calls };
}

describe("buildTypedPackages", () => {
  test("builds the named packages, then their typegen, with Turbo", () => {
    const { run, calls } = runner(null);
    expect(buildTypedPackages("/repo", LINT_PREBUILD, run)).toEqual({ ok: true });
    expect(calls).toEqual([
      [
        "bunx",
        "turbo",
        "run",
        "build",
        "--filter=@flump/tokens",
        "--filter=@flump/format",
        "--filter=@flump/icons",
        "--filter=@flump/product",
        "--output-logs=errors-only",
      ],
      [
        "bunx",
        "turbo",
        "run",
        "typegen",
        "--filter=@flump/mobile",
        "--filter=@flump/web",
        "--output-logs=errors-only",
      ],
    ]);
  });

  test("a failed build stops before typegen", () => {
    const { run, calls } = runner("build");
    expect(buildTypedPackages("/repo", LINT_PREBUILD, run)).toEqual({ ok: false, failed: "build" });
    expect(calls).toHaveLength(1);
  });

  test("a failed, killed or unstartable typegen fails", () => {
    expect(buildTypedPackages("/repo", LINT_PREBUILD, runner("typegen").run)).toEqual({
      ok: false,
      failed: "typegen",
    });
    const killed = runner("typegen", exited(null, "SIGTERM")).run;
    expect(buildTypedPackages("/repo", LINT_PREBUILD, killed).ok).toBe(false);
    const missing = runner("build", { ...exited(null), error: new Error("ENOENT") }).run;
    expect(buildTypedPackages("/repo", LINT_PREBUILD, missing).ok).toBe(false);
  });
});

/** Every pre-build output there except web's route types. */
const missingWeb = (path: string) => !path.includes(".react-router");

describe("prebuildIfMissing", () => {
  const ok = { ok: true } as const;
  const failed = { ok: false, failed: "build" } as const;

  test("skips the pre-build when every output is there", () => {
    let built = 0;
    const build = () => {
      built += 1;
      return failed;
    };
    expect(prebuildIfMissing("/repo", build, () => true)).toEqual(ok);
    expect(built).toBe(0);
  });

  test("runs it when an output is missing, and passes its failure on", () => {
    expect(prebuildIfMissing("/repo", () => ok, missingWeb)).toEqual(ok);
    expect(prebuildIfMissing("/repo", () => failed, missingWeb)).toEqual(failed);
  });
});

test("insideTurboTask reads Turbo's task hash", () => {
  expect(insideTurboTask({ TURBO_HASH: "abc" })).toBe(true);
  expect(insideTurboTask({})).toBe(false);
});
