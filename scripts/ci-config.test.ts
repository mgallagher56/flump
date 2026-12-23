import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { IP_RATE_LIMIT } from "../apps/backend/src/security/rate-limit.decorator";
import { RateLimitStore } from "../apps/backend/src/security/rate-limit.store";
import {
  CLIENT_IP_HEADER,
  CLIENT_IP_KEY_ENV,
  CLIENT_IP_SIG_HEADER,
  resolveClientIpHmacKey,
  signClientIp,
  verifiedClientIp,
} from "../apps/backend/src/security/signed-client-ip";
import smokeConfig, { SOLO_SPECS } from "../apps/e2e/playwright.config";
import {
  MAX_QUARANTINED,
  QUARANTINE,
  quarantinePattern,
  quarantineProblems,
  quarantineSummary,
} from "../apps/e2e/quarantine";
import { webServers } from "../apps/e2e/support/servers";
import { isolatedPath } from "./lib/fake-bin";

const repoRoot = resolve(import.meta.dir, "..");

function readJson(file: string) {
  return JSON.parse(readFileSync(resolve(repoRoot, file), "utf8"));
}

interface TurboConfig {
  tasks: Record<string, { inputs?: Array<string> }>;
}

function isTurboConfig(value: unknown): value is TurboConfig {
  return typeof value === "object" && value !== null && "tasks" in value;
}

/** The files a workspace's turbo.json (JSON with comments) declares for a task. */
function turboInputs(workspace: string, task: string): Array<string> {
  const file = `${workspace}/turbo.json`;
  const config = Bun.JSONC.parse(readFileSync(resolve(repoRoot, file), "utf8"));
  if (!isTurboConfig(config)) {
    throw new Error(`${file} has no tasks`);
  }
  return config.tasks[task]?.inputs ?? [];
}

describe("lint configuration", () => {
  test("root lint script never writes", () => {
    const { scripts } = readJson("package.json");
    expect(scripts.lint).not.toMatch(/--write|--apply/);
    expect(scripts.lint).toBe("bun scripts/lint.ts");
  });

  test("a local fixing script is available", () => {
    const { scripts } = readJson("package.json");
    expect(scripts["lint:fix"]).toBe("bun scripts/lint-fix.ts");
  });

  test("the formatter excludes release-please changelogs", () => {
    const config = readFileSync(resolve(repoRoot, "vite.config.ts"), "utf8");
    expect(config).toContain('"**/CHANGELOG.md"');
  });
});

