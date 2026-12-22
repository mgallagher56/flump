import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { isolatedPath } from "./lib/fake-bin";

// .github/scripts/already-tested.sh decides whether a push to main skips the CI jobs a pull request
// run already did, so every doubtful answer must come out as tested=false.
const script = resolve(import.meta.dir, "../.github/scripts/already-tested.sh");
const REPO_ID = 7;
const TREE = "a".repeat(40);

// Answers `gh api <url> --jq <filter>` from responses.json. An unknown URL fails, as a 404 does.
const FAKE_GH = `#!/usr/bin/env bash
[ "$1" = "api" ] && [ "$3" = "--jq" ] || exit 9
body=$(jq -ec --arg url "$2" '.[$url]' "$RESPONSES") || exit 1
printf '%s' "$body" | jq -r "$4"
`;

const dirs: Array<string> = [];
afterAll(() => {
  for (const dir of dirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const greenRun = {
  path: ".github/workflows/ci-pipeline.yml",
  event: "pull_request",
  status: "completed",
  conclusion: "success",
};
const urls = {
  commit: "repos/o/r/git/commits/after",
  lockBefore: "repos/o/r/contents/bun.lock?ref=before",
  lockAfter: "repos/o/r/contents/bun.lock?ref=after",
  artifacts: `repos/o/r/actions/artifacts?name=tested-tree-${TREE}&per_page=20`,
  run: "repos/o/r/actions/runs/11",
};
const suites = "repos/o/r/actions/runs/11/artifacts?per_page=100";
const all = "tested=true\ne2e=true\nstories=true\nmobile=true\n";
const artifact = (id: number, head = REPO_ID) => ({
  workflow_run: { id, repository_id: REPO_ID, head_repository_id: head },
});
const passed = {
  [urls.commit]: { tree: { sha: TREE } },
  [urls.lockBefore]: { sha: "lock1" },
  [urls.lockAfter]: { sha: "lock1" },
  [urls.artifacts]: { artifacts: [artifact(11)] },
  [urls.run]: greenRun,
  [suites]: {
    artifacts: ["e2e", "stories", "mobile"].map((name) => ({
      name: `tested-suite-${name}`,
    })),
  },
};

function verdict(responses: object) {
  const dir = mkdtempSync(join(tmpdir(), "already-tested-"));
  dirs.push(dir);
  const file = join(dir, "responses.json");
  writeFileSync(file, JSON.stringify(responses));
  const result = spawnSync("bash", [script], {
    encoding: "utf8",
    env: {
      PATH: isolatedPath(dir, { fakes: { gh: FAKE_GH }, tools: ["jq"] }),
      RESPONSES: file,
      REPO: "o/r",
      REPO_ID: String(REPO_ID),
      BEFORE: "before",
      SHA: "after",
    },
  });
  expect(result.status).toBe(0);
  return result.stdout;
}

describe("already-tested.sh", () => {
  test("a green pull request run on the same tree counts", () => {
    expect(verdict(passed)).toBe(all);
  });

  test("a later green run counts when an earlier one on the same tree failed", () => {
    expect(
      verdict({
        ...passed,
        [urls.artifacts]: { artifacts: [artifact(10), artifact(11)] },
        "repos/o/r/actions/runs/10": { ...greenRun, conclusion: "failure" },
      }),
    ).toBe(all);
  });

  test("a suite the pull request run skipped is not tested: a docs-only PR on a broken main", () => {
    expect(verdict({ ...passed, [suites]: { artifacts: [{ name: "sbom-workspace" }] } })).toBe(
      "tested=true\ne2e=false\nstories=false\nmobile=false\n",
    );
    expect(
      verdict({ ...passed, [suites]: { artifacts: [{ name: "tested-suite-stories" }] } }),
    ).toBe("tested=true\ne2e=false\nstories=true\nmobile=false\n");
  });

  test("an unreadable artifact list counts no path-filtered suite", () => {
    const { [suites]: _, ...rest } = passed;
    expect(verdict(rest)).toBe("tested=true\ne2e=false\nstories=false\nmobile=false\n");
  });

  test("no run tested this tree: main moved before the merge", () => {
    expect(verdict({ ...passed, [urls.artifacts]: { artifacts: [] } })).toBe("tested=false\n");
  });

  test("a fork's artifact never counts", () => {
    expect(verdict({ ...passed, [urls.artifacts]: { artifacts: [artifact(11, 99)] } })).toBe(
      "tested=false\n",
    );
  });

  for (const [name, change] of [
    ["failed", { conclusion: "failure" }],
    ["was cancelled", { conclusion: "cancelled" }],
    ["is still going", { status: "in_progress", conclusion: null }],
    ["is another workflow", { path: ".github/workflows/backup.yml" }],
    ["was not for a pull request", { event: "push" }],
  ] as const) {
    test(`a run that ${name} does not count`, () => {
      expect(verdict({ ...passed, [urls.run]: { ...greenRun, ...change } })).toBe("tested=false\n");
    });
  }

  test("a changed bun.lock runs everything", () => {
    expect(verdict({ ...passed, [urls.lockAfter]: { sha: "lock2" } })).toBe("tested=false\n");
  });

  test("any GitHub error runs everything", () => {
    for (const url of Object.values(urls)) {
      const responses = Object.fromEntries(Object.entries(passed).filter(([key]) => key !== url));
      expect(verdict(responses), url).toBe("tested=false\n");
    }
  });
});
