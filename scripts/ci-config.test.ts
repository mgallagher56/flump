import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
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
import smokeConfig from "../apps/e2e/playwright.config";
import {
  MAX_QUARANTINED,
  QUARANTINE,
  quarantinePattern,
  quarantineProblems,
  quarantineSummary,
} from "../apps/e2e/quarantine";
import { webServers } from "../apps/e2e/support/servers";
import { KEYED_STEPS, lockClosure, workflowStep } from "./android-apk-cache-key";
import type { BunLock } from "./android-apk-cache-key";
import { SHARED_PACKAGES } from "./mobile-e2e-scope";

const repoRoot = resolve(import.meta.dir, "..");

function defined<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error("expected a value");
  }
  return value;
}

function readJson(file: string) {
  return JSON.parse(readFileSync(resolve(repoRoot, file), "utf8"));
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
      const source = readFileSync(file as string, "utf8");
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
    .replaceAll(/'[\d *]+'/g, "'cron'");
  if (!/^[\s'a-z_!=|&()]+$/.test(js)) {
    throw new Error(`unsupported if: ${condition}`);
  }
  return Boolean(new Function(`return (${js});`)());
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

  test("no required check sits behind a pull_request paths filter (it would never report)", () => {
    for (const check of required.checks) {
      const pr = readWorkflow(check.workflow).on.pull_request as
        | { paths?: unknown; "paths-ignore"?: unknown }
        | null
        | undefined;
      expect(pr?.paths).toBeUndefined();
      expect(pr?.["paths-ignore"]).toBeUndefined();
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
    ]) {
      expect(names).toContain(gate);
    }
    expect(new Set(names).size).toBe(names.length);
  });

  // PR 991 (coordinator, 1 Dec 2026): E2E smoke runs as two shards by spec file and reports through
  // the job that keeps the required name. It must run even when a shard fails or is cancelled, and
  // pass only when both shards succeeded: a skipped or cancelled shard is not a pass.
  test("the E2E smoke aggregate needs both shards, always runs and passes only on success", () => {
    const ci = readWorkflow("ci-pipeline.yml");
    const job = ci.jobs["e2e-smoke"] as Job & {
      needs?: string;
      if?: string;
      steps?: Array<unknown>;
    };
    expect(job.name).toBe("🎭 E2E smoke");
    expect(job.needs).toBe("e2e-smoke-shard");
    expect(job.if).toContain("always()");
    const [check] = (job.steps ?? []) as Array<{ env?: Record<string, string>; run?: string }>;
    expect(check?.env?.SHARDS).toBe("${{ needs.e2e-smoke-shard.result }}");
    expect(check?.run).toContain('test "$SHARDS" = "success"');
    const shard = ci.jobs["e2e-smoke-shard"] as Job & {
      steps?: Array<{ env?: Record<string, string> }>;
    };
    expect(shard.strategy?.matrix?.specs).toEqual(["home", "rest"]);
    expect(shard.steps?.some((step) => step.env?.E2E_SPECS === "${{ matrix.specs }}")).toBe(true);
  });

  // E41 P5: the Storybook halves report through the jobs that keep the required names. Dropping a
  // need, or the success check, would quietly stop a required check covering part of the suite.
  test("the Storybook a11y aggregates need every leg of their theme and pass only on success", () => {
    const ci = readWorkflow("ci-pipeline.yml");
    const job = ci.jobs["storybook-a11y"] as Job & {
      needs?: Array<string>;
      steps?: Array<unknown>;
    };
    expect([...(job.needs ?? [])].sort()).toEqual(["storybook-dark", "storybook-light"]);
    expect(job.strategy?.matrix?.include).toEqual([
      { name: "a11y (light)", legs: "storybook-light" },
      { name: "a11y (dark)", legs: "storybook-dark" },
    ]);
    const [check] = (job.steps ?? []) as Array<{ env?: Record<string, string>; run?: string }>;
    // A failed, skipped or cancelled leg gives a result other than "success", so the check fails.
    expect(check?.env?.RESULT).toBe("${{ needs[matrix.legs].result }}");
    expect(check?.run).toContain('[ "$RESULT" = "success" ]');
    for (const id of ["storybook-light", "storybook-dark"]) {
      const include = (ci.jobs[id]?.strategy?.matrix?.include ?? []) as Array<{ shard?: string }>;
      expect(include.map((leg) => leg.shard).filter(Boolean)).toEqual(["1/2", "2/2"]);
    }
  });

  // The a11y shards are `turbo run test:storybook --filter=@flump/web`, replayed from the cache
  // when their hash is unchanged. A story outside apps/web whose files are in no hash never runs:
  // the FeatureIndex story (PR #950) reached main red that way. Each story glob in
  // .storybook/main.ts must be in apps/web, in a workspace dependency whose build or generate
  // task the Storybook tasks depend on, or in the task's own `inputs`.
  test("every story the Storybook tasks run is in their Turbo hash", () => {
    const webDir = resolve(repoRoot, "apps/web");
    const main = readFileSync(resolve(webDir, ".storybook/main.ts"), "utf8");
    const storyGlobs = [...main.matchAll(/"(\.\.\/[^"]*\.stories\.[^"]*)"/g)].map((m) =>
      relative(repoRoot, resolve(webDir, ".storybook", m[1] as string)),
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

  test("no two jobs across workflows render the same check name", () => {
    const seen = new Map<string, string>();
    for (const file of [
      "ci-pipeline.yml",
      "security-scan.yml",
      "visual-regression.yml",
      "backup.yml",
      "load-smoke.yml",
      "mobile-device-apk.yml",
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

/**
 * E36 2(a): allowlist for `trustedDependencies` across all workspace package.json files.
 * Every entry requires a non-empty documented reason. Empty by default: lifecycle scripts stay off.
 */
const TRUSTED_DEPENDENCIES_ALLOWLIST: Record<string, string> = {};

describe("supply chain (BE-01 L8, M17, E36 2(a))", () => {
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
    // The one exemption: cross-spawn, owner-approved 1 Dec 2026 for GHSA-ghv9-86vm-4v8m, out after
    // 6 Dec 2026. An exempt package must be pinned to one exact version in the root overrides, so
    // nothing newer can arrive under the exemption.
    const excludes = bunfig.install?.minimumReleaseAgeExcludes ?? [];
    expect(excludes).toEqual(["cross-spawn"]);
    const overrides = (
      JSON.parse(readFileSync(resolve(repoRoot, "package.json"), "utf8")) as {
        overrides?: Record<string, string>;
      }
    ).overrides;
    for (const name of excludes) {
      expect(overrides?.[name]).toMatch(/^\d+\.\d+\.\d+$/);
    }
    expect(overrides?.["cross-spawn"]).toBe("7.1.2");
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
    expect(auditJob).not.toContain('if [ "$EVENT_NAME" = "pull_request" ]');
    expect(auditJob).toContain("exit 1");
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
      "backup.yml",
      "ci-pipeline.yml",
      "interaction-cost.yml",
      "load-smoke.yml",
      "mobile-device-apk.yml",
      "pr-description.yml",
      "release-please.yml",
      "security-scan.yml",
      "visual-regression.yml",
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

  test("no workflow runs with a privileged trigger or broad default permissions", () => {
    for (const { file, source, workflow } of hardened) {
      expect(Object.keys(workflow.on), file).not.toContain("pull_request_target");
      expect(Object.keys(workflow.on), file).not.toContain("workflow_run");
      // Attacker-controlled text must never be interpolated into a script.
      expect(source, file).not.toMatch(
        /\$\{\{\s*github\.(head_ref|event\.(pull_request\.(title|body|head\.ref)|head_commit\.message|issue\.title|comment\.body))/,
      );
      // release-please opens the release PR, so it alone holds write permissions at the top.
      if (file === "release-please.yml") {
        continue;
      }
      expect(workflow.permissions, file).toEqual({ contents: "read" });
    }
  });
});

describe("image ownership and contents (SEC-E S9, BE-17 M17)", () => {
  const runnerStage = (app: string) => {
    const dockerfile = readFileSync(resolve(repoRoot, `apps/${app}/Dockerfile`), "utf8");
    const at = dockerfile.indexOf("FROM base AS runner");
    expect(at).toBeGreaterThan(0);
    return { build: dockerfile.slice(0, at), runner: dockerfile.slice(at) };
  };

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

describe("mobile e2e job (E12 S2c)", () => {
  const workflow = readFileSync(
    resolve(import.meta.dir, "../.github/workflows/ci-pipeline.yml"),
    "utf8",
  );
  const job = workflow.slice(
    workflow.indexOf("  mobile-e2e-android:"),
    workflow.indexOf("\n  docker-build:"),
  );

  test("blanks the workflow-wide Turbo secret, so no step or third-party action sees it", () => {
    expect(job).toMatch(/\n {4}env:\n {6}TURBO_TOKEN: ""\n {6}TURBO_TEAM: ""\n/);
  });

  test("is read-only and does not keep the checkout's credentials", () => {
    expect(job).toMatch(/\n {4}permissions:\n {6}contents: read\n(?! {6})/);
    expect(job).toContain("persist-credentials: false");
    expect(job).not.toContain("secrets.");
  });

  test("gives the emulator 4096 MB, enough for Chrome's first run on a fresh boot", () => {
    // With the AVD default of 2560 MB, Zygote failed to fork Chrome's process (out of memory) in
    // the first sign-in after boot and the flow stayed on the sign-in screen (run 45750932431).
    const ram = job.match(/\n {10}ram-size: (\d+)M\n/);
    expect(Number(ram?.[1])).toBeGreaterThanOrEqual(4096);
  });

  // Owner, 26 November 2026: a cached APK, light only on pull requests, the smoke set for
  // shared-package pull requests, and a nightly full run.
  const step = (name: string) => workflowStep(workflow, name);

  test("the APK cache key covers the prebuild and Gradle steps, which exist as named", () => {
    expect(KEYED_STEPS).toEqual([
      "🤖 Expo prebuild (Android)",
      "🤖 Debug APK (Gradle, unless cached)",
    ]);
    expect(step(defined(KEYED_STEPS[0]))).toContain("bunx expo prebuild --platform android");
    expect(step(defined(KEYED_STEPS[1]))).toContain("./gradlew :app:assembleDebug");
  });

  test("the APK is restored only on an exact, non-empty key and never on the nightly run", () => {
    const restore = step("📦 Restore the debug APK");
    expect(restore).toContain("uses: actions/cache/restore@");
    expect(restore).toContain("key: ${{ steps.apk-key.outputs.key }}");
    expect(restore).toContain("steps.apk-key.outputs.key != ''");
    expect(restore).toContain("github.event_name != 'schedule'");
    expect(job).not.toContain("restore-keys");
    expect(step("🔑 Debug APK cache key")).toContain("run: bun scripts/android-apk-cache-key.ts");
    // The key reads the prebuild output, so it is worked out after prebuild.
    expect(job.indexOf("bun scripts/android-apk-cache-key.ts")).toBeGreaterThan(
      job.indexOf("bunx expo prebuild"),
    );
  });

  test("Gradle runs unless the APK was restored, and the APK is saved only when built under a key", () => {
    expect(step(defined(KEYED_STEPS[1]))).toContain("steps.apk-cache.outputs.cache-hit != 'true'");
    const save = step("📦 Save the debug APK");
    expect(save).toContain("uses: actions/cache/save@");
    expect(save).toContain("steps.apk-cache.outputs.cache-hit != 'true'");
    expect(save).toContain("steps.apk-key.outputs.key != ''");
    expect(save).toContain("github.event_name != 'schedule'");
  });

  test("prebuild and the backup check run on a cache hit too, and the summary names the APK's source", () => {
    for (const name of [defined(KEYED_STEPS[0]), "🔒 Backup leaves out the secure store"]) {
      expect(step(name)).toContain("if: steps.changed.outputs.run == 'true'\n");
    }
    const summary = step("🧾 Say where the APK came from");
    expect(summary).toContain("GITHUB_STEP_SUMMARY");
    expect(summary).toContain("restored from the cache, key");
  });

  test("the scope script picks the themes and flow set, and the runner is given both", () => {
    expect(step("🔎 What does this change run?")).toContain("run: bun scripts/mobile-e2e-scope.ts");
    const flows = step("📱 Maestro flows on the emulator");
    expect(flows).toContain("THEMES: ${{ steps.changed.outputs.themes }}");
    expect(flows).toContain("FLOWS: ${{ steps.changed.outputs.flows }}");
    expect(flows).toContain('run-android-flows.sh "$RUNNER_TEMP/apk/app-debug.apk"');
    expect(flows).toContain('"$THEMES" "$FLOWS"');
  });

  test("light and dark run as parallel legs, each told its theme", () => {
    // Both themes in one job hit the 45-minute limit on main (28 flows, 2 December 2026).
    expect(job).toContain(
      "    strategy:\n      fail-fast: false\n      matrix:\n        theme: [light, dark]\n",
    );
    expect(step("🔎 What does this change run?")).toContain("THEME: ${{ matrix.theme }}");
    expect(step("📸 Upload screenshots and logs")).toContain(
      "name: mobile-e2e-android-${{ matrix.theme }}",
    );
  });

  test("the required check passes only when both legs passed, and reports when one failed", () => {
    const result = workflow.slice(
      workflow.indexOf("  mobile-e2e-android-result:"),
      workflow.indexOf("\n  docker-build:"),
    );
    expect(result).toContain("    name: 🤖 Mobile e2e (Android)\n");
    expect(result).toContain("    needs: [mobile-e2e-android]\n");
    expect(result).toMatch(/\n {4}if: always\(\) && /);
    expect(result).toContain("RESULT: ${{ needs.mobile-e2e-android.result }}");
    expect(result).toContain('[ "$RESULT" = "success" ]');
  });

  test("the job runs on a nightly schedule, and the audit stays weekly", () => {
    expect(workflow).toContain('    - cron: "23 2 * * *"\n');
    expect(job).toContain(
      "if: github.event_name != 'schedule' || github.event.schedule == '23 2 * * *'",
    );
    const audit = workflow.slice(workflow.indexOf("\n  audit:"));
    expect(audit).toContain("if: github.event.schedule != '23 2 * * *'");
  });

  test("the job reports on every pull request: its first steps have no condition", () => {
    for (const name of ["⬇️ Checkout repo", "⚙️ Setup Bun", "🔎 What does this change run?"]) {
      expect(workflowStep(job, name)).not.toContain("if:");
    }
  });

  test("the smoke set's packages are exactly the workspace packages the app uses, transitively", () => {
    const lock = Bun.JSONC.parse(readFileSync(resolve(repoRoot, "bun.lock"), "utf8")) as BunLock;
    const workspaces = lockClosure(lock, "apps/mobile")
      .map((line) => line.match(/@workspace:packages\/([\w-]+)$/)?.[1])
      .filter((dir): dir is string => dir !== undefined);
    // typescript-config is a devDependency of every package: how they are built, not run.
    expect([...SHARED_PACKAGES].sort()).toEqual([...workspaces, "typescript-config"].sort());
  });

  test("the JDK is an exact version, so runners agree on the APK cache key", () => {
    // "17" gave 17.0.21+9 on one runner and 17.0.21.1+2 on another (26 November 2026).
    expect(step("⚙️ Setup Java")).toMatch(/java-version: "\d+\.\d+\.\d+(\.\d+)?\+\d+"$/m);
  });

  test("the job's Bun matches the Bun setup action's", () => {
    const action = readFileSync(
      resolve(import.meta.dir, "../.github/actions/bun-setup/action.yml"),
      "utf8",
    );
    const version = (text: string) => text.match(/bun-version: (\S+)/)?.[1];
    expect(version(step("⚙️ Setup Bun"))).toBe(version(action));
  });
});

describe("mobile e2e job sign-in config (E12 S2a)", () => {
  const workflow = readFileSync(
    resolve(import.meta.dir, "../.github/workflows/ci-pipeline.yml"),
    "utf8",
  );

  test("the only EXPO_PUBLIC_ values in CI are the fixture server's own", () => {
    const values = [...workflow.matchAll(/^\s*(EXPO_PUBLIC_\w+):\s*(\S+)\s*$/gm)].map(
      ([, name, value]) => `${name}=${value}`,
    );
    expect(values).toEqual([
      "EXPO_PUBLIC_API_URL=http://10.0.2.2:8787",
      "EXPO_PUBLIC_WORKOS_API_URL=http://10.0.2.2:8787",
      "EXPO_PUBLIC_WORKOS_CLIENT_ID=client_e2e_fixture",
      "EXPO_PUBLIC_MARKETING_URL=https://flump.example",
      // Required in release builds since E12 S6 (coordinator, 27 November 2026): a placeholder.
      "EXPO_PUBLIC_WEB_APP_URL=https://app.flump.example",
    ]);
  });

  test("the e2e job checks the Android backup rules after prebuild", () => {
    const job = workflow.slice(
      workflow.indexOf("  mobile-e2e-android:"),
      workflow.indexOf("\n  docker-build:"),
    );
    expect(job.indexOf("bun scripts/check-android-backup.ts apps/mobile/android")).toBeGreaterThan(
      job.indexOf("expo prebuild"),
    );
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

describe("mobile device APK workflow (E12 S2a)", () => {
  const workflow = readFileSync(
    resolve(import.meta.dir, "../.github/workflows/mobile-device-apk.yml"),
    "utf8",
  );

  test("runs only on the mobile-device-apk label", () => {
    expect(workflow).toContain("types: [labeled, synchronize]");
    expect(workflow).toContain(
      "if: contains(github.event.pull_request.labels.*.name, 'mobile-device-apk')",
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
