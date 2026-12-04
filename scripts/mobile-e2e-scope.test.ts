import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { decideScope, diffArgs, jobText, legScope, scopeOrFailSafe } from "./mobile-e2e-scope";
import type { ScopeInput } from "./mobile-e2e-scope";

const pr = (changed: Array<string>, extra: Partial<ScopeInput> = {}): ScopeInput => ({
  event: "pull_request",
  changed,
  jobChanged: false,
  appLockChanged: false,
  ...extra,
});

describe("decideScope: which flows and themes the mobile e2e job runs", () => {
  test("push to main and the nightly schedule run every flow in light and dark", () => {
    for (const event of ["push", "schedule"]) {
      const scope = decideScope({ event, changed: [], jobChanged: false, appLockChanged: false });
      expect(scope).toMatchObject({ run: true, flows: "full", themes: "light dark" });
    }
  });

  test("a pull request that changes the app, its e2e files or the job's scripts runs every flow in light", () => {
    for (const file of [
      "apps/mobile/src/theme/index.ts",
      "apps/mobile/e2e/flows/sign-in.yaml",
      "apps/mobile/package.json",
      "scripts/android-apk-cache-key.ts",
      "scripts/mobile-e2e-scope.ts",
      "scripts/check-android-backup.ts",
      ".github/actions/bun-setup/action.yml",
      "package.json",
      "bunfig.toml",
      ".npmrc",
      ".node-version",
      "packages/ui/src/primitives/Illustration/Illustration.documents.ts",
      "packages/ui/src/assets/orbs/teal-dark.webp",
    ]) {
      expect(decideScope(pr(["docs/x.md", file]))).toEqual({
        run: true,
        flows: "full",
        themes: "light",
        reason: `${file} changed`,
      });
    }
  });

  test("a pull request that changes only shared packages runs the smoke set in light", () => {
    for (const file of [
      "packages/finance-engine/src/tax/income-tax.ts",
      "packages/api-contract/src/index.ts",
      "packages/api-client/src/index.ts",
      "packages/tokens/src/index.ts",
      "packages/format/src/index.ts",
      "packages/business-details/src/index.ts",
      "packages/typescript-config/base.json",
      "turbo.json",
    ]) {
      expect(decideScope(pr([file, "apps/web/app/root.tsx"]))).toMatchObject({
        run: true,
        flows: "smoke",
        themes: "light",
      });
    }
  });

  test("an app change wins over a shared-package change", () => {
    const scope = decideScope(pr(["packages/format/src/index.ts", "apps/mobile/app/index.tsx"]));
    expect(scope.flows).toBe("full");
  });

  test("this job's workflow or the app's lockfile set changing runs every flow in light", () => {
    const workflow = [".github/workflows/ci-pipeline.yml"];
    expect(decideScope(pr(workflow, { jobChanged: true }))).toMatchObject({ flows: "full" });
    expect(decideScope(pr(["bun.lock"], { appLockChanged: true }))).toMatchObject({
      flows: "full",
      themes: "light",
    });
  });

  test("other jobs' workflow edits, other lockfile changes and other packages run nothing", () => {
    for (const changed of [
      [".github/workflows/ci-pipeline.yml"],
      ["bun.lock"],
      ["packages/ui/src/Button/Button.tsx"],
      ["apps/web/app/root.tsx", "docs/audit/EPICS.md"],
      ["apps/mobile-old.md"],
      ["packages/ui/src/primitives/Illustration/Illustration.tsx"],
    ]) {
      expect(decideScope(pr(changed))).toEqual({
        run: false,
        flows: "none",
        themes: "light",
        reason: "nothing the app uses changed",
      });
    }
  });
});

describe("fail safe: a change that cannot be read runs every flow (owner, 4 December 2026)", () => {
  test("a pull request with no changed files runs every flow in light", () => {
    expect(decideScope(pr([]))).toMatchObject({ run: true, flows: "full", themes: "light" });
  });

  test("a pull request whose diff throws runs every flow in light", () => {
    const scope = scopeOrFailSafe("pull_request", () => {
      throw new Error("git merge-base origin/main HEAD failed: no merge base\nmore");
    });
    expect(scope).toEqual({
      run: true,
      flows: "full",
      themes: "light",
      reason:
        "the change could not be read (git merge-base origin/main HEAD failed: no merge base), so every flow runs",
    });
  });

  test("a readable pull request is decided as usual", () => {
    expect(scopeOrFailSafe("pull_request", () => pr(["apps/web/app/root.tsx"])).run).toBe(false);
    expect(scopeOrFailSafe("pull_request", () => pr(["apps/mobile/app/index.tsx"])).run).toBe(true);
  });

  test("push and manual runs never read the diff and run every flow in both themes", () => {
    for (const event of ["push", "workflow_dispatch"]) {
      const scope = scopeOrFailSafe(event, () => {
        throw new Error("must not be called");
      });
      expect(scope).toMatchObject({ run: true, flows: "full", themes: "light dark" });
    }
  });
});

