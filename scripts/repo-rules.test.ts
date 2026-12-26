import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { isolatedPath } from "./lib/fake-bin";

// The "Repo rules" workflow (24 Dec 2026): check:laws runs on a pull request merged into today's
// main, and starts again on every open pull request when main moves.
const scripts = resolve(import.meta.dir, "../.github/scripts");

const dirs: Array<string> = [];
afterAll(() => {
  for (const dir of dirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "repo-rules-"));
  dirs.push(dir);
  return dir;
}
function lines(file: string): Array<string> {
  return existsSync(file) ? readFileSync(file, "utf8").trim().split("\n") : [];
}

function git(cwd: string, ...args: Array<string>): string {
  const run = spawnSync(
    "git",
    ["-c", "user.name=t", "-c", "user.email=t@localhost", "-c", "commit.gpgsign=false", ...args],
    { cwd, encoding: "utf8" },
  );
  if (run.status !== 0) {
    throw new Error(`git ${args.join(" ")}: ${run.stderr}`);
  }
  return run.stdout.trim();
}
function commit(cwd: string, file: string, text: string): string {
  writeFileSync(join(cwd, file), text);
  git(cwd, "add", "-A");
  git(cwd, "commit", "-qm", file);
  return git(cwd, "rev-parse", "HEAD");
}

// check:laws here means: a file "rule" and a file "breaks-it" must not both exist. It writes down
// the files it saw and leaves a build behind, as the real one does. Then it moves main once if MOVE
// names a repository, or takes the repository in LOSE away.
const FAKE_BUN = `#!/usr/bin/env bash
[ "$1 $2" = "run check:laws" ] || exit 0
echo $(ls) $(cd packages/a/dist 2>/dev/null && ls) >> "$SEEN"
mkdir -p packages/a/dist && touch packages/a/dist/old-build
if [ -n "$MOVE" ] && [ ! -e "$MOVE/later" ]; then
  touch "$MOVE/later" && git -C "$MOVE" add -A && git -C "$MOVE" -c user.name=t -c user.email=t@localhost commit -qm later
fi
if [ -n "$LOSE" ]; then mv "$LOSE" "$LOSE-gone"; fi
! { [ -e rule ] && [ -e breaks-it ]; }
`;

/** A pull request that adds `file`, checked after main has added `onMain`. */
function rulesOnMain(file: string, onMain: string, during: "" | "move" | "lost" = "") {
  const dir = tempDir();
  const origin = join(dir, "origin");
  const clone = join(dir, "clone");
  git(dir, "init", "-q", "-b", "main", origin);
  commit(origin, ".gitignore", "dist/\n");
  commit(origin, "base", "base");
  git(origin, "checkout", "-qb", "pr");
  const head = commit(origin, file, "from the pull request");
  git(origin, "checkout", "-q", "main");
  git(dir, "clone", "-q", origin, clone);
  commit(origin, onMain, "from main");
  const seen = join(dir, "seen.txt");
  const run = spawnSync("bash", [join(scripts, "rules-on-main.sh")], {
    cwd: clone,
    encoding: "utf8",
    env: {
      PATH: isolatedPath(dir, { fakes: { bun: FAKE_BUN }, tools: ["git", "rm"] }),
      HEAD_SHA: head,
      SEEN: seen,
      MOVE: during === "move" ? origin : "",
      LOSE: during === "lost" ? origin : "",
    },
  });
  return { status: run.status, output: run.stdout, seen: lines(seen) };
}

describe("rules-on-main.sh", () => {
  test("checks the pull request with what main has added since", () => {
    const { status, seen } = rulesOnMain("feature", "other");
    expect(seen).toEqual(["base feature other"]);
    expect(status).toBe(0);
  });

  test("fails when the two pass apart and break the rules together", () => {
    const { status, output } = rulesOnMain("breaks-it", "rule");
    expect(status).toBe(1);
    expect(output).toContain("::error title=Repo rules::");
  });

  test("fails with what to do when the branch no longer merges", () => {
    const { status, output, seen } = rulesOnMain("same", "same");
    expect(status).toBe(1);
    expect(output).toContain("::error title=Clashes with main::");
    expect(seen).toEqual([]);
  });

  test("fails when it cannot read main, even after the rules passed", () => {
    const { status, seen } = rulesOnMain("feature", "other", "lost");
    expect(seen).toEqual(["base feature other"]);
    expect(status).not.toBe(0);
  });

  test("checks again when main moves while it runs", () => {
    const { status, seen } = rulesOnMain("feature", "other", "move");
    // No "old-build": what the first round built is from the older main (26 Dec 2026, PR 1813).
    expect(seen).toEqual(["base feature other", "base feature later other packages"]);
    expect(status).toBe(0);
  });
});