describe("coverage configuration", () => {
  const workspaces = [
    "apps/backend",
    "apps/marketing",
    "packages/banking",
    "packages/finance-engine",
    "packages/mcp",
    "packages/tokens",
    "packages/ui",
  ];

  for (const ws of workspaces) {
    test(`${ws} declares an explicit v8 coverage include list`, () => {
      const file = ["vitest.config.ts", "vitest.config.mts"]
        .map((name) => resolve(repoRoot, ws, name))
        .find((path) => existsSync(path));
      expect(file).toBeDefined();
      const source = readFileSync(file ?? "", "utf8");
      expect(source).toMatch(/provider:\s*"v8"/);
      expect(source).toMatch(/coverage:\s*\{[\s\S]*include:/);
      expect(source).toMatch(/json-summary/);
    });
  }

  test("coverage output is gitignored", () => {
    const ignore = readFileSync(resolve(repoRoot, ".gitignore"), "utf8");
    expect(ignore.split("\n")).toContain("coverage/");
  });

  test("no coverage output is tracked by git", () => {
    const tracked = execFileSync("git", ["ls-files"], {
      cwd: repoRoot,
      encoding: "utf8",
    })
      .split("\n")
      .filter((path) => /(^|\/)coverage\//.test(path));
    expect(tracked).toEqual([]);
  });
});

describe("launch-readiness checklist (E24-T10)", () => {
  test("CI runs the advisory report and the root script exists", () => {
    const { scripts } = readJson("package.json");
    expect(scripts["check:launch"]).toBe("bun scripts/check-launch-readiness.ts");
    const ci = readFileSync(resolve(repoRoot, ".github/workflows/ci-pipeline.yml"), "utf8");
    expect(ci).toContain("bun run check:launch");
    expect(ci).toContain("--markdown");
    const step = ci.slice(ci.indexOf("Launch-readiness report"));
    expect(step.slice(0, step.indexOf("Test repo scripts"))).toContain("continue-on-error: true");
  });
});

describe("retention command smoke (BE-15, N8)", () => {
  test("the Docker job runs the retention cron's own command inside the built backend image", () => {
    const ci = readFileSync(resolve(repoRoot, ".github/workflows/ci-pipeline.yml"), "utf8");
    const job = ci.slice(ci.indexOf("  docker-build:"));
    const step = job.slice(job.indexOf("Backend retention command smoke"));
    const body = step.slice(0, step.indexOf("- name:", 1));
    const { deploy } = readJson("apps/backend/retention.railway.json");
    expect(deploy.startCommand).toBe("bun dist/jobs/retention-purge.js");
    expect(body).toContain(`flump-backend-ci ${deploy.startCommand}`);
    // It needs the boot smoke's migrated database, so it comes after it in the same job.
    expect(job.indexOf("Backend container boot smoke")).toBeLessThan(
      job.indexOf("Backend retention command smoke"),
    );
    expect(body).not.toContain("RETENTION_HEARTBEAT_URL");
  });
});

describe("tax-year calendar guard (E22)", () => {
  test("CI runs the guard and the root script exists", () => {
    const { scripts } = readJson("package.json");
    expect(scripts["check:tax-calendar"]).toBe("bun scripts/check-tax-year-calendar.ts");
    const ci = readFileSync(resolve(repoRoot, ".github/workflows/ci-pipeline.yml"), "utf8");
    expect(ci).toContain("bun run check:tax-calendar");
  });
});

// BE-01 (H11, L8, L10): the merge gate. GitHub matches required checks by the job's rendered
// name, so the list in .github/required-checks.json must match the workflows exactly.
type Job = {
  name?: string;
  if?: string;
  needs?: string | Array<string>;
  permissions?: unknown;
  environment?: unknown;
  outputs?: Record<string, string>;
  steps?: Array<{
    id?: string;
    if?: string;
    run?: string;
    env?: Record<string, string>;
    with?: { name?: string };
  }>;
  "timeout-minutes"?: number;
  "continue-on-error"?: unknown;
  strategy?: { matrix?: { include?: Array<Record<string, unknown>>; specs?: unknown } };
};
type Workflow = { on: Record<string, unknown>; jobs: Record<string, Job> };

function readWorkflow(file: string): Workflow {
  return Bun.YAML.parse(
    readFileSync(resolve(repoRoot, ".github/workflows", file), "utf8"),
  ) as Workflow;
}

/** Rendered check names for a job: one per matrix include entry, else the plain name. */
function renderedNames(id: string, job: Job): Array<string> {
  const name = job.name ?? id;
  const include = job.strategy?.matrix?.include;
  if (!include || !name.includes("${{")) {
    return [name];
  }
  return include.map((entry) =>
    name.replaceAll(/\$\{\{\s*matrix\.(\w+)\s*\}\}/g, (_, key: string) => String(entry[key])),
  );
}

/** Runs .github/scripts/e2e-needed.sh on these changed paths and returns its run=… line. */
function e2eNeeded(paths: Array<string>): string {
  return execFileSync("bash", [resolve(repoRoot, ".github/scripts/e2e-needed.sh")], {
    input: paths.join("\n"),
    encoding: "utf8",
  }).trim();
}

/** Evaluates a job `if:` for a pull_request event. Only the shapes these workflows use. */
function runsOnPullRequest(condition: string | undefined): boolean {
  if (!condition) {
    return true;
  }
  const js = condition
    .replaceAll(/\$\{\{|\}\}/g, "")
    .replaceAll("always()", "true")
    .replaceAll("!cancelled()", "true")
    .replaceAll("github.event_name", "'pull_request'")
    // A pull_request event has no schedule; a cron string is compared only inside quotes.
    .replaceAll("github.event.schedule", "''")
    // The already-tested job runs on a push and the release PR only, so its outputs are empty here.
    .replaceAll(/needs\.already-tested\.outputs\.\w+/g, "''")
    .replaceAll(/'[\d *]+'/g, "'cron'");
  if (!/^[\s'a-z_!=|&()]+$/.test(js)) {
    throw new Error(`unsupported if: ${condition}`);
  }
  return Boolean(new Function(`return (${js});`)());
}

function runStep(
  script: string | undefined,
  fakes: Record<string, string>,
  env: Record<string, string>,
) {
  const dir = mkdtempSync(join(tmpdir(), "ci-step-"));
  try {
    const result = Bun.spawnSync(["bash", "-e", "-c", script ?? "exit 99"], {
      cwd: dir,
      env: {
        PATH: isolatedPath(dir, { fakes, tools: ["jq"] }),
        GITHUB_STEP_SUMMARY: join(dir, "summary"),
        ...env,
      },
    });
    return { code: result.exitCode, output: result.stdout.toString() };
  } finally {
    rmSync(dir, { recursive: true });
  }
}

describe("merge gate (BE-01)", () => {
  const required = readJson(".github/required-checks.json") as {
    strict: boolean;
    enforceAdmins: boolean;
    checks: Array<{ name: string; workflow: string; job: string }>;
  };

  test("branch protection settings are strict and enforced for admins", () => {
    expect(required.strict).toBe(true);
    expect(required.enforceAdmins).toBe(true);
  });

  test("every required check is a real job name that runs on pull requests and can fail", () => {
    for (const check of required.checks) {
      const wf = readWorkflow(check.workflow);
      expect(Object.keys(wf.on)).toContain("pull_request");
      const job = wf.jobs[check.job];
      expect(job).toBeDefined();
      if (job === undefined) {
        throw new Error(`no job ${check.job}`); // unreachable: the expect above has failed
      }
      expect(renderedNames(check.job, job)).toContain(check.name);
      expect(runsOnPullRequest(job.if)).toBe(true);
      expect(job["continue-on-error"]).toBeUndefined();
    }
  });

  test("every required check reports on every pull request and again on each push", () => {
    for (const check of required.checks) {
      const pr = readWorkflow(check.workflow).on.pull_request as
        | { paths?: unknown; "paths-ignore"?: unknown; types?: Array<string> }
        | null
        | undefined;
      expect(pr?.paths).toBeUndefined();
      expect(pr?.["paths-ignore"]).toBeUndefined();
      // With no types listed, GitHub runs on opened, reopened and synchronize (a new push).
      expect(pr?.types ?? ["synchronize"]).toContain("synchronize");
    }
  });

  test("the list covers the gates the audit named", () => {
    const names = required.checks.map((c) => c.name);
    for (const gate of [
      "🎭 E2E smoke",
      "🐳 Docker images",
      "🛡️ Dependency audit",
      "🔑 Secret scan (gitleaks)",
      "🧰 Ops script tests",
      "♿ Storybook a11y (light)",
      "♿ Storybook a11y (dark)",
      "🔎 SAST (Semgrep CE)",
      "🖼️ Story screenshots",
      "📝 PR description",
      "🗂️ Migration clash",
      "📐 Repo rules",
    ]) {
      expect(names).toContain(gate);
    }
    expect(new Set(names).size).toBe(names.length);
  });

  // PR 991 (coordinator, 1 Dec 2026): E2E smoke runs as shards by spec file (three since 4 Dec 2026)
  // and reports through the job that keeps the required name. It must run even when a shard fails
  // or is cancelled, and pass only when every shard succeeded: a skipped or cancelled shard is not
  // a pass.
  test("the E2E smoke aggregate needs every shard, always runs and passes only on success", () => {
    const ci = readWorkflow("ci-pipeline.yml");
    const job = ci.jobs["e2e-smoke"] as Job;
    expect(job.name).toBe("🎭 E2E smoke");
    expect(job.needs).toEqual(["already-tested", "e2e-smoke-shard"]);
    expect(job.if).toContain("always()");
    const [check] = (job.steps ?? []) as Array<{ env?: Record<string, string>; run?: string }>;
    expect(check?.env?.SHARDS).toBe("${{ needs.e2e-smoke-shard.result }}");
    expect(check?.run).toContain('test "$SHARDS" = "success"');
    const shard = ci.jobs["e2e-smoke-shard"] as Job & {
      steps?: Array<{ env?: Record<string, string> }>;
    };
    expect(shard.strategy?.matrix?.specs).toEqual(["home", "marketing", "rest"]);
    // A spec named in SOLO_SPECS is left out of rest, so it must have its own matrix leg or it runs nowhere.
    expect(shard.strategy?.matrix?.specs).toEqual([...Object.keys(SOLO_SPECS), "rest"]);
    expect(shard.steps?.some((step) => step.env?.E2E_SPECS === "${{ matrix.specs }}")).toBe(true);
  });

  // 22 Dec 2026: a push to main skips the jobs a green PR run already did on the same files. A
  // job that waits for already-tested must still run when that job is skipped (every PR), fails
  // or prints anything but true, and the PR run must record the tree it tested.
  test("only a push whose exact tree a PR run passed, or the release PR, skips jobs", () => {
    const { jobs } = readWorkflow("ci-pipeline.yml");
    const gate = jobs["already-tested"];
    // On a pull request it runs for release-please's own branch only.
    expect(gate?.if).toBe(
      "github.event_name == 'push' || (github.event_name == 'pull_request' && github.head_ref == 'release-please--branches--main' && github.event.pull_request.head.repo.full_name == github.repository)",
    );
    // A fault in the gate must not turn main red once everything has run and passed.
    expect(gate?.["continue-on-error"]).toBe(true);
    expect(gate?.outputs).toEqual({
      tested: "${{ steps.tree.outputs.tested || steps.release.outputs.tested }}",
      e2e: "${{ steps.tree.outputs.e2e || steps.release.outputs.e2e }}",
      stories: "${{ steps.tree.outputs.stories || steps.release.outputs.stories }}",
      mobile: "${{ steps.tree.outputs.mobile || steps.release.outputs.mobile }}",
    });
    expect(gate?.steps?.find((step) => step.id === "tree")?.run).toBe(
      'bash .github/scripts/already-tested.sh | tee -a "$GITHUB_OUTPUT"',
    );
    expect(gate?.steps?.find((step) => step.id === "tree")?.if).toBe("github.event_name == 'push'");
    expect(gate?.steps?.find((step) => step.id === "release")?.if).toBe(
      "github.event_name == 'pull_request'",
    );
    expect(gate?.steps?.find((step) => step.id === "release")?.run).toBe(
      'bash .github/scripts/release-only.sh | tee -a "$GITHUB_OUTPUT"',
    );
    // A skipped matrix job never reports its required names, and lint is
    // the cheap check that bun.lock installs, so both run on every pull request, the release one included.
    for (const id of ["lint", "storybook-a11y"]) {
      expect(jobs[id]?.if, id).toContain(
        "(github.event_name == 'pull_request' || needs.already-tested.outputs.tested != 'true')",
      );
    }

    const skippedBy: Record<string, string> = {};
    for (const [id, job] of Object.entries(jobs)) {
      const output = job.if?.match(
        /(?:&&|\|\|) needs\.already-tested\.outputs\.(\w+) != 'true'\)? \}\}$/,
      )?.[1];
      if (output) {
        expect(job.if, id).toMatch(/!cancelled\(\)|always\(\)/);
        expect(job.needs, id).toContain("already-tested");
        skippedBy[id] = output;
      }
    }
    // The dependency audit is not here: a new advisory can land without a code change.
    expect(skippedBy).toEqual({
      build: "tested",
      lint: "tested",
      "ops-scripts": "tested",
      "storybook-a11y": "tested",
      vitest: "tested",
      "vitest-shard": "tested",
      "e2e-smoke": "e2e",
      "e2e-smoke-shard": "e2e",
      "story-screenshots": "stories",
      "mobile-checks": "mobile",
    });
  });

  // The release PR skips main's suites, so its tick must carry main's own result (22 Dec 2026).
  test("the release PR is marked with main's result, from every job a push runs", () => {
    const { jobs } = readWorkflow("ci-pipeline.yml");
    const marker = jobs["main-result"];
    const onPush = Object.keys(jobs).filter(
      (id) =>
        id !== "main-result" && !jobs[id]?.if?.startsWith("github.event_name == 'pull_request'"),
    );
    expect([marker?.needs ?? []].flat().sort()).toEqual(onPush.sort());
    expect(marker?.if).toBe("${{ always() && github.event_name == 'push' }}");
    expect(marker?.["continue-on-error"]).toBe(true);
    const last = marker?.steps?.at(-1);
    expect(last?.run).toBe("bash .github/scripts/release-ready.sh end");
    expect(last?.env).toMatchObject({
      SHA: "${{ github.sha }}",
      RESULTS: "${{ toJson(needs.*.result) }}",
    });
    expect(jobs["already-tested"]?.steps?.map((step) => step.run)).toContain(
      "bash .github/scripts/release-ready.sh start",
    );
    expect(jobs["release-ready"]?.steps?.at(-1)?.run).toBe(
      "bash .github/scripts/release-ready.sh rewrite",
    );
    expect(jobs["release-ready"]?.if).toBe(
      "github.event_name == 'pull_request' && github.head_ref == 'release-please--branches--main' && github.event.pull_request.head.repo.full_name == github.repository",
    );
    expect(jobs["release-ready"]?.["continue-on-error"]).toBeUndefined();
  });

  // A job that passes a PR without running (its diff cannot reach the suite) must not count as
  // tested after the merge, so it uploads its marker only after the suite really ran.
  test("the PR run records its tree, and each path-filtered suite records that it ran", () => {
    const { jobs } = readWorkflow("ci-pipeline.yml");
    const record = jobs.build?.steps?.find((step) =>
      step.run?.includes("git rev-parse 'HEAD^{tree}'"),
    );
    expect(record?.if).toBe("github.event_name == 'pull_request'");
    const uploads = jobs.build?.steps?.map((step) => step.with?.name);
    expect(uploads).toContain("tested-tree-${{ steps.tree.outputs.sha }}");

    for (const [id, suite] of [
      ["e2e-smoke-shard", "e2e"],
      ["story-screenshots", "stories"],
      ["mobile-checks", "mobile"],
    ] as const) {
      const marker = jobs[id]?.steps?.find((step) => step.with?.name === `tested-suite-${suite}`);
      expect(marker?.if, id).toContain("steps.changed.outputs.run == 'true'");
      expect(marker?.if, id).not.toMatch(/always|cancelled|failure/);
    }
  });

  // Owner, 4 Dec 2026: a PR that touches only what the smoke suite cannot reach skips the shards'
  // steps. The skip must be narrow: anything else, an empty diff and every push to main run.
  test("the E2E shards skip only when every changed path is out of the suite's reach", () => {
    for (const paths of [
      ["docs/testing/test-speed-baseline.md"],
      ["apps/mobile/src/App.tsx", "README.md"],
      ["scripts/check-copy.ts", ".github/workflows/backup.yml"],
    ]) {
      expect(e2eNeeded(paths)).toBe("run=false");
    }
    for (const paths of [
      [],
      ["docs/brand/BRAND-BOOK.html"],
      ["scripts/check-launch-placeholders.ts"],
      ["scripts/lib/launch-placeholders.ts"],
      [".github/workflows/ci-pipeline.yml"],
      [".github/scripts/install-chromium.sh"],
      ["apps/web/README.md"],
      ["bun.lock"],
      ["docs/a.md", "apps/e2e/tests/api-proxy.spec.ts"],
    ]) {
      expect(e2eNeeded(paths)).toBe("run=true");
    }
    // Longer than a pipe holds: a grep that stops early once failed the one writing to it, and a PR
    // of 238 files (1532) skipped the suite.
    const many = Array.from({ length: 4000 }, (_, i) => `apps/web/app/features/area/Part${i}.tsx`);
    expect(e2eNeeded(many)).toBe("run=true");
    expect(e2eNeeded(["docs/brand/a.md", ...many.map((path) => `docs/${path}`)])).toBe("run=true");
    expect(e2eNeeded(many.map((path) => `docs/${path}`))).toBe("run=false");

    const ci = readWorkflow("ci-pipeline.yml");
    const shard = ci.jobs["e2e-smoke-shard"] as Job & {
      steps?: Array<{ id?: string; if?: string; run?: string; env?: Record<string, string> }>;
    };
    const steps = shard.steps ?? [];
    const at = steps.findIndex((step) => step.id === "changed");
    expect(at).toBe(1);
    expect(steps[at]?.env?.BASE_REF).toBe("${{ github.base_ref }}");
    expect(steps[at]?.run).toContain('if [ -z "$BASE_REF" ]');
    expect(steps[at]?.run).toContain("bash .github/scripts/e2e-needed.sh");
    // A move from apps/web to docs/ must list apps/web too, or the skip would hide a deletion.
    expect(steps[at]?.run).toContain('git diff --name-only --no-renames "origin/$BASE_REF...HEAD"');
    for (const step of steps.slice(at + 1)) {
      if (step.if === "failure()") {
        continue;
      }
      expect(step.if).toContain("steps.changed.outputs.run == 'true'");
    }
  });

  // `grep -q` and `head` stop reading early, which fails the command writing to them on a long list.
  // Under pipefail that reads as "no match": PR 1532, 238 files, skipped the E2E suite that way.
  test("no step or CI script with pipefail pipes into a command that stops reading early", () => {
    const steps = workflowFiles.flatMap((file) =>
      Object.values(readWorkflow(file).jobs).flatMap((job) =>
        (job.steps ?? []).map((step) => step.run ?? ""),
      ),
    );
    const scripts = readdirSync(resolve(repoRoot, ".github/scripts")).map((file) =>
      readFileSync(resolve(repoRoot, ".github/scripts", file), "utf8"),
    );
    const withPipefail = [...steps, ...scripts].filter((run) => run.includes("pipefail"));
    expect(withPipefail.length).toBeGreaterThan(3);
    for (const run of withPipefail) {
      expect(run).not.toMatch(/\|\s*(?:\\\s*)?(?:grep\s+(?:-\w+\s+)*-\w*q|head\b)/);
    }
  });

  // Owner, 4 Dec 2026: one Storybook job per theme, under the required names, in place of the E41
  // P5 halves and their aggregates. Each must run every story of its theme (no --shard), and the
  // light job must keep the build smoke.
  test("the Storybook a11y jobs run every story of each theme, and light keeps the build smoke", () => {
    const ci = readWorkflow("ci-pipeline.yml");
    const job = ci.jobs["storybook-a11y"] as Job & {
      needs?: unknown;
      steps?: Array<{ if?: string; env?: Record<string, string>; run?: string }>;
    };
    expect(job.needs).toEqual(["already-tested"]);
    expect(job.strategy?.matrix?.include).toEqual([
      { name: "a11y (light)", task: "test:storybook", "build-smoke": true },
      { name: "a11y (dark)", task: "test:storybook:dark", "build-smoke": false },
    ]);
    const runs = (job.steps ?? []).map((step) => step.run ?? "").join("\n");
    expect(runs).toContain('bunx turbo run "$TASK" --filter=@flump/web');
    expect(runs).not.toContain("--shard");
    const task = (job.steps ?? []).find((step) => step.env?.TASK);
    expect(task?.env?.TASK).toBe("${{ matrix.task }}");
    expect(task?.if).toBeUndefined();
    const smoke = (job.steps ?? []).find((step) => step.run?.includes("build-storybook:test"));
    expect(smoke?.if).toBe("matrix.build-smoke");
    expect(ci.jobs["storybook-light"]).toBeUndefined();
    expect(ci.jobs["storybook-dark"]).toBeUndefined();
  });

  // The a11y shards are `turbo run test:storybook --filter=@flump/web`, replayed from the cache
  // when their hash is unchanged. A story outside apps/web whose files are in no hash never runs:
  // the FeatureIndex story (PR #950) reached main red that way. Each story glob in
  // .storybook/main.ts must be in apps/web, in a workspace dependency whose build or generate
  // task the Storybook tasks depend on, or in the task's own `inputs`.
  test("every story the Storybook tasks run is in their Turbo hash", () => {
    const webDir = resolve(repoRoot, "apps/web");
    const main = readFileSync(resolve(webDir, ".storybook/main.ts"), "utf8");
    const storyGlobs = [...main.matchAll(/"(\.\.\/[^"]*\.stories\.[^"]*)"/g)].map(([, glob = ""]) =>
      relative(repoRoot, resolve(webDir, ".storybook", glob)),
    );
    expect(storyGlobs.some((glob) => glob.startsWith("apps/marketing/"))).toBe(true);

    type Task = { dependsOn?: Array<string>; inputs?: Array<string> };
    const rootTasks = (readJson("turbo.json") as { tasks: Record<string, Task> }).tasks;
    const webTasks = (
      Bun.JSONC.parse(readFileSync(resolve(webDir, "turbo.json"), "utf8")) as {
        tasks: Record<string, Task>;
      }
    ).tasks;
    const web = readJson("apps/web/package.json") as Record<string, Record<string, string>>;
    const webDeps = { ...web.dependencies, ...web.devDependencies };

    const problems: Array<string> = [];
    for (const task of ["test:storybook", "test:storybook:dark", "build-storybook:test"]) {
      const dependsOn = rootTasks[task]?.dependsOn ?? [];
      const inputs = webTasks[task]?.inputs ?? [];
      for (const glob of storyGlobs) {
        const workspace = glob.split("/").slice(0, 2).join("/");
        if (workspace === "apps/web") {
          continue;
        }
        const pkg = readJson(`${workspace}/package.json`) as {
          name: string;
          scripts?: Record<string, string>;
        };
        const hashedAsDependency =
          webDeps[pkg.name]?.startsWith("workspace:") &&
          ["build", "generate"].some((s) => pkg.scripts?.[s] && dependsOn.includes(`^${s}`));
        const hashedAsInput =
          inputs.includes("$TURBO_DEFAULT$") &&
          inputs.some(
            (input) =>
              input.startsWith("$TURBO_ROOT$/") &&
              input.endsWith("/**") &&
              glob.startsWith(input.slice("$TURBO_ROOT$/".length, -"**".length)),
          );
        if (!hashedAsDependency && !hashedAsInput) {
          problems.push(`${task}: ${glob}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  // CI runs `test:coverage`, local runs use `test`, and Turbo replays a pass when no input changed.
  // packages/ui declared the web app's files on `test` alone, so in CI its law tests replayed a
  // cached pass over a new card with no grain, and main went red (PR 1596).
  test("a package's test and test:coverage tasks hash the same files", () => {
    const workspaces = ["apps", "packages"].flatMap((group) =>
      readdirSync(resolve(repoRoot, group)).map((name) => `${group}/${name}`),
    );
    const problems = workspaces.filter((workspace) => {
      if (!existsSync(resolve(repoRoot, workspace, "turbo.json"))) {
        return false;
      }
      const { scripts } = readJson(`${workspace}/package.json`);
      return (
        scripts["test:coverage"] !== undefined &&
        turboInputs(workspace, "test").join() !== turboInputs(workspace, "test:coverage").join()
      );
    });
    expect(problems).toEqual([]);
  });

  test("the app files the packages/ui law tests name are in their Turbo hash", () => {
    const globs = turboInputs("packages/ui", "test:coverage")
      .filter((input) => input.startsWith("$TURBO_ROOT$/"))
      .map((input) => new Bun.Glob(input.slice("$TURBO_ROOT$/".length)));
    const lawDir = resolve(repoRoot, "packages/ui/src/tokens");
    const named = new Set<string>();
    for (const file of readdirSync(lawDir).filter((name) => name.endsWith(".test.ts"))) {
      const source = readFileSync(resolve(lawDir, file), "utf8");
      for (const [, path = ""] of source.matchAll(/"(?:\.\.\/)*(apps\/[\w-]+\/[^"\s]+)"/g)) {
        if (existsSync(resolve(repoRoot, path))) {
          named.add(path);
        }
      }
    }
    expect(named.has("apps/web/app")).toBe(true);
    // Two reads name only the app's folder: each app's Panda config, and every source file of the
    // phone app (illustration-data.laws.test.ts).
    named.add("apps/web/panda.config.ts");
    const phoneFiles = execFileSync("git", ["ls-files", "apps/mobile"], {
      cwd: repoRoot,
      encoding: "utf8",
    });
    for (const path of phoneFiles.split("\n")) {
      if (/\.(ts|tsx|js|jsx|mjs|cjs|json)$/.test(path)) {
        named.add(path);
      }
    }
    // A folder is covered when a file inside it is.
    const missing = [...named].filter(
      (path) => !globs.some((glob) => glob.match(path) || glob.match(`${path}/file.tsx`)),
    );
    expect(missing).toEqual([]);
  });

  test("no two jobs across workflows render the same check name", () => {
    const seen = new Map<string, string>();
    for (const file of [
      "ci-pipeline.yml",
      "security-scan.yml",
      "backup.yml",
      "load-smoke.yml",
      "mobile-device-apk.yml",
      "app-release.yml",
    ]) {
      for (const [id, job] of Object.entries(readWorkflow(file).jobs)) {
        for (const name of renderedNames(id, job)) {
          expect(seen.get(name)).toBeUndefined();
          seen.set(name, `${file}#${id}`);
        }
      }
    }
  });

  test("Semgrep fails a pull request on new findings only (diff-aware baseline)", () => {
    const wf = readFileSync(resolve(repoRoot, ".github/workflows/security-scan.yml"), "utf8");
    expect(wf).toContain("--baseline-commit=");
    expect(wf).toContain("--error");
    // The full report runs weekly, not after each merge.
    const { on, jobs } = readWorkflow("security-scan.yml");
    expect(on.schedule).toHaveLength(1);
    expect(jobs.semgrep?.if).toBe("github.event_name != 'push'");
  });

  test("the full Semgrep scan fails on a finding or a scan that did not finish", () => {
    const scan = readWorkflow("security-scan.yml").jobs.semgrep?.steps?.find((step) =>
      step.run?.includes("semgrep scan"),
    );
    for (const event of ["pull_request", "schedule", "workflow_dispatch"]) {
      for (const status of [0, 1, 2]) {
        const fakes = {
          git: "#!/bin/sh\necho base\n",
          docker: `#!/bin/sh\necho "$@"\nexit ${status}\n`,
        };
        const result = runStep(scan?.run, fakes, {
          EVENT_NAME: event,
          BASE_REF: "main",
          SEMGREP_IMAGE: "semgrep",
        });
        expect(result.code, `${event} ${status}`).toBe(status);
        expect(result.output, event).toContain("--error");
        expect(result.output.includes("--baseline-commit=base"), event).toBe(
          event === "pull_request",
        );
      }
    }
  });

  test("the Docker job builds on any backend, web, marketing, package or lockfile change", () => {
    const wf = readFileSync(resolve(repoRoot, ".github/workflows/ci-pipeline.yml"), "utf8");
    const filter = wf.slice(wf.indexOf("Did anything that goes into an image change?"));
    for (const fragment of ["apps/(backend|web|marketing)/", "^packages/", String.raw`bun\.lock`]) {
      expect(filter.slice(0, 1200)).toContain(fragment);
    }
    expect(wf).toContain("/health/ready");
  });
});

const workflowFiles = readdirSync(resolve(repoRoot, ".github/workflows")).filter((f) =>
  /\.ya?ml$/.test(f),
);

const actionFiles = readdirSync(resolve(repoRoot, ".github/actions"))
  .map((dir) => `.github/actions/${dir}/action.yml`)
  .filter((rel) => existsSync(resolve(repoRoot, rel)));

describe("advisory browser suites (22 Dec 2026)", () => {
  test("run once per pull request and daily, and only the daily run can fail", () => {
    for (const file of ["a11y-gate.yml", "interaction-cost.yml"]) {
      const { on, jobs } = readWorkflow(file);
      const pr = on.pull_request as { types: Array<string>; paths: Array<string> };
      expect(pr.types, file).toEqual(["opened", "reopened", "ready_for_review"]);
      expect(pr.paths[0], file).toBe("**");
      expect(on.schedule, file).toHaveLength(1);
      expect(Object.keys(on), file).not.toContain("push");
      for (const job of Object.values(jobs)) {
        expect(job["continue-on-error"], file).toBe("${{ github.event_name != 'schedule' }}");
      }
    }
  });
});

describe("test database clean-up stays off CI (AGENTS.md section 18)", () => {
  // The script removes Docker containers and is for the local OrbStack Docker only. A workflow,
  // composite action, CI helper script or package script that calls it is a mistake.
  test("no workflow, action, CI script or package script calls clean-test-dbs", () => {
    const files = [
      ...workflowFiles.map((f) => `.github/workflows/${f}`),
      ...actionFiles,
      ...readdirSync(resolve(repoRoot, ".github/scripts")).map((f) => `.github/scripts/${f}`),
      "package.json",
      ...["apps", "packages"].flatMap((group) =>
        readdirSync(resolve(repoRoot, group))
          .map((name) => `${group}/${name}/package.json`)
          .filter((rel) => existsSync(resolve(repoRoot, rel))),
      ),
    ];
    expect(workflowFiles.length).toBeGreaterThan(0);
    expect(actionFiles.length).toBeGreaterThan(0);
    const callers = files.filter((rel) =>
      readFileSync(resolve(repoRoot, rel), "utf8").includes("clean-test-dbs"),
    );
    expect(callers).toEqual([]);
  });
});

describe("CI test databases do not wait on the runner's disk", () => {
  // 22 Dec 2026: the runner's disk stalled for seconds, so COMMIT took over the web proxy's 10 s
  // limit and two e2e specs got a 503. The backup test's set-up syncs about 250 times. A throwaway database keeps its files in memory instead.
  // These run on the disk on purpose or do not test through the app.
  const ON_DISK: Record<string, string> = {
    "load-smoke.yml flump_load_test": "measures response times, so it keeps a real disk",
    "ci-pipeline.yml flump_ci": "boot smoke of the images only",
  };

  test("every other Postgres service has its data directory in memory", () => {
    const onDisk: Array<string> = [];
    let inMemory = 0;
    for (const file of workflowFiles) {
      const source = readFileSync(resolve(repoRoot, ".github/workflows", file), "utf8");
      // A service block: from its image to the last of its health options.
      const blocks = source.match(/image: \S*postgres:18[^]*?--health-retries \d+/g) ?? [];
      expect(blocks.length).toBe(source.match(/image: \S*postgres:/g)?.length ?? 0);
      for (const block of blocks) {
        if (/^\s+--tmpfs \/var\/lib\/postgresql$/m.test(block)) {
          inMemory += 1;
        } else {
          const name = block.match(/POSTGRES_DB: (\S+)/)?.[1];
          onDisk.push(`${file} ${name}`);
        }
      }
    }
    expect(onDisk.sort()).toEqual(Object.keys(ON_DISK).sort());
    expect(inMemory).toBe(6);
  });
});

describe("the AI evals stay off CI (docs/runbooks/ask-eval.md, receipt-eval.md)", () => {
  // `eval:ask` and `eval:receipts` call real models and cost money. They also refuse when CI or
  // GITHUB_ACTIONS is set, but no workflow, composite action or CI helper script may call it.
  test("no workflow, action or CI script calls eval:ask or eval:receipts", () => {
    const files = [
      ...workflowFiles.map((f) => `.github/workflows/${f}`),
      ...actionFiles,
      ...readdirSync(resolve(repoRoot, ".github/scripts")).map((f) => `.github/scripts/${f}`),
    ];
    expect(workflowFiles.length).toBeGreaterThan(0);
    const callers = files.filter((rel) =>
      /eval:ask|ask-eval|eval:receipts|receipt-eval/.test(
        readFileSync(resolve(repoRoot, rel), "utf8"),
      ),
    );
    expect(callers).toEqual([]);
  });
});

/**
 * E36 2(a): allowlist for `trustedDependencies` across all workspace package.json files.
 * Every entry requires a non-empty documented reason. Empty by default: lifecycle scripts stay off.
 */
const TRUSTED_DEPENDENCIES_ALLOWLIST: Record<string, string> = {};

describe("supply chain (BE-01 L8, M17, E36 2(a))", () => {
  test("a pull request from a fork never uses the shared Turbo cache", () => {
    const action = readFileSync(resolve(repoRoot, ".github/actions/bun-setup/action.yml"), "utf8");
    expect(action).toContain(
      "if: ${{ inputs.turbo == 'true' && (github.event_name != 'pull_request' || github.event.pull_request.head.repo.full_name == github.repository) }}\n      uses: felixmosh/turborepo-gh-artifacts@",
    );
    for (const file of workflowFiles) {
      expect(
        readFileSync(resolve(repoRoot, ".github/workflows", file), "utf8"),
        file,
      ).not.toContain("turborepo-gh-artifacts@");
    }
  });

  const files = [...workflowFiles.map((f) => `.github/workflows/${f}`), ...actionFiles];

  test("every third-party action across all workflows and composite actions is pinned to a full 40-char commit SHA", () => {
    expect(workflowFiles.length).toBeGreaterThanOrEqual(7);
    const unpinned = files.flatMap((file) =>
      readFileSync(resolve(repoRoot, file), "utf8")
        .split("\n")
        .filter((line) => /^\s*-?\s*uses:\s/.test(line))
        .filter((line) => !/uses:\s*\.\//.test(line) && !/@[0-9a-f]{40}(\s|$)/.test(line))
        .map((line) => `${file}: ${line.trim()}`),
    );
    expect(unpinned).toEqual([]);
  });

  test("bunfig.toml enforces a 7-day (604800s) minimumReleaseAge gate (E36 2(a))", () => {
    const bunfigPath = resolve(repoRoot, "bunfig.toml");
    expect(existsSync(bunfigPath)).toBe(true);
    const bunfig = Bun.TOML.parse(readFileSync(bunfigPath, "utf8")) as {
      install?: {
        minimumReleaseAge?: number;
        minimumReleaseAgeExcludes?: Array<string>;
      };
    };
    expect(bunfig.install?.minimumReleaseAge).toBe(604_800);
    // No package is exempt. SECURITY.md allows a temporary exemption for an urgent advisory fix;
    // an exempt package must be pinned to one exact version in the root overrides, so nothing
    // newer can arrive under the exemption.
    const excludes = bunfig.install?.minimumReleaseAgeExcludes ?? [];
    expect(excludes).toEqual([]);
    const overrides = (
      JSON.parse(readFileSync(resolve(repoRoot, "package.json"), "utf8")) as {
        overrides?: Record<string, string>;
      }
    ).overrides;
    for (const name of excludes) {
      expect(overrides?.[name]).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });

  test("renovate.json enforces a 7-day minimumReleaseAge for npm packages with no shorter 3-day override (E36 2(a))", () => {
    const renovateRaw = readFileSync(resolve(repoRoot, "renovate.json"), "utf8");
    const renovate = JSON.parse(renovateRaw) as {
      minimumReleaseAge?: string;
      packageRules?: Array<{
        matchDatasources?: Array<string>;
        matchPackageNames?: Array<string>;
        minimumReleaseAge?: string;
      }>;
    };
    expect(renovate.minimumReleaseAge).toBe("7 days");
    const rulesWithAge = (renovate.packageRules ?? []).filter(
      (r) => r.minimumReleaseAge !== undefined,
    );
    expect(rulesWithAge.length).toBeGreaterThanOrEqual(2);
    for (const rule of rulesWithAge) {
      expect(rule.minimumReleaseAge).toBe("7 days");
    }
    expect(renovateRaw).not.toContain('"3 days"');
  });

  test("Renovate opens Expo's own bumps without approval, in a branch React Native cannot hold", () => {
    const raw = readFileSync(resolve(repoRoot, "renovate.json"), "utf8");
    expect(raw.split('"expo-*"')).toHaveLength(2);
    expect(raw.split('"groupName": "expo sdk"')).toHaveLength(2);
    expect(readJson("renovate.json")).toMatchObject({
      packageRules: expect.arrayContaining([
        {
          description: expect.any(String),
          matchPackageNames: ["expo", "expo-*", "@expo/*", "jest-expo"],
          groupName: "expo sdk",
          minimumReleaseAge: "7 days",
          automerge: false,
        },
        expect.objectContaining({
          matchPackageNames: expect.arrayContaining(["react", "react-native", "react-native-*"]),
          groupName: "react and react native",
          dependencyDashboardApproval: true,
        }),
      ]),
    });
  });

  test("an Expo release can fail only the weekly run, never a pull request or a push", () => {
    const doctorRuns = (file: string) =>
      Object.values(readWorkflow(file).jobs)
        .flatMap((job) => job.steps ?? [])
        .flatMap((step) => (step.run?.includes("run-expo-doctor.ts") ? [step.run] : []));
    expect(doctorRuns("ci-pipeline.yml")).toEqual(["bun scripts/run-expo-doctor.ts"]);
    expect(doctorRuns("expo-sdk-age.yml")).toEqual([
      "bun scripts/run-expo-doctor.ts --fail-when-overdue",
    ]);
    expect(Object.keys(readWorkflow("expo-sdk-age.yml").on)).toEqual([
      "schedule",
      "workflow_dispatch",
    ]);
  });

  test("react-native-purchases stays on 11.1.1, the last version that installs with CocoaPods, and Renovate holds it there", () => {
    // Version 12 left the iPhone app unable to build (docs/runbooks/revenuecat.md, 21 December 2026).
    expect(readJson("apps/mobile/package.json")).toMatchObject({
      dependencies: { "react-native-purchases": "11.1.1" },
    });
    expect(readJson("renovate.json")).toMatchObject({
      packageRules: expect.arrayContaining([
        expect.objectContaining({
          matchPackageNames: ["react-native-purchases"],
          allowedVersions: "<=11.1.1",
        }),
      ]),
    });
  });

  test("no workspace package.json defines unapproved trustedDependencies (E36 2(a))", () => {
    const manifestPaths = [
      "package.json",
      ...["apps", "packages"].flatMap((group) =>
        readdirSync(resolve(repoRoot, group))
          .map((dir) => `${group}/${dir}/package.json`)
          .filter((rel) => existsSync(resolve(repoRoot, rel))),
      ),
    ];
    expect(manifestPaths.length).toBeGreaterThanOrEqual(8);

    const violations: Array<string> = [];
    for (const rel of manifestPaths) {
      const pkg = readJson(rel) as { trustedDependencies?: unknown };
      if (pkg.trustedDependencies === undefined) {
        continue;
      }
      if (!Array.isArray(pkg.trustedDependencies)) {
        violations.push(`${rel}: trustedDependencies is not an array`);
        continue;
      }
      for (const dep of pkg.trustedDependencies) {
        const reason = TRUSTED_DEPENDENCIES_ALLOWLIST[String(dep)];
        if (!reason || reason.trim() === "") {
          violations.push(`${rel}: unapproved trustedDependency "${String(dep)}"`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  test("SECURITY.md and RFC 9116 .well-known/security.txt are published without placeholders (E36 H2)", () => {
    const securityMdPath = resolve(repoRoot, "SECURITY.md");
    expect(existsSync(securityMdPath)).toBe(true);
    const securityMd = readFileSync(securityMdPath, "utf8");
    expect(securityMd).toContain("https://github.com/mgallagher56/flump/security/advisories/new");
    expect(securityMd).not.toMatch(/example\.invalid|PLACEHOLDER|flump\.(app|co\.uk)/);

    for (const rel of [
      "apps/web/public/.well-known/security.txt",
      "apps/marketing/public/.well-known/security.txt",
    ]) {
      const full = resolve(repoRoot, rel);
      expect(existsSync(full), rel).toBe(true);
      const txt = readFileSync(full, "utf8");
      expect(txt, rel).toMatch(/^Contact: https:\/\//m);
      expect(txt, rel).toMatch(/^Expires: \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/m);
      expect(txt, rel).toMatch(/^Preferred-Languages: en$/m);
      expect(txt, rel).toMatch(/^Policy: https:\/\//m);
      expect(txt, rel).not.toMatch(/example\.invalid|PLACEHOLDER|flump\.(app|co\.uk)/);
    }
  });

  test("CI and every image install with lifecycle scripts off", () => {
    const action = readFileSync(resolve(repoRoot, ".github/actions/bun-setup/action.yml"), "utf8");
    expect(action).toContain("bun install --frozen-lockfile --ignore-scripts");
    // First-party workspace codegen still runs, explicitly, after the scriptless install.
    expect(action).toContain("bun run --filter './apps/*' --filter './packages/*' prepare");
    for (const app of ["backend", "web", "marketing"]) {
      const dockerfile = readFileSync(resolve(repoRoot, `apps/${app}/Dockerfile`), "utf8");
      for (const line of dockerfile.split("\n").filter((l) => l.includes("bun install"))) {
        expect(line).toContain("--ignore-scripts");
      }
    }
  });

  test("Docker base images are pinned by digest", () => {
    for (const file of [
      "apps/backend/Dockerfile",
      "apps/web/Dockerfile",
      "apps/marketing/Dockerfile",
      "scripts/ops/backup.Dockerfile",
      "apps/e2e/visual/visual.Dockerfile",
    ]) {
      const dockerfile = readFileSync(resolve(repoRoot, file), "utf8");
      for (const line of dockerfile.split("\n").filter((l) => /^FROM\s+[^\s]+:/.test(l))) {
        expect(line).toMatch(/@sha256:[0-9a-f]{64}/);
      }
    }
  });

  test("backend and web runtime images carry production dependencies only", () => {
    for (const app of ["backend", "web"]) {
      const dockerfile = readFileSync(resolve(repoRoot, `apps/${app}/Dockerfile`), "utf8");
      expect(dockerfile).toContain("--production");
    }
    const backend = readFileSync(resolve(repoRoot, "apps/backend/Dockerfile"), "utf8");
    expect(backend).not.toContain(
      "COPY --from=build --chown=bun:bun /app/apps/backend ./apps/backend\n",
    );
  });
});

describe("backend type safety (BE-01 M21)", () => {
  test("backend is strict, and check:laws runs the backend laws and workspace dep check", () => {
    const tsconfig = Bun.JSONC.parse(
      readFileSync(resolve(repoRoot, "apps/backend/tsconfig.json"), "utf8"),
    ) as { compilerOptions: Record<string, unknown> };
    expect(tsconfig.compilerOptions.strict).toBe(true);
    const { scripts } = readJson("package.json");
    expect(scripts["check:laws"]).toContain("bun scripts/check-backend-laws.ts");
    expect(scripts["check:laws"]).toContain("bun scripts/check-workspace-deps.ts");
  });

  test("check:laws runs the one home per value check (system audit decision 11)", () => {
    const { scripts } = readJson("package.json");
    expect(scripts["check:laws"]).toContain("bun scripts/check-value-map.ts");
  });

  test("CI generates CycloneDX SBOMs and fails audit on high/critical advisories on every event (E36 H2)", () => {
    const ci = readFileSync(resolve(repoRoot, ".github/workflows/ci-pipeline.yml"), "utf8");
    expect(ci).toContain("bun scripts/generate-sbom.ts --app workspace");
    expect(ci).toContain('bun scripts/generate-sbom.ts --app "$app"');
    expect(ci).toContain("name: sbom-cyclonedx");
    expect(ci).toContain("name: sbom-workspace");

    const auditJob = ci.slice(ci.indexOf("\n  audit:"));
    expect(auditJob).toContain("bun run check:audit");
  });

  test("the audit job fails on an advisory everywhere, and on an outage for a pull request only", () => {
    const audit = readWorkflow("ci-pipeline.yml").jobs.audit?.steps?.find((step) =>
      step.run?.includes("bun run check:audit"),
    );
    expect(audit?.env).toEqual({ EVENT_NAME: "${{ github.event_name }}" });
    const exitOf = (event: string, code: number) =>
      runStep(audit?.run, { bun: `#!/bin/sh\nexit ${code}\n` }, { EVENT_NAME: event }).code;
    for (const event of ["pull_request", "push", "schedule"]) {
      expect(exitOf(event, 0), event).toBe(0);
      expect(exitOf(event, 1), event).toBe(1);
      expect(exitOf(event, 3), event).toBe(1);
    }
    expect(exitOf("pull_request", 2)).toBe(1);
    expect(exitOf("push", 2)).toBe(0);
    expect(exitOf("schedule", 2)).toBe(0);
  });
});

// SEC-E (S7, S8, S9) and BE-17 (M17, L10). Every workflow file is read from disk, so a new
// workflow is covered without being added to a list.
type Step = { uses?: string; with?: Record<string, unknown> };
type HardenedJob = {
  container?: string | { image?: string };
  services?: Record<string, { image?: string }>;
  steps?: Array<Step>;
};
type HardenedWorkflow = {
  on: Record<string, unknown>;
  permissions?: Record<string, string> | string;
  jobs: Record<string, HardenedJob>;
};

// A reference with no registry host (no dot before the first slash), or one naming docker.io, is a
// Docker Hub pull.
const fromHub = (ref: string) =>
  !/^[^/]+\.[^/]+\//.test(ref) || /^(index\.|registry-1\.)?docker\.io\//.test(ref);

const hardened = workflowFiles.map((file) => ({
  file,
  source: readFileSync(resolve(repoRoot, ".github/workflows", file), "utf8"),
  workflow: Bun.YAML.parse(
    readFileSync(resolve(repoRoot, ".github/workflows", file), "utf8"),
  ) as HardenedWorkflow,
}));

describe("PR description check (AGENTS.md sections 8, 12, 15, 17)", () => {
  const source = readFileSync(resolve(repoRoot, ".github/workflows/pr-description.yml"), "utf8");
  const workflow = Bun.YAML.parse(source) as {
    on: { pull_request: { types: Array<string> } };
    jobs: Record<string, { steps: Array<{ run?: string }> }>;
  };

  test("runs the local command on every description edit and push", () => {
    expect(workflow.on.pull_request.types.sort()).toEqual([
      "edited",
      "opened",
      "reopened",
      "synchronize",
    ]);
    const runs = Object.values(workflow.jobs).flatMap((j) => j.steps.map((s) => s.run ?? ""));
    expect(runs).toContain('bun scripts/check-pr-body.ts --event "$GITHUB_EVENT_PATH"');
  });

  test("never puts the PR title or body into a workflow expression (script injection)", () => {
    expect(source).not.toMatch(/\$\{\{\s*github\.event\.pull_request\.(body|title)/);
  });
});

describe("CI hardening (SEC-E)", () => {
  test("the workflow list is the one this file knows", () => {
    expect(workflowFiles.sort()).toEqual([
      "a11y-gate.yml",
      "app-release.yml",
      "backup.yml",
      "ci-pipeline.yml",
      "expo-sdk-age.yml",
      "interaction-cost.yml",
      "load-smoke.yml",
      "migration-clash.yml",
      "mobile-device-apk.yml",
      "pr-description.yml",
      "release-please.yml",
      "repo-rules.yml",
      "security-scan.yml",
    ]);
  });

  test("every checkout drops its credentials (S8)", () => {
    const persisted: Array<string> = [];
    let checkouts = 0;
    for (const { file, workflow } of hardened) {
      for (const [id, job] of Object.entries(workflow.jobs)) {
        for (const step of job.steps ?? []) {
          if (!step.uses?.startsWith("actions/checkout@")) {
            continue;
          }
          checkouts++;
          if (step.with?.["persist-credentials"] !== false) {
            persisted.push(`${file}#${id}`);
          }
        }
      }
    }
    expect(checkouts).toBeGreaterThan(10);
    expect(persisted).toEqual([]);
  });

  test("no job pushes with git, so no checkout needs its credentials", () => {
    for (const { file, source } of hardened) {
      expect(source, file).not.toMatch(/git\s+(push|commit)\b/);
    }
  });

  test("every service and container image is pinned by digest (S7)", () => {
    const tagPinned: Array<string> = [];
    let images = 0;
    for (const { file, workflow } of hardened) {
      for (const [id, job] of Object.entries(workflow.jobs)) {
        const container = typeof job.container === "string" ? job.container : job.container?.image;
        const all = [container, ...Object.values(job.services ?? {}).map((s) => s.image)];
        for (const image of all) {
          if (image === undefined) {
            continue;
          }
          images++;
          if (!/@sha256:[0-9a-f]{64}$/.test(image)) {
            tagPinned.push(`${file}#${id}: ${image}`);
          }
        }
      }
    }
    expect(images).toBeGreaterThan(8);
    expect(tagPinned).toEqual([]);
  });

  test("images named in workflow scripts are pinned by digest too", () => {
    for (const { file, source } of hardened) {
      for (const line of source.split("\n").filter((l) => /^\s*[A-Z_]+_IMAGE:\s/.test(l))) {
        expect(line, file).toMatch(/@sha256:[0-9a-f]{64}\s*$/);
      }
    }
  });

  test("no workflow or Dockerfile pulls straight from Docker Hub", () => {
    // Anonymous Docker Hub pulls from shared runner IPs are refused (401, 429) and failed every
    // container job on 16 Dec 2026. A reference with no registry host (no dot before the first
    // slash) is a Docker Hub pull; use mirror.gcr.io/<namespace>/<name> or the image's own registry.
    const hub: Array<string> = [];
    for (const { file, source, workflow } of hardened) {
      for (const [id, job] of Object.entries(workflow.jobs)) {
        const container = typeof job.container === "string" ? job.container : job.container?.image;
        for (const image of [container, ...Object.values(job.services ?? {}).map((s) => s.image)]) {
          if (image !== undefined && fromHub(image)) {
            hub.push(`${file}#${id}: ${image}`);
          }
        }
      }
      for (const m of source.matchAll(/^\s*[A-Z_]+_IMAGE:\s*(\S+)/gm)) {
        if (fromHub(m[1] ?? "")) {
          hub.push(`${file}: ${m[1]}`);
        }
      }
    }
    for (const file of [
      "apps/backend/Dockerfile",
      "apps/web/Dockerfile",
      "apps/marketing/Dockerfile",
      "scripts/ops/backup.Dockerfile",
      "apps/e2e/visual/visual.Dockerfile",
    ]) {
      const dockerfile = readFileSync(resolve(repoRoot, file), "utf8");
      for (const m of dockerfile.matchAll(/^FROM\s+(\S+:\S+)/gm)) {
        if (fromHub(m[1] ?? "")) {
          hub.push(`${file}: ${m[1]}`);
        }
      }
    }
    expect(hub).toEqual([]);
  });

  test("no workflow runs with a privileged trigger or broad default permissions", () => {
    for (const { file, source, workflow } of hardened) {
      expect(Object.keys(workflow.on), file).not.toContain("pull_request_target");
      expect(Object.keys(workflow.on), file).not.toContain("workflow_run");
      // Attacker-controlled text must never be interpolated into a script.
      expect(source, file).not.toMatch(
        /\$\{\{\s*github\.(head_ref|event\.(pull_request\.(title|body|head\.ref)|head_commit\.message|issue\.title|comment\.body))/,
      );
      expect(workflow.permissions, file).toEqual({ contents: "read" });
    }
  });
});

const runnerStage = (app: string) => {
  const dockerfile = readFileSync(resolve(repoRoot, `apps/${app}/Dockerfile`), "utf8");
  const at = dockerfile.indexOf("FROM base AS runner");
  expect(at).toBeGreaterThan(0);
  return { build: dockerfile.slice(0, at), runner: dockerfile.slice(at) };
};

describe("image ownership and contents (SEC-E S9, BE-17 M17)", () => {
  test("app files are copied as root and the server runs as bun", () => {
    for (const app of ["backend", "web", "marketing"]) {
      const { runner } = runnerStage(app);
      const copies = runner.split("\n").filter((l) => l.startsWith("COPY "));
      expect(copies.length).toBeGreaterThan(2);
      for (const line of copies) {
        expect(line, app).not.toContain("--chown");
      }
      const instructions = runner.split("\n").filter((l) => !l.startsWith("#"));
      expect(instructions.join("\n"), app).not.toMatch(/\bchown\b|\bchmod\b/);
      expect(runner, app).toMatch(/^USER bun$/m);
      // USER comes after the last COPY, so nothing is written as the runtime user.
      expect(runner.lastIndexOf("\nCOPY ")).toBeLessThan(runner.indexOf("\nUSER bun"));
    }
  });

  test("CI checks ownership inside the built images", () => {
    const ci = readFileSync(resolve(repoRoot, ".github/workflows/ci-pipeline.yml"), "utf8");
    const step = ci.slice(ci.indexOf("Image hardening (non-root"));
    const body = step.slice(0, step.indexOf("- name:", 1));
    expect(body).toContain("for app in backend web marketing");
    expect(body).toContain('find /app -user "$(id -u)"');
    expect(body).toContain("find /app -writable");
  });

  test("the web runtime image copies the runtime file set, not the app source", () => {
    const { runner } = runnerStage("web");
    expect(runner).not.toMatch(/COPY --from=build\s+\/app\/apps\/web\s/);
    expect(runner).toContain("COPY --from=build /runtime/web ./apps/web");
    const ci = readFileSync(resolve(repoRoot, ".github/workflows/ci-pipeline.yml"), "utf8");
    expect(ci).toContain("Web image holds built output only");
  });

  test("the Sentry build token stays in the web build stage and is never a secret mount", () => {
    const { build, runner } = runnerStage("web");
    // Railway's builder rejects secret mounts, so the token is a build-stage ARG.
    expect(build).toContain("ARG SENTRY_AUTH_TOKEN");
    expect(build + runner).not.toMatch(/^RUN .*--mount=type=secret/m);
    expect(runner).not.toMatch(/SENTRY_AUTH_TOKEN/);
    expect(runner).not.toMatch(/^(ARG|ENV)\s+SENTRY/m);
    expect(build).not.toMatch(/^ENV\s+SENTRY_AUTH_TOKEN/m);
    // The runner starts again from the base image: nothing of the build stage is inherited.
    expect(runner.startsWith("FROM base AS runner")).toBe(true);
    const ci = readFileSync(resolve(repoRoot, ".github/workflows/ci-pipeline.yml"), "utf8");
    expect(ci).toContain('--build-arg "SENTRY_AUTH_TOKEN=$TOKEN_CANARY"');
    expect(ci).toContain("Build token is not in the web image");
  });
});

describe("E2E rate-limit buckets: each smoke project is its own client", () => {
  // The new-user journey runs straight after the persona specs. With every request keyed on the
  // web server's address they shared one 300-a-minute bucket, and its first budget entry was
  // refused with 429 whenever the suite reached that request inside a minute (PR 782's CI runs).
  type Project = { name?: string; use?: { extraHTTPHeaders?: Record<string, string> } };
  type Server = { name?: string; env?: Record<string, string> };
  const servers = webServers() as Array<Server>;
  const env = (name: string) => servers.find((s) => s.name === name)?.env ?? {};
  const key = env("backend")[CLIENT_IP_KEY_ENV] ?? "";
  const address = (name: string) => {
    const project = (smokeConfig.projects as Array<Project>).find((p) => p.name === name);
    return project?.use?.extraHTTPHeaders?.["x-forwarded-for"] ?? "";
  };

  test("the backend and web servers share one signing key the backend accepts", () => {
    expect(resolveClientIpHmacKey({ [CLIENT_IP_KEY_ENV]: key }).key).toBe(key);
    expect(env("web")[CLIENT_IP_KEY_ENV]).toBe(key);
  });

  test("the new-user journey has its own bucket, so a full one from the persona specs passes it by", () => {
    const store = new RateLimitStore();
    const now = Date.now();
    const bucketOf = (project: string) => {
      const ip = address(project);
      const headers = {
        [CLIENT_IP_HEADER]: ip,
        [CLIENT_IP_SIG_HEADER]: signClientIp(key, ip, now),
      };
      return `ip:${verifiedClientIp(headers, key, now) ?? "web server"}`;
    };
    const limit = IP_RATE_LIMIT[0]?.limit ?? 0;
    for (let i = 0; i < limit; i++) {
      store.hit(bucketOf("chromium"), IP_RATE_LIMIT, now);
    }
    expect(store.hit(bucketOf("chromium"), IP_RATE_LIMIT, now).allowed).toBe(false);
    expect(store.hit(bucketOf("new-user"), IP_RATE_LIMIT, now).allowed).toBe(true);
  });
});

describe("E2E retries and quarantine (BE-17 L10)", () => {
  test("the smoke suite never retries", () => {
    for (const config of readdirSync(resolve(repoRoot, "apps/e2e")).filter((f) =>
      /^playwright\..*config\.ts$/.test(f),
    )) {
      const source = readFileSync(resolve(repoRoot, "apps/e2e", config), "utf8");
      const retries = source.match(/^\s*retries:.*$/gm) ?? [];
      expect(retries.length, config).toBe(1);
      expect(retries[0]?.trim(), config).toBe("retries: 0,");
    }
  });

  test("the quarantine list is well formed and short", () => {
    expect(quarantineProblems()).toEqual([]);
    expect(QUARANTINE.length).toBeLessThanOrEqual(MAX_QUARANTINED);
    const bad = [{ file: "x.ts", title: "", reason: "flaky", since: "last week" }];
    expect(quarantineProblems(bad).length).toBe(4);
  });

  test("the pattern matches the quarantined test only, and nothing when the list is empty", () => {
    expect(quarantinePattern([])).toBeUndefined();
    const pattern = quarantinePattern([
      {
        file: "mortgage.spec.ts",
        title: "shows the payment (monthly)",
        reason: "Fails about one run in ten on the chart animation.",
        since: "2026-11-15",
      },
    ]) as RegExp;
    expect(pattern.test("chromium mortgage.spec.ts Mortgage shows the payment (monthly)")).toBe(
      true,
    );
    expect(pattern.test("chromium mortgage.spec.ts shows the payment (monthly)")).toBe(true);
    expect(
      pattern.test("chromium mortgage.spec.ts Mortgage shows the payment (monthly) twice"),
    ).toBe(false);
    expect(pattern.test("chromium budget.spec.ts shows the payment (monthly)")).toBe(false);
    // Playwright appends tags after the title.
    expect(pattern.test("chromium mortgage.spec.ts shows the payment (monthly) @slow @smoke")).toBe(
      true,
    );
  });

  test("CI names quarantined specs in the job summary", () => {
    const ci = readFileSync(resolve(repoRoot, ".github/workflows/ci-pipeline.yml"), "utf8");
    expect(ci).toContain('bun apps/e2e/quarantine.ts >> "$GITHUB_STEP_SUMMARY"');
    expect(quarantineSummary([])).toContain("No quarantined tests");
  });
});

describe("backend build", () => {
  test("keeps its incremental build info inside dist so a clean build starts clean", () => {
    // `bun run build` removes dist first. Build info stored elsewhere survives that and makes
    // the compiler skip files it thinks it already emitted, leaving dist incomplete.
    const config = readFileSync(resolve(repoRoot, "apps/backend/tsconfig.build.json"), "utf8");
    expect(config).toMatch(/"tsBuildInfoFile":\s*"\.\/dist\//);
  });
});

describe("Android e2e runs locally, not in CI (owner, 4 December 2026)", () => {
  const workflows = readdirSync(resolve(repoRoot, ".github/workflows"))
    .filter((name) => /\.ya?ml$/.test(name))
    .map((name) => readFileSync(resolve(repoRoot, ".github/workflows", name), "utf8"));

  test("no workflow runs the Maestro flows or boots an emulator", () => {
    for (const text of workflows) {
      expect(text).not.toContain("run-android-flows.sh");
      expect(text).not.toContain("android-emulator-runner");
    }
  });

  test("the local command runs them", () => {
    const pkg = readJson("package.json") as { scripts: Record<string, string> };
    expect(pkg.scripts["test:e2e:android"]).toBe("bash apps/mobile/e2e/run-local.sh");
    expect(existsSync(resolve(repoRoot, "apps/mobile/e2e/run-local.sh"))).toBe(true);
  });
});

describe("mobile e2e sign-in config (E12 S2a)", () => {
  const workflow = readFileSync(
    resolve(import.meta.dir, "../.github/workflows/ci-pipeline.yml"),
    "utf8",
  );

  test("CI sets no EXPO_PUBLIC_ value: the e2e build's values live in the local runner", () => {
    expect(workflow).not.toMatch(/^\s*EXPO_PUBLIC_\w+:/m);
  });

  test("the local runner uses only the fixture server's own values, the same as eas.json's e2e profile apart from the run's own port", () => {
    const runner = readFileSync(resolve(repoRoot, "apps/mobile/e2e/run-local.sh"), "utf8");
    const values = [...runner.matchAll(/^\s*export (EXPO_PUBLIC_\w+)=(\S+)\s*$/gm)].map(
      ([, name, value]) => `${name}=${value}`,
    );
    // The fixture server's address on the port each run claims (run-claims.sh), not a fixed 8787.
    expect(values).toEqual([
      'EXPO_PUBLIC_API_URL="http://10.0.2.2:${FIXTURE_PORT}"',
      'EXPO_PUBLIC_WORKOS_API_URL="http://10.0.2.2:${FIXTURE_PORT}"',
      "EXPO_PUBLIC_WORKOS_CLIENT_ID=client_e2e_fixture",
      "EXPO_PUBLIC_MARKETING_URL=https://flump.example",
      // Required in release builds since E12 S6 (coordinator, 27 November 2026): a placeholder.
      "EXPO_PUBLIC_WEB_APP_URL=https://app.flump.example",
    ]);
  });

  test("the local runner checks the Android backup rules after prebuild", () => {
    const runner = readFileSync(resolve(repoRoot, "apps/mobile/e2e/run-local.sh"), "utf8");
    expect(
      runner.indexOf("bun scripts/check-android-backup.ts apps/mobile/android"),
    ).toBeGreaterThan(runner.indexOf("expo prebuild"));
  });

  test("every eas.json build profile runs on the repo's own Node", () => {
    const eas = readFileSync(resolve(repoRoot, "apps/mobile/eas.json"), "utf8");
    const node = readFileSync(resolve(repoRoot, ".node-version"), "utf8").trim();
    const build = /^ {2}"build": \{\n(.*?)^ {2}\}/ms.exec(eas)?.[1] ?? "";
    const profiles = build.split(/^ {4}(?="[\w-]+": \{)/m).filter((part) => part.trim() !== "");
    expect(profiles.length).toBeGreaterThan(1);
    expect(profiles.filter((part) => !part.includes(`"node": "${node}"`))).toEqual([]);
  });
  test("the eas.json e2e profile carries the same fixture values", () => {
    const eas = JSON.parse(
      readFileSync(resolve(import.meta.dir, "../apps/mobile/eas.json"), "utf8"),
    ) as { build: { e2e: { env: Record<string, string> } } };
    expect(eas.build.e2e.env).toEqual({
      EXPO_PUBLIC_API_URL: "http://10.0.2.2:8787",
      EXPO_PUBLIC_WORKOS_API_URL: "http://10.0.2.2:8787",
      EXPO_PUBLIC_WORKOS_CLIENT_ID: "client_e2e_fixture",
      EXPO_PUBLIC_MARKETING_URL: "https://flump.example",
      EXPO_PUBLIC_WEB_APP_URL: "https://app.flump.example",
    });
  });
});

const checkStoreConfig = (env: Record<string, string>) =>
  Bun.spawnSync(
    [process.execPath, resolve(import.meta.dir, "../apps/mobile/scripts/check-store-config.ts")],
    { env, cwd: resolve(import.meta.dir, "..") },
  ).exitCode;

describe("App release (docs/runbooks/google-play.md, docs/runbooks/testflight.md)", () => {
  const workflow = readFileSync(
    resolve(import.meta.dir, "../.github/workflows/app-release.yml"),
    "utf8",
  );
  const eas: unknown = JSON.parse(
    readFileSync(resolve(import.meta.dir, "../apps/mobile/eas.json"), "utf8"),
  );

  test("starts by hand or once a day after a release, only from main, and can only read the repository", () => {
    expect(readWorkflow("app-release.yml").on).toEqual({
      workflow_dispatch: null,
      schedule: [{ cron: "0 4 * * *" }],
    });
    const { due, "app-release": build } = readWorkflow("app-release.yml").jobs;
    expect(due?.if).toBe("github.ref == 'refs/heads/main'");
    expect(build?.if).toBe("github.ref == 'refs/heads/main' && needs.due.outputs.build == 'true'");
    expect(workflow).toMatch(/\npermissions:\n {2}contents: read\n/);
    expect(due?.permissions).toEqual({ actions: "read", contents: "read" });
    expect(build?.permissions).toEqual({ contents: "read" });
    expect(workflow).toContain("persist-credentials: false");
  });

  test("the nightly run builds only after a release between the last two 04:00s, and by hand always", () => {
    const look = readWorkflow("app-release.yml").jobs.due?.steps?.find(({ id }) => id === "look");
    const run = (event: string, releases: number) => {
      const dir = mkdtempSync(join(tmpdir(), "app-release-"));
      const fakes = {
        gh: `#!/bin/sh\necho "$@" > "${dir}/asked"; echo ${releases}\n`,
        date: '#!/bin/sh\ncase "$3" in "28 hours ago") echo START;; "4 hours ago") echo END;; esac\n',
      };
      execFileSync("bash", ["-e", "-c", look?.run ?? ""], {
        env: {
          PATH: isolatedPath(dir, { fakes }),
          EVENT: event,
          GITHUB_REPOSITORY: "o/r",
          GITHUB_OUTPUT: join(dir, "output"),
        },
      });
      const read = (name: string) =>
        existsSync(join(dir, name)) ? readFileSync(join(dir, name), "utf8").trim() : "";
      const result = { output: read("output"), asked: read("asked") };
      rmSync(dir, { recursive: true });
      return result;
    };
    expect(run("schedule", 2).output).toBe("build=true");
    expect(run("schedule", 0).output).toBe("build=false");
    expect(run("schedule", 0).asked).toContain(
      "path=.release-please-manifest.json -f since=START -f until=END",
    );
    expect(run("workflow_dispatch", 0)).toEqual({ output: "build=true", asked: "" });
  });

  test("builds only a commit whose CI run on main passed", () => {
    const steps = readWorkflow("app-release.yml").jobs.due?.steps ?? [];
    const gate = steps.find((step) => step.run?.includes("ci-pipeline.yml/runs"));
    expect(gate?.if).toBe("steps.look.outputs.build == 'true'");
    expect(gate?.env?.SHA).toBe("${{ github.sha }}");
    const gh = `#!/bin/bash
[[ "$*" == *"-f head_sha=abc -f branch=main -f event=push"* ]] || exit 9
run=$(printf '%s' "$READS" | jq -c --argjson n "$(wc -l < slept)" '.[$n] // .[-1]')
[ "$run" != '"unreadable"' ] || exit 1
jq -n --argjson run "$run" '{ workflow_runs: [$run | select(. != "none")] }' | jq -r "\${@: -1}"
`;
    const sleep = '#!/bin/bash\necho "$1" >> slept\n';
    const gateOn = (...reads: Array<object | string>) => {
      const { code, output } = runStep(
        `touch slept\ntrap 'echo slept $(<slept)' EXIT\n${gate?.run}`,
        { gh, sleep },
        { SHA: "abc", GITHUB_REPOSITORY: "o/r", READS: JSON.stringify(reads) },
      );
      const sleeps = output.match(/slept (.*)\n$/)?.[1]?.split(" ") ?? [];
      return { code, waited: sleeps.reduce((sum, seconds) => sum + Number(seconds), 0) };
    };
    const passed = { status: "completed", conclusion: "success" };
    expect(gateOn(passed)).toEqual({ code: 0, waited: 0 });
    for (const conclusion of ["failure", "cancelled", "skipped"]) {
      const ended = { status: "completed", conclusion };
      expect(gateOn(ended), conclusion).toEqual({ code: 1, waited: 0 });
      expect(gateOn({ status: "in_progress", conclusion: null }, ended).code, conclusion).toBe(1);
    }
    expect(gateOn("none")).toEqual({ code: 1, waited: 0 });
    for (const status of ["queued", "pending", "in_progress"]) {
      const unfinished = { status, conclusion: null };
      expect(gateOn(unfinished, unfinished, passed), status).toEqual({ code: 0, waited: 120 });
      expect(gateOn(unfinished), status).toEqual({ code: 1, waited: 45 * 60 });
    }
    expect(gateOn("unreadable", passed)).toEqual({ code: 0, waited: 60 });
    expect(readWorkflow("app-release.yml").jobs.due?.["timeout-minutes"]).toBe(55);
  });

  test("gives the Expo token to one step, from the environment only main can use, and uses no other secret", () => {
    const { due, "app-release": build } = readWorkflow("app-release.yml").jobs;
    expect(build?.environment).toBe("google-play");
    expect(due?.environment).toBeUndefined();
    expect(workflow.match(/secrets\.\w+/g)).toEqual(["secrets.EXPO_TOKEN"]);
    expect(workflow).toMatch(/\n {8}env:\n {10}EXPO_TOKEN: /);
    expect(workflow).toContain(
      "bun install --cwd scripts/eas-cli --frozen-lockfile --ignore-scripts",
    );
    expect(workflow).toContain("../../scripts/eas-cli/node_modules/.bin/eas build ");
    expect(workflow).not.toMatch(/bunx |npx /);
  });

  test("goes to internal testing and never names a key file", () => {
    expect(workflow).toContain('--platform "$PLATFORM" --profile production --auto-submit');
    expect(readWorkflow("app-release.yml").jobs["app-release"]?.strategy?.matrix?.include).toEqual([
      { platform: "android" },
      { platform: "ios" },
    ]);
    expect(eas).toHaveProperty("submit", {
      production: {
        android: { track: "internal", releaseStatus: "completed" },
        ios: { ascAppId: "6852071567" },
      },
    });
  });

  test("Expo numbers each store build, and builds with the repository's Node and Bun", () => {
    const node = readFileSync(resolve(import.meta.dir, "../.node-version"), "utf8").trim();
    const root = readFileSync(resolve(import.meta.dir, "../package.json"), "utf8");
    const bun = root.match(/"packageManager": "bun@([\d.]+)"/)?.[1];
    expect(eas).toMatchObject({
      cli: { appVersionSource: "remote" },
      build: { production: { autoIncrement: true, node, bun } },
    });
  });

  test("Expo builds the shared packages and checks the settings before Gradle", () => {
    const mobile = readFileSync(resolve(import.meta.dir, "../apps/mobile/package.json"), "utf8");
    expect(JSON.parse(mobile)).toHaveProperty(
      ["scripts", "eas-build-post-install"],
      "cd ../.. && bunx turbo run build --filter=@flump/mobile^... && bun apps/mobile/scripts/check-store-config.ts",
    );
  });

  test("a store build stops on a missing or unsafe public setting; other builds do not", () => {
    const good = {
      EXPO_PUBLIC_API_URL: "https://api.example.com",
      EXPO_PUBLIC_WORKOS_CLIENT_ID: "client_EXAMPLE",
      EXPO_PUBLIC_MARKETING_URL: "https://www.example.com",
      EXPO_PUBLIC_WEB_APP_URL: "https://app.example.com",
    };
    const store = { EAS_BUILD_PROFILE: "production" };
    expect(checkStoreConfig({ ...store, ...good })).toBe(0);
    for (const name of Object.keys(good)) {
      expect(checkStoreConfig({ ...store, ...good, [name]: "" })).not.toBe(0);
    }
    expect(
      checkStoreConfig({ ...store, ...good, EXPO_PUBLIC_API_URL: "http://10.0.2.2:8787" }),
    ).not.toBe(0);
    expect(checkStoreConfig({ EAS_BUILD_PROFILE: "e2e" })).toBe(0);
  });

  test("a store build takes only RevenueCat's public key for each store", () => {
    const base = {
      EAS_BUILD_PROFILE: "production",
      EXPO_PUBLIC_API_URL: "https://api.example.com",
      EXPO_PUBLIC_WORKOS_CLIENT_ID: "client_EXAMPLE",
      EXPO_PUBLIC_MARKETING_URL: "https://www.example.com",
      EXPO_PUBLIC_WEB_APP_URL: "https://app.example.com",
    };
    const publicKeys = {
      EXPO_PUBLIC_REVENUECAT_IOS_KEY: ["appl", "example"].join("_"),
      EXPO_PUBLIC_REVENUECAT_ANDROID_KEY: ["goog", "example"].join("_"),
    };
    expect(checkStoreConfig({ ...base, ...publicKeys })).toBe(0);
    for (const name of Object.keys(publicKeys)) {
      for (const start of ["sk", "test"]) {
        expect(
          checkStoreConfig({ ...base, ...publicKeys, [name]: [start, "example"].join("_") }),
          start,
        ).not.toBe(0);
      }
    }
  });
});

describe("mobile device APK workflow (E12 S2a)", () => {
  const workflow = readFileSync(
    resolve(import.meta.dir, "../.github/workflows/mobile-device-apk.yml"),
    "utf8",
  );

  test("runs only on the mobile-device-apk label", () => {
    expect(workflow).toContain("types: [labeled, synchronize]");
    expect(workflow).toContain(
      "if: contains(github.event.pull_request.labels.*.name, 'mobile-device-apk') && github.event.pull_request.head.repo.full_name == github.repository\n",
    );
  });

  test("is read-only, keeps no credentials, blanks Turbo and uses no secrets or app config", () => {
    expect(workflow).toMatch(/\npermissions:\n {2}contents: read\n/);
    expect(workflow).toMatch(/\n {4}permissions:\n {6}contents: read\n(?! {6})/);
    expect(workflow).toContain("persist-credentials: false");
    expect(workflow).toMatch(/\n {4}env:\n {6}TURBO_TOKEN: ""\n {6}TURBO_TEAM: ""\n/);
    expect(workflow).not.toContain("secrets.");
    expect(workflow).not.toMatch(/^\s*EXPO_PUBLIC_\w+:/m);
  });

  test("checks the APK, prints its SHA-256 and keeps it 3 days", () => {
    expect(workflow).toContain("bash scripts/check-device-apk.sh");
    expect(workflow).toContain("bun scripts/check-android-backup.ts apps/mobile/android");
    expect(workflow).toContain('sha256sum "$apk"');
    expect(workflow).toContain("GITHUB_STEP_SUMMARY");
    expect(workflow).toContain("retention-days: 3");
    expect(workflow).toContain("-PreactNativeArchitectures=arm64-v8a");
  });

  test("pins every third-party action by commit SHA", () => {
    const uses = [...workflow.matchAll(/uses:\s*(\S+)/g)].map(([, ref]) => ref ?? "");
    for (const ref of uses.filter((r) => !r.startsWith("./"))) {
      expect(ref).toMatch(/@[0-9a-f]{40}$/);
    }
    expect(uses.length).toBeGreaterThan(3);
  });

  test("is not a required check", () => {
    const required = readFileSync(
      resolve(import.meta.dir, "../.github/required-checks.json"),
      "utf8",
    );
    expect(required).not.toContain("device APK");
  });
});
