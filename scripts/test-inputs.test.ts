import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

/**
 * Turbo replays a task's last pass when none of its input files changed. By default those are the
 * workspace's own files and its dependencies', so a test that reads another app's source passes
 * from the cache whatever that app changes, and the failure is first seen on main (PR 1596, 23
 * December 2026). Each such file must be in the task's `inputs`. And a workspace whose tests are in
 * no task CI runs is never tested at all (packages/copy and packages/business-details, same day).
 *
 * This reads the paths written out in test files. It cannot see one built from a variable or a
 * template, nor one read by a helper or the code under test: declare those by hand. A
 * folder counts as covered when an input is inside it, as a test may read only part of it.
 */
const repoRoot = resolve(import.meta.dir, "..");
const read = (file: string) => readFileSync(resolve(repoRoot, file), "utf8");

interface Manifest {
  name: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

interface TurboConfig {
  tasks: Record<string, { inputs?: Array<string>; dependsOn?: Array<string> }>;
}

function isTurboConfig(value: unknown): value is TurboConfig {
  return typeof value === "object" && value !== null && "tasks" in value;
}

const tracked = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
  cwd: repoRoot,
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
}).split("\n");

const testFiles = tracked.filter(
  (file) =>
    /^(apps|packages)\/.*\.(test|spec)\.tsx?$/.test(file) && existsSync(resolve(repoRoot, file)),
);
const workspaceOf = (file: string) => file.split("/").slice(0, 2).join("/");
const workspaces = [...new Set(testFiles.map(workspaceOf))];

const manifests = new Map<string, Manifest>(
  tracked.flatMap((file): Array<[string, Manifest]> =>
    /^(apps|packages)\/[^/]+\/package\.json$/.test(file)
      ? [[workspaceOf(file), JSON.parse(read(file))]]
      : [],
  ),
);

/** The specs that run in a task of their own, so only that task's inputs must hold their reads. */
const OWN_TASK: Readonly<Record<string, string>> = {
  "apps/backend/test/contract/route-inventory.spec.ts": "test:web-calls",
};

/** The Playwright specs: apps/e2e has no Turbo test task. Its jobs start Playwright, uncached. */
const NOT_IN_TURBO = new Set(["apps/e2e"]);

/** The web tasks that load its vite.config.mts beside `test:coverage`. */
const STORYBOOK_TASKS = ["test:storybook", "test:storybook:dark", "build-storybook:test"];

/** The Turbo task CI runs for a workspace's tests: Jest in Mobile checks, Vitest elsewhere. */
const ciTask = (workspace: string) => (workspace === "apps/mobile" ? "test" : "test:coverage");

function turboTask(workspace: string, task: string) {
  const file = `${workspace}/turbo.json`;
  if (!existsSync(resolve(repoRoot, file))) {
    return;
  }
  const config = Bun.JSONC.parse(read(file));
  if (!isTurboConfig(config)) {
    throw new Error(`${file} has no tasks`);
  }
  return config.tasks[task];
}

const inputsOf = (workspace: string, task: string): Array<string> =>
  (turboTask(workspace, task)?.inputs ?? []).flatMap((input) =>
    input.startsWith("$TURBO_ROOT$/") ? [input.slice("$TURBO_ROOT$/".length)] : [],
  );