// Answers from responses.json by URL; an unknown URL fails, as a 404 does. Runs named in BUSY are
// refused until they have been asked for three times, as GitHub refuses a run that is still going.
const FAKE_GH = `#!/usr/bin/env bash
if [ "$2" = "-X" ]; then
  echo "\${4#repos/o/r/} $6 $8" >> "$ASKED"
  if [ -n "$BUSY" ] && [[ "$4" == *"/runs/$BUSY/"* ]] && [ "$(grep -c "runs/$BUSY/" "$ASKED")" -lt 3 ]; then exit 1; fi
  exit 0
fi
body=$(jq -ec --arg url "$2" '.[$url]' "$RESPONSES") || exit 1
printf '%s' "$body" | jq -r "$4"
`;
const runsOf = (sha: string) =>
  `repos/o/r/actions/workflows/repo-rules.yml/runs?event=pull_request&head_sha=${sha}&per_page=1`;
const pulls = "repos/o/r/pulls?state=open&base=main&per_page=100";
const HELD_A = "statuses/aaa state=failure context=📐 Repo rules";
const DAY_MS = 86_400_000;

function run(id: number, attempt = 1, daysOld = 0) {
  const created = new Date(Date.now() - daysOld * DAY_MS).toISOString().replace(/\.\d+Z$/, "Z");
  return { workflow_runs: [{ id, run_attempt: attempt, created_at: created }] };
}

function rerun(responses: object, env: Record<string, string> = {}) {
  const dir = tempDir();
  const file = join(dir, "responses.json");
  const asked = join(dir, "asked.txt");
  writeFileSync(file, JSON.stringify(responses));
  const { status, stdout } = spawnSync("bash", [join(scripts, "rerun-repo-rules.sh")], {
    encoding: "utf8",
    env: {
      PATH: isolatedPath(dir, { fakes: { gh: FAKE_GH }, tools: ["jq"] }),
      RESPONSES: file,
      ASKED: asked,
      BUSY: "",
      REPO: "o/r",
      ROUNDS: "3",
      WAIT_SECONDS: "0",
      ...env,
    },
  });
  return { status, stdout, asked: lines(asked).map((line) => line.trim()) };
}
const twoPulls = {
  [pulls]: [
    { number: 1, head: { sha: "aaa" } },
    { number: 2, head: { sha: "bbb" } },
  ],
  "repos/o/r/pulls/1": { head: { sha: "aaa" } },
  "repos/o/r/pulls/2": { head: { sha: "bbb" } },
  [runsOf("aaa")]: run(11),
  [runsOf("bbb")]: run(22),
};
const AGAIN_1 = "actions/runs/11/rerun";
const AGAIN_2 = "actions/runs/22/rerun";

describe("rerun-repo-rules.sh", () => {
  test("starts the check again once on every open pull request", () => {
    const { status, asked } = rerun(twoPulls);
    expect(asked).toEqual([AGAIN_1, AGAIN_2]);
    expect(status).toBe(0);
  });

  test("asks again for a run that was still going, and only for that one", () => {
    const { status, asked } = rerun(twoPulls, { BUSY: "11" });
    expect(asked).toEqual([AGAIN_1, AGAIN_2, AGAIN_1, AGAIN_1]);
    expect(status).toBe(0);
  });

  test("holds a pull request whose run GitHub never lets start again", () => {
    const { status, asked } = rerun(twoPulls, { BUSY: "11", ROUNDS: "1" });
    expect(asked).toEqual([AGAIN_1, HELD_A, AGAIN_2]);
    expect(status).toBe(0);
  });

  test("holds one that has used its 50 re-runs, or is over 30 days old, and not one just inside", () => {
    for (const spent of [run(11, 51), run(11, 1, 31)]) {
      expect(rerun({ ...twoPulls, [runsOf("aaa")]: spent }).asked).toEqual([HELD_A, AGAIN_2]);
    }
    for (const left of [run(11, 50), run(11, 1, 29)]) {
      expect(rerun({ ...twoPulls, [runsOf("aaa")]: left }).asked).toEqual([AGAIN_1, AGAIN_2]);
    }
  });

  test("a failed lookup holds that pull request and still reaches the next", () => {
    const { status, asked } = rerun({ ...twoPulls, [runsOf("aaa")]: undefined });
    expect(asked).toEqual([AGAIN_2, HELD_A]);
    expect(status).toBe(0);
  });

  test("never re-runs an old commit once a newer one is pushed", () => {
    const { asked } = rerun(
      { ...twoPulls, "repos/o/r/pulls/1": { head: { sha: "newer" } } },
      { ROUNDS: "2" },
    );
    expect(asked).not.toContain(AGAIN_1);
    expect(asked).toContain(AGAIN_2);
  });

  test("passes over a pull request that has no run yet", () => {
    const { status, asked } = rerun({ ...twoPulls, [runsOf("aaa")]: { workflow_runs: [] } });
    expect(asked).toEqual([AGAIN_2]);
    expect(status).toBe(0);
  });

  test("has nothing to do with no pull request open", () => {
    expect(rerun({ [pulls]: [] })).toMatchObject({ status: 0, asked: [] });
  });

  test("fails when GitHub cannot list the pull requests", () => {
    expect(rerun({}).status).toBe(1);
  });
});
