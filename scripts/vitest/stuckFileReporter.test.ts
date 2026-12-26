import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describePages, RunWatch } from "./stuckFileReporter";
import type { BrowserPage } from "./stuckFileReporter";

const repoRoot = resolve(import.meta.dir, "../..");
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const PLENTY = 8 * 1024 ** 3;
const LOW = 300 * 1024 ** 2;

/** Checks every five seconds from `from` up to `to`, as the reporter does, until one ends the run. */
function checkUntil(
  watch: RunWatch,
  from: number,
  to: number,
  free = PLENTY,
  each: (now: number) => void = () => {},
) {
  for (let now = from; now <= to; now += 5 * SECOND) {
    each(now);
    const reason = watch.check(now, free);
    if (reason !== null) {
      return { reason, now };
    }
  }
  return null;
}

describe("when a run is ended", () => {
  test("a file that runs for 15 minutes while its tests keep finishing is left alone", () => {
    const watch = new RunWatch(0);
    const ended = checkUntil(watch, 0, 15 * MINUTE, PLENTY, (now) =>
      watch.progressed("migrations.spec.ts", now),
    );
    expect(ended).toBeNull();
  });

  test("a file silent for five minutes ends the run, though others still make progress", () => {
    const watch = new RunWatch(0);
    watch.progressed("stuck.test.ts", 0);
    const ended = checkUntil(watch, 0, 15 * MINUTE, PLENTY, (now) =>
      watch.progressed("busy.test.ts", now),
    );
    expect(ended).toEqual({
      now: 5 * MINUTE,
      reason:
        "Test run ended: no progress for 300 s. Files running, the most silent first:\n" +
        "  stuck.test.ts: silent for 300 s, running for 300 s\n" +
        "  busy.test.ts: silent for 0 s, running for 300 s",
    });
  });

  test("a run that never closes after its last file ends too", () => {
    const watch = new RunWatch(0);
    watch.progressed("last.test.ts", 0);
    watch.ended("last.test.ts", MINUTE);
    const ended = checkUntil(watch, 0, 15 * MINUTE);
    expect(ended?.now).toBe(6 * MINUTE);
    expect(ended?.reason).toEndWith("\n  (none)");
  });

  test("a file no event ever named is listed once every other file has ended", () => {
    const watch = new RunWatch(0);
    watch.planned(["done.stories.tsx", "held.stories.tsx"], 0);
    watch.progressed("done.stories.tsx", 0);
    watch.ended("done.stories.tsx", MINUTE);
    expect(checkUntil(watch, 0, 15 * MINUTE)?.reason).toBe(
      "Test run ended: no progress for 300 s. Files running, the most silent first:\n" +
        "  (none)\n" +
        "Files never reported as started (a stuck browser page may hold one):\n" +
        "  held.stories.tsx",
    );
  });

  test("a long list of files not started is cut to ten names and a count", () => {
    const watch = new RunWatch(0);
    watch.planned(
      Array.from({ length: 12 }, (_, index) => `file-${index}.test.ts`),
      0,
    );
    const reason = checkUntil(watch, 0, 15 * MINUTE)?.reason;
    expect(reason).toContain("\n  file-9.test.ts\n  and 2 more");
    expect(reason).not.toContain("file-10.test.ts");
  });

  test("low memory ends the run on the third check in a row, not on a passing dip", () => {
    const watch = new RunWatch(0);
    watch.progressed("leak.test.ts", 0);
    expect(watch.check(5 * SECOND, LOW)).toBeNull();
    expect(watch.check(10 * SECOND, LOW)).toBeNull();
    expect(watch.check(15 * SECOND, PLENTY)).toBeNull();
    expect(watch.check(20 * SECOND, LOW)).toBeNull();
    expect(watch.check(25 * SECOND, LOW)).toBeNull();
    expect(watch.check(30 * SECOND, LOW)).toBe(
      "Test run ended: only 300 MB of memory is left. Files running, the most silent first:\n" +
        "  leak.test.ts: silent for 30 s, running for 30 s",
    );
  });

  test("a check that comes late, after the main process was blocked, starts the clock again", () => {
    const watch = new RunWatch(0);
    watch.progressed("app.test.ts", 0);
    expect(watch.check(6 * MINUTE, PLENTY)).toBeNull();
    expect(checkUntil(watch, 6 * MINUTE, 20 * MINUTE)?.now).toBe(11 * MINUTE);
  });
});

describe("where the browser pages stopped", () => {
  test("each page says it, and a page that fails to answer does not hide the others", async () => {
    const answers: BrowserPage = { evaluate: () => Promise.resolve("  a.stories.tsx") };
    const closed: BrowserPage = { evaluate: () => Promise.reject(new Error("page closed")) };
    const text = await describePages([closed, answers]);
    expect(text).toContain("Browser page 1:\n  no answer: Error: page closed");
    expect(text).toContain("Browser page 2:\n  a.stories.tsx");
  });

  test("a page that never answers is given up on", async () => {
    const silent: BrowserPage = { evaluate: () => new Promise(() => {}) };
    expect(await describePages([silent])).toContain("no answer from the page");
  });

  test("a run without a browser says nothing", async () => {
    expect(await describePages([])).toBe("");
  });
});

test("a real run with files that block their thread ends itself and names them", () => {
  const run = spawnSync("bunx", ["vp", "test", "run", "--root", "scripts/__fixtures__/stuck-run"], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: 60_000,
  });
  expect(run.status).toBe(1);
  expect(run.stderr).toContain("Test run ended: no progress for 3 s.");
  expect(run.stderr).toContain("  spins.case.ts: silent for ");
  expect(run.stderr).toContain("  spins-on-import.case.ts: silent for ");
  expect(run.stderr).not.toContain("  finishes.case.ts");
}, 90_000);

test.each([
  "apps/web/vite.config.mts",
  "apps/backend/vitest.config.ts",
  "packages/ui/vitest.config.ts",
])("%s names it among its GitHub reporters", (config) => {
  const text = readFileSync(resolve(repoRoot, config), "utf8");
  expect(text).toMatch(
    /process\.env\.GITHUB_ACTIONS\s*\? \["default", "github-actions", "\.\.\/\.\.\/scripts\/vitest\/stuckFileReporter\.ts"\]/,
  );
});
