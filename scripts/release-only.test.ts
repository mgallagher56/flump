import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { isolatedPath } from "./lib/fake-bin";

// .github/scripts/release-only.sh decides whether the release pull request skips most CI jobs, so
// anything but version numbers and changelogs must come out as tested=false.
const script = resolve(import.meta.dir, "../.github/scripts/release-only.sh");

// Answers `gh api <the pull request's files> --jq <filter>` from files.json.
const FAKE_GH = `#!/usr/bin/env bash
[ "$2" = "repos/o/r/pulls/5/files?per_page=100" ] && [ "$3" = "--jq" ] || exit 9
jq -r "$4" "$FILES"
`;

const dirs: Array<string> = [];
afterAll(() => {
  for (const dir of dirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const file = (filename: string, patch?: string, status = "modified") => ({
  filename,
  status,
  changes: patch?.split("\n").filter((line) => /^[+-]/.test(line)).length ?? 2,
  ...(patch !== undefined && { patch }),
});
const bump =
  '@@ -1,4 +1,4 @@\n {\n-  "version": "2.1.0",\n+  "version": "2.2.0",\n   "private": true';
const release = [
  file(
    ".release-please-manifest.json",
    '@@ -1,3 +1,3 @@\n {\n-  "apps/web": "1.72.0",\n-  "apps/backend": "2.1.0"\n+  "apps/web": "1.73.0",\n+  "apps/backend": "2.2.0"\n }',
  ),
  file("apps/web/CHANGELOG.md", "@@ -1 +1,2 @@\n+### Features"),
  file("apps/web/package.json", bump),
  file("bun.lock", '@@ -9 +9 @@\n-      "version": "2.1.0",\n+      "version": "2.2.0",'),
];

function verdict(files: unknown) {
  const dir = mkdtempSync(join(tmpdir(), "release-only-"));
  dirs.push(dir);
  const path = join(dir, "files.json");
  writeFileSync(path, typeof files === "string" ? files : JSON.stringify(files));
  const result = spawnSync("bash", [script], {
    encoding: "utf8",
    env: {
      PATH: isolatedPath(dir, { fakes: { gh: FAKE_GH }, tools: ["jq"] }),
      FILES: path,
      REPO: "o/r",
      PR: "5",
    },
  });
  expect(result.status).toBe(0);
  return result.stdout;
}

describe("release-only.sh", () => {
  test("versions and changelogs alone skip", () => {
    expect(verdict(release)).toBe("tested=true\ne2e=true\nstories=true\nmobile=true\n");
  });

  for (const [name, extra] of [
    ["code", file("apps/web/app/root.tsx", bump)],
    ["a workflow", file(".github/workflows/ci-pipeline.yml", bump)],
    ["a dependency", file("apps/web/package.json", `${bump}\n+    "left-pad": "1.0.0"`)],
    ["a locked package", file("bun.lock", '@@ -9 +9 @@\n+    "x": ["x@1.0.0", "", {}],')],
    ["a file whose diff GitHub leaves out", file("bun.lock")],
    ["a cut-off diff", { ...file("bun.lock", bump), changes: 500 }],
    ["an empty diff", file("bun.lock", "")],
    ["a renamed file", file("apps/web/package.json", bump, "renamed")],
    ["a new changelog", file("apps/new/CHANGELOG.md", "+x", "added")],
  ] as const) {
    test(`${name} runs everything`, () => {
      expect(verdict([...release, extra])).toBe("tested=false\n");
    });
  }

  test("no files, a full page of files or an unreadable answer runs everything", () => {
    expect(verdict([])).toBe("tested=false\n");
    expect(verdict(Array.from({ length: 100 }, () => release[1]))).toBe("tested=false\n");
    expect(verdict("not json")).toBe("tested=false\n");
  });
});
