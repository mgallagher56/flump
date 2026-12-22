import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { isolatedPath } from "./lib/fake-bin";

// .github/scripts/release-ready.sh gives the release pull request main's own CI result. The owner
// reads that pull request's tick as "safe to release", so only a green main may come out green.
const script = resolve(import.meta.dir, "../.github/scripts/release-ready.sh");

// Answers `gh api <url> --jq <filter>` from responses.json (an unknown URL fails, as a 404 does)
// and writes down what `gh api -X POST` sends.
const FAKE_GH = `#!/usr/bin/env bash
if [ "$2" = "-X" ]; then
  [ "$8" = "context=Main is green" ] || exit 9
  echo "\${4##*/} \${6#state=}" >> "$POSTED"
  exit 0
fi
body=$(jq -ec --arg url "$2" '.[$url]' "$RESPONSES") || exit 1
printf '%s' "$body" | jq -r "$4"
`;

const dirs: Array<string> = [];
afterAll(() => {
  for (const dir of dirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const urls = {
  main: "repos/o/r/commits/main",
  mark: "repos/o/r/commits/new/status",
  pull: "repos/o/r/pulls?state=open&base=main&head=o:release-please--branches--main",
};
const github = {
  [urls.main]: { sha: "new" },
  [urls.mark]: { statuses: [] },
  [urls.pull]: [{ head: { sha: "release" } }],
};

/** Runs the script and returns the marks it made, as "commit state". */
function marks(mode: string, env: Record<string, string> = {}, responses: object = github) {
  const dir = mkdtempSync(join(tmpdir(), "release-ready-"));
  dirs.push(dir);
  const file = join(dir, "responses.json");
  const posted = join(dir, "posted.txt");
  writeFileSync(file, JSON.stringify(responses));
  writeFileSync(posted, "");
  const { status } = spawnSync("bash", [script, mode], {
    encoding: "utf8",
    env: {
      PATH: isolatedPath(dir, { fakes: { gh: FAKE_GH }, tools: ["jq"] }),
      RESPONSES: file,
      POSTED: posted,
      REPO: "o/r",
      ...env,
    },
  });
  return {
    ok: status === 0,
    posted: readFileSync(posted, "utf8").trim().split("\n").filter(Boolean),
  };
}
const end = (sha: string, ...results: Array<string>) =>
  marks("end", { SHA: sha, RESULTS: JSON.stringify(results) }).posted;
const mainMarked = (state: string) => ({
  ...github,
  [urls.mark]: {
    statuses: [
      { context: "other", state: "failure" },
      { context: "Main is green", state },
    ],
  },
});

describe("release-ready.sh", () => {
  test("a run starting on main takes the tick away, whatever the last mark was", () => {
    expect(marks("start", { SHA: "new" }, mainMarked("success")).posted).toEqual([
      "release pending",
    ]);
  });

  test("main's run ending marks its commit and the release pull request", () => {
    expect(end("new", "success", "skipped")).toEqual(["new success", "release success"]);
    for (const result of ["failure", "cancelled"]) {
      expect(end("new", "success", result), result).toEqual(["new failure", "release failure"]);
    }
    expect(end("new")).toEqual(["new failure", "release failure"]);
  });

  test("an older run says nothing about the release: main has moved on", () => {
    expect(end("old", "success")).toEqual(["old success"]);
    expect(marks("start", { SHA: "old" }).posted).toEqual([]);
  });

  test("a rewritten pull request takes main's mark, and is pending until there is one", () => {
    expect(marks("rewrite").posted).toEqual(["release pending"]);
    expect(marks("rewrite", {}, mainMarked("success")).posted).toEqual(["release success"]);
    expect(marks("rewrite", {}, mainMarked("failure")).posted).toEqual(["release failure"]);
  });

  test("no open release pull request is fine", () => {
    expect(marks("rewrite", {}, { ...github, [urls.pull]: [] })).toEqual({ ok: true, posted: [] });
  });

  test("a GitHub error fails the job and marks nothing", () => {
    for (const url of Object.values(urls)) {
      const responses = Object.fromEntries(Object.entries(github).filter(([key]) => key !== url));
      expect(marks("rewrite", {}, responses), url).toEqual({ ok: false, posted: [] });
    }
  });
});