/** Workspaces a task names in `dependsOn`, as the web's does `backend#build`: hashed too. */
const hashedByTask = (workspace: string, task: string): Array<string> =>
  (turboTask(workspace, task)?.dependsOn ?? []).flatMap((entry) => {
    const name = /^([^#]+)#build$/.exec(entry)?.[1];
    return [...manifests].flatMap(([dir, manifest]) => (manifest.name === name ? [dir] : []));
  });

/** A workspace and every workspace it depends on: Turbo hashes these through `^build`. */
function hashedWithoutInputs(workspace: string, seen = new Set<string>()): Set<string> {
  if (seen.has(workspace)) {
    return seen;
  }
  seen.add(workspace);
  const { dependencies, devDependencies } = manifests.get(workspace) ?? { name: "" };
  const names = { ...dependencies, ...devDependencies };
  for (const [other, { name }] of manifests) {
    if (names[name]?.startsWith("workspace:")) {
      hashedWithoutInputs(other, seen);
    }
  }
  return seen;
}

/** Paths a test names (other than in an import, a mock or an expected message) outside its own workspace that exist: files, and folders below an app's root. */
function outsideReads(file: string, source: string): Array<string> {
  const code = source
    .split("\n")
    .filter((line) => !/^\s*(\*|\/\/|\/\*|import\b)|\bfrom ["']|\bmock\(|\.toContain\(/.test(line))
    .join("\n");
  const named = [
    // "../../../../mobile/src/navigation/" and "apps/web/app"
    ...[...code.matchAll(/["'`]([\w.@$/-]+\/[\w.@$/-]*)["'`]/g)].map(([, path = ""]) => path),
    // join(root, "..", "marketing", "src")
    ...[...code.matchAll(/(?:["'][\w.-]+["']\s*,\s*)+["'][\w./-]+["']/g)].map(([list]) =>
      [...list.matchAll(/["']([\w./-]+)["']/g)].map(([, part = ""]) => part).join("/"),
    ),
  ];
  const own = workspaceOf(file);
  const found = new Set<string>();
  for (const path of named) {
    // A name such as `root` may be any folder above the test, so try each one.
    for (let from = dirname(file); ; from = dirname(from)) {
      const target = relative(repoRoot, resolve(repoRoot, from, path));
      const outside = !target.startsWith("..") && !`${target}/`.startsWith(`${own}/`);
      const deepEnough = /^(apps|packages)\/[^/]+\/.|^(docs|scripts)\/./.test(target);
      if (outside && deepEnough && existsSync(join(repoRoot, target))) {
        found.add(target);
      }
      if (from === ".") {
        break;
      }
    }
  }
  // An import that climbs out: only from the test's own folder, and without its extension.
  for (const [, path = ""] of source.matchAll(/\bfrom ["'](\.\.\/[^"']+)["']/g)) {
    const target = relative(repoRoot, resolve(repoRoot, dirname(file), path));
    if (workspaceOf(target) !== own) {
      const module = ["", ".ts", ".tsx", "/index.ts"].find((end) =>
        existsSync(join(repoRoot, target + end)),
      );
      if (module !== undefined) {
        found.add(target + module);
      }
    }
  }
  return [...found];
}

const isFolder = (path: string) => statSync(resolve(repoRoot, path)).isDirectory();

const isCovered = (path: string, globs: ReadonlyArray<string>) =>
  globs.some(
    (glob) =>
      new Bun.Glob(glob).match(path) ||
      (isFolder(path) &&
        (new Bun.Glob(glob).match(`${path}/file.tsx`) || glob.startsWith(`${path}/`))),
  );

describe("CI runs every workspace's tests, and re-runs them when a file they read changes", () => {
  test("every workspace with tests has the task CI runs", () => {
    const missing = workspaces.filter(
      (workspace) =>
        !NOT_IN_TURBO.has(workspace) && !manifests.get(workspace)?.scripts?.[ciTask(workspace)],
    );
    expect(missing).toEqual([]);
  });

  test("CI runs those tasks for every workspace", () => {
    const ci = read(".github/workflows/ci-pipeline.yml");
    expect(ci).toContain(
      "bunx turbo run test:coverage test:web-calls --concurrency=2 ${{ matrix.filter }}",
    );
    // The two shards together are every workspace.
    expect(ci).toContain('filter: "--filter=@flump/web"');
    expect(ci).toContain('filter: "--filter=!@flump/web"');
    expect(ci).toContain("bunx turbo run test --filter=@flump/mobile");
  });

  test("a spec with a task of its own is left out of the main one, and runs in its own", () => {
    for (const [file, task] of Object.entries(OWN_TASK)) {
      const workspace = workspaceOf(file);
      const scripts = manifests.get(workspace)?.scripts ?? {};
      const project = /^vp test run --project ([\w-]+)$/.exec(scripts[task] ?? "")?.[1];
      expect(project).toBeDefined();
      expect(scripts["test:coverage"]).toContain("--project");
      expect(scripts["test:coverage"]).not.toContain(`--project ${project}`);
      expect(read(`${workspace}/vitest.config.ts`)).toContain(file.slice(workspace.length + 1));
    }
  });

  test("finds a path however a test writes it", () => {
    const file = "apps/web/app/example.test.ts";
    for (const source of [
      'new URL("../../mobile/src/navigation/", import.meta.url)',
      'join(appRoot, "..", "mobile", "src", "navigation")',
      'join(REPO, "apps/mobile/src/navigation")',
    ]) {
      expect(outsideReads(file, source)).toEqual(["apps/mobile/src/navigation"]);
    }
    expect(outsideReads(file, 'import { a } from "../../../scripts/lib/app-version";')).toEqual([
      "scripts/lib/app-version.ts",
    ]);
    expect(outsideReads(file, 'join(appRoot, "app", "routes")')).toEqual([]);
    expect(isCovered("apps/mobile/src/navigation", ["apps/marketing/src/**"])).toBe(false);
    expect(isCovered("apps/mobile/src/navigation", ["apps/mobile/src/navigation/**"])).toBe(true);
  });

  test("every file a test names outside its workspace is in its task's Turbo hash", () => {
    const missing = testFiles.flatMap((file) => {
      const workspace = workspaceOf(file);
      if (NOT_IN_TURBO.has(workspace)) {
        return [];
      }
      const task = OWN_TASK[file] ?? ciTask(workspace);
      const hashed = hashedWithoutInputs(workspace);
      for (const other of hashedByTask(workspace, task)) {
        hashedWithoutInputs(other, hashed);
      }
      const globs = inputsOf(workspace, task);
      return outsideReads(file, read(file)).flatMap((path) =>
        hashed.has(workspaceOf(path)) || isCovered(path, globs)
          ? []
          : [`${file} reads ${path}: add it to ${task} in ${workspace}/turbo.json`],
      );
    });
    expect(missing).toEqual([]);
  });

  test("every repo script a Vitest config loads is in its tasks' Turbo hash", () => {
    const configs = tracked.filter((file) =>
      /^(apps|packages)\/[^/]+\/(vite|vitest)\.config\.m?ts$/.test(file),
    );
    const loaded = configs.flatMap((file) =>
      [...read(file).matchAll(/["']\.\.\/\.\.\/(scripts\/[^"']+)["']/g)].map(([, path = ""]) => ({
        workspace: workspaceOf(file),
        path: path.endsWith(".ts") ? path : `${path}.ts`,
      })),
    );
    expect(loaded.length).toBeGreaterThan(3);
    const own = Object.entries(OWN_TASK).map(([file, task]) => ({
      workspace: workspaceOf(file),
      task,
    }));
    const missing = loaded.flatMap(({ workspace, path }) => {
      const tasks = [
        ciTask(workspace),
        ...own.flatMap((o) => (o.workspace === workspace ? [o.task] : [])),
        ...(workspace === "apps/web" ? STORYBOOK_TASKS : []),
      ];
      return tasks.flatMap((task) =>
        isCovered(path, inputsOf(workspace, task)) ? [] : [`${workspace} ${task}: ${path}`],
      );
    });
    expect(missing).toEqual([]);
  });

  // The phone app may not depend on @repo/ui, so it compiles a few of its files by path
  // (jest.config.js, tsconfig.json, OrbGroup.styles.ts), and its tests read a few more. They are in
  // the inputs of its test, check-types and export tasks. Its turbo.json takes no comments
  // (apps/mobile/typeDeclarations.test.ts reads it as plain JSON), so the reason is here.
  test("every web component file Jest maps for the phone is in its Turbo hash", () => {
    const mapped = [...read("apps/mobile/jest.config.js").matchAll(/packages\/ui\/src\/[\w./-]+/g)];
    expect(mapped.length).toBeGreaterThan(0);
    const missing = ["test", "check-types", "export"].flatMap((task) => {
      const globs = inputsOf("apps/mobile", task);
      return mapped.flatMap(([path]) => (isCovered(path, globs) ? [] : [`${task}: ${path}`]));
    });
    expect(missing).toEqual([]);
  });

  test("every outside file the phone's code and tests import is in its type check's Turbo hash", () => {
    const hashed = hashedWithoutInputs("apps/mobile");
    const globs = inputsOf("apps/mobile", "check-types");
    const imported = tracked
      .filter((file) => /^apps\/mobile\/.*\.tsx?$/.test(file))
      .flatMap((file) =>
        [...read(file).matchAll(/(?:from|import\()\s*["'](\.[^"']+)["']/g)].map(([, path = ""]) =>
          relative(repoRoot, resolve(repoRoot, dirname(file), path)),
        ),
      )
      .filter((path) => !path.startsWith("apps/mobile/") && !hashed.has(workspaceOf(path)))
      .map((path) => (/\.(tsx?|js|json)$/.test(path) ? path : `${path}.ts`));
    expect(imported.length).toBeGreaterThan(1);
    expect(imported.filter((path) => !isCovered(path, globs))).toEqual([]);
  });

  test("the Mobile checks job runs for every file the phone's tests declare", () => {
    const pattern = /grep -E '(\^apps\/mobile\/[^']+)'/.exec(
      read(".github/workflows/ci-pipeline.yml"),
    )?.[1];
    const runsFor = new RegExp(pattern ?? "$^");
    const inputs = inputsOf("apps/mobile", "test").map((input) => input.replace("**", "file.ts"));
    expect(inputs.length).toBeGreaterThan(5);
    const dependencies = [...hashedWithoutInputs("apps/mobile")].map((dir) => `${dir}/file.ts`);
    expect([...inputs, ...dependencies].filter((path) => !runsFor.test(path))).toEqual([]);
  });
});