const repoRoot = resolve(import.meta.dir, "..");
const mobileRoot = join(repoRoot, "apps/mobile");
const skipDirs = new Set(["node_modules", "dist", ".expo"]);
// Only the app's own generated native folders; a source folder named ios or android is scanned.
const nativeDirs = new Set([join(mobileRoot, "android"), join(mobileRoot, "ios")]);
const sourceFiles = (dir: string): Array<string> =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return skipDirs.has(entry.name) || nativeDirs.has(path) ? [] : sourceFiles(path);
    }
    return /\.(ts|tsx|js|jsx|mjs|cjs|json)$/.test(entry.name) ? [path] : [];
  });

describe("every file outside the app that its bundle reads runs the flows", () => {
  // Test files run in the mobile checks job, not on the emulator; the e2e harness is a unit test.
  const shipped = sourceFiles(mobileRoot).filter(
    (file) => !/\.(test|harness)\.tsx?$/.test(file) && !file.endsWith("jest.config.js"),
  );
  const outside = shipped.flatMap((file) =>
    [...readFileSync(file, "utf8").matchAll(/["'`](\.\.?\/[^"'`\s]+)/g)].flatMap(([, ref]) => {
      const path = relative(repoRoot, resolve(dirname(file), ref ?? ""));
      return path.startsWith("apps/mobile/") ? [] : [path];
    }),
  );

  test("finds the paths the app reads from packages/ui", () => {
    expect(outside).toContain("packages/ui/src/primitives/Illustration/Illustration.documents.ts");
    expect(outside.some((path) => path.startsWith("packages/ui/src/assets/orbs/"))).toBe(true);
  });

  test("each of them makes a pull request run the flows", () => {
    for (const path of new Set(outside)) {
      expect({ path, run: decideScope(pr([path])).run }).toEqual({ path, run: true });
    }
  });
});

describe("legScope: what one theme's leg of the job runs", () => {
  test("on main and nightly, each leg runs every flow in its own theme", () => {
    const scope = decideScope({
      event: "push",
      changed: [],
      jobChanged: false,
      appLockChanged: false,
    });
    expect(legScope(scope, "light")).toEqual({ ...scope, themes: "light" });
    expect(legScope(scope, "dark")).toEqual({ ...scope, themes: "dark" });
  });

  test("on a pull request the light leg runs what the change needs and the dark leg nothing", () => {
    const scope = decideScope(pr(["apps/mobile/app/index.tsx"]));
    expect(legScope(scope, "light")).toEqual(scope);
    expect(legScope(scope, "dark")).toEqual({
      run: false,
      flows: "none",
      themes: "dark",
      reason: "dark runs on pushes to main and nightly only",
    });
  });

  test("a leg never runs when the change needs nothing", () => {
    const scope = decideScope(pr(["docs/x.md"]));
    expect(legScope(scope, "light")).toEqual(scope);
    expect(legScope(scope, "dark").run).toBe(false);
  });
});

const workflow = (header: string, mine: string, other: string) =>
  `name: CI\non:\n  ${header}\njobs:\n  lint:\n    runs-on: ${other}\n  mobile-e2e-android:\n    runs-on: ${mine}\n  mobile-e2e-android-result:\n    needs: ${mine}\n  docker-build:\n    runs-on: ${other}\n`;

describe("jobText: the part of the workflow this job depends on", () => {
  test("changes with this job's block or the workflow header", () => {
    const base = jobText(workflow("push", "a", "a"));
    expect(jobText(workflow("push", "b", "a"))).not.toBe(base);
    expect(jobText(workflow("pull_request", "a", "a"))).not.toBe(base);
  });

  test("takes in the result job that follows it", () => {
    expect(jobText(workflow("push", "a", "a"))).toContain("mobile-e2e-android-result:");
  });

  test("ignores other jobs", () => {
    expect(jobText(workflow("push", "a", "b"))).toBe(jobText(workflow("push", "a", "a")));
  });

  test("a workflow without the job is compared whole", () => {
    expect(jobText("name: CI\njobs:\n  lint:\n")).toBe("name: CI\njobs:\n  lint:\n");
  });
});

describe("renames: moving a file out of a watched path runs the flows", () => {
  test("the diff lists both paths of a rename", () => {
    expect(diffArgs("abc")).toEqual(["diff", "--name-only", "--no-renames", "abc...HEAD"]);
  });

  test("a rename out of a watched path, read with that diff, runs every flow", () => {
    const repo = mkdtempSync(join(tmpdir(), "mobile-e2e-scope-"));
    const run = (...args: Array<string>) => {
      const out = spawnSync(
        "git",
        ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@t", ...args],
        {
          encoding: "utf8",
        },
      );
      if (out.status !== 0) {
        throw new Error(out.stderr);
      }
      return out.stdout;
    };
    try {
      run("init", "-q");
      const from = "packages/ui/src/assets/orbs/teal-dark.webp";
      mkdirSync(join(repo, dirname(from)), { recursive: true });
      writeFileSync(join(repo, from), "the same bytes either side of the move\n".repeat(20));
      run("add", "-A");
      run("commit", "-q", "-m", "base");
      const base = run("rev-parse", "HEAD").trim();
      mkdirSync(join(repo, "docs"));
      run("mv", from, "docs/teal-dark.webp");
      run("commit", "-q", "-m", "move");
      const changed = run(...diffArgs(base))
        .split("\n")
        .filter(Boolean);
      expect(changed.sort()).toEqual(["docs/teal-dark.webp", from]);
      expect(decideScope(pr(changed))).toMatchObject({ run: true, flows: "full" });
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });
});
