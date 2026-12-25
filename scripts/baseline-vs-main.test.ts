import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  baselineRaises,
  compareBaselines,
  parseRenames,
  renamesSince,
} from "./lib/baseline-vs-main";

describe("compareBaselines (a ratchet baseline may only shrink)", () => {
  test("a higher allowance and a new file are raises", () => {
    expect(compareBaselines({ "a.md": 2 }, { "a.md": 3, "b.md": 1 })).toEqual([
      "a.md: 2 on main, 3 here",
      "b.md: 0 on main, 1 here",
    ]);
  });

  test("an equal or lower allowance and a removed file pass", () => {
    expect(compareBaselines({ "a.md": 2, "b.md": 4 }, { "a.md": 2, "b.md": 1 })).toEqual([]);
  });
});

describe("compareBaselines follows a moved file", () => {
  test("a file moved with its allowance unchanged passes", () => {
    expect(
      compareBaselines({ "old/a.ts": 7 }, { "new/a.ts": 7 }, { "new/a.ts": "old/a.ts" }),
    ).toEqual([]);
  });

  test("a moved file whose allowance grows is a raise, measured against the old allowance", () => {
    expect(
      compareBaselines({ "old/a.ts": 7 }, { "new/a.ts": 8 }, { "new/a.ts": "old/a.ts" }),
    ).toEqual(["new/a.ts: 7 on main (moved from old/a.ts), 8 here"]);
  });

  test("the old allowance moves once: if the old path keeps its entry, the new path gets none", () => {
    expect(
      compareBaselines(
        { "old/a.ts": 7 },
        { "old/a.ts": 7, "new/a.ts": 1 },
        { "new/a.ts": "old/a.ts" },
      ),
    ).toEqual(["new/a.ts: 0 on main, 1 here"]);
  });

  test("a new file that was not moved still counts as a raise", () => {
    expect(compareBaselines({ "old/a.ts": 7 }, { "new/b.ts": 1 }, {})).toEqual([
      "new/b.ts: 0 on main, 1 here",
    ]);
  });
});

describe("parseRenames", () => {
  test("maps each renamed path to where it came from and ignores other changes", () => {
    expect(
      parseRenames(
        "M\tscripts/x.ts\nR065\tapps/mobile/src/copy/selfAssessment.ts\tpackages/copy/src/selfAssessment.ts\nA\tnew.ts\nD\told.ts\n",
      ),
    ).toEqual({ "packages/copy/src/selfAssessment.ts": "apps/mobile/src/copy/selfAssessment.ts" });
  });
});

describe("compareBaselines does not add a stale entry to a moved file's allowance", () => {
  test("a stale main entry at the new path is not added to the moved allowance", () => {
    expect(
      compareBaselines(
        { "old/a.ts": 7, "new/a.ts": 3 },
        { "new/a.ts": 10 },
        { "new/a.ts": "old/a.ts" },
      ),
    ).toEqual(["new/a.ts: 7 on main (moved from old/a.ts), 10 here"]);
  });
});

describe("renamesSince reads a real git move", () => {
  test("a file moved in the working tree maps from its new path to its old one", () => {
    const dir = mkdtempSync(join(tmpdir(), "baseline-renames-"));
    try {
      const git = (...args: Array<string>) =>
        execFileSync("git", args, { cwd: dir, stdio: ["ignore", "pipe", "ignore"] });
      git("init", "-q");
      git("config", "user.email", "test@example.invalid");
      git("config", "user.name", "Test");
      mkdirSync(join(dir, "old"));
      writeFileSync(join(dir, "old", "a.ts"), "export const words = 'a sentence that moves';\n");
      writeFileSync(join(dir, "stays.ts"), "export const stays = 1;\n");
      git("add", "-A");
      git("commit", "-q", "-m", "start");
      mkdirSync(join(dir, "new"));
      git("mv", "old/a.ts", "new/a.ts");
      expect(renamesSince(dir, "HEAD")).toEqual({ "new/a.ts": "old/a.ts" });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

/** A branch cut from a main that allows `a.ts` 2, after which main lowers it to 0. */
const onStaleBranch = (check: (dir: string, commit: (allowed: number) => void) => void) => {
  const dir = mkdtempSync(join(tmpdir(), "baseline-raises-"));
  try {
    const git = (...args: Array<string>) =>
      execFileSync("git", args, { cwd: dir, stdio: ["ignore", "pipe", "ignore"] });
    const commit = (allowed: number) => {
      writeFileSync(join(dir, "baseline.json"), JSON.stringify({ "a.ts": allowed }));
      git("add", "-A");
      git("commit", "-q", "--allow-empty", "-m", `allow ${allowed}`);
    };
    git("init", "-q");
    git("config", "user.email", "test@example.invalid");
    git("config", "user.name", "Test");
    commit(2);
    git("branch", "feature");
    commit(0);
    git("update-ref", "refs/remotes/origin/main", "HEAD");
    git("checkout", "-q", "feature");
    check(dir, commit);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

describe("baselineRaises compares with where the branch left main", () => {
  test("a baseline lowered on main since is not a raise here", () => {
    onStaleBranch((dir) => {
      expect(baselineRaises("baseline.json", { "a.ts": 2 }, dir)).toEqual({ raises: [] });
    });
  });

  test("a raise made here is still caught, committed or not", () => {
    onStaleBranch((dir, commit) => {
      const raised = { raises: ["a.ts: 2 on main, 3 here"] };
      expect(baselineRaises("baseline.json", { "a.ts": 3 }, dir)).toEqual(raised);
      commit(3);
      expect(baselineRaises("baseline.json", { "a.ts": 3 }, dir)).toEqual(raised);
    });
  });
});
