import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { isolatedPath } from "./lib/fake-bin";

const root = resolve(import.meta.dir, "..");
const script = join(root, ".github/scripts/wait-for-github-limit.sh");

const FAKE_GH = `#!/usr/bin/env bash
case "$*" in
  "api -i repos/o/r") file="$ANSWERS/core" ;;
  "api -i graphql -f query={viewer{login}}") file="$ANSWERS/graphql" ;;
  *) exit 9 ;;
esac
remaining=$(head -n 1 "$file")
[ "$(wc -l < "$file")" -eq 1 ] || sed -i 1d "$file"
[ "$remaining" != "none" ] || exit 1
status=200
[ "$remaining" != "refused" ] || { status=401 && remaining=55; }
printf 'HTTP/2.0 %s\\r\\nX-Ratelimit-Limit: 5000\\r\\nX-Ratelimit-Remaining: %s\\r\\n' "$status" "$remaining"
printf 'X-Ratelimit-Used: %s\\r\\nX-Ratelimit-Reset: %s\\r\\n' "$((5000 - remaining))" "$RESET"
printf 'X-Ratelimit-Resource: %s\\r\\n\\r\\n{}' "\${file##*/}"
[ "$remaining" -gt 0 ]
`;
const FAKE_SLEEP = `#!/usr/bin/env bash
echo "$1" >> "$SLEPT"
`;

const dirs: Array<string> = [];
afterAll(() => {
  for (const dir of dirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

type CallsLeft = ReadonlyArray<number | "none" | "refused">;

function waits(core: CallsLeft, graphql: CallsLeft = [5000]) {
  const dir = mkdtempSync(join(tmpdir(), "github-limit-"));
  dirs.push(dir);
  const slept = join(dir, "slept.txt");
  writeFileSync(join(dir, "core"), core.map((left) => `${left}\n`).join(""));
  writeFileSync(join(dir, "graphql"), graphql.map((left) => `${left}\n`).join(""));
  writeFileSync(slept, "");
  const { status, stdout } = spawnSync("bash", [script], {
    encoding: "utf8",
    env: {
      PATH: isolatedPath(dir, { fakes: { gh: FAKE_GH, sleep: FAKE_SLEEP }, tools: ["awk"] }),
      GITHUB_REPOSITORY: "o/r",
      ANSWERS: dir,
      RESET: String(Math.floor(Date.now() / 1000) + 600),
      SLEPT: slept,
    },
  });
  return {
    status,
    stdout,
    slept: readFileSync(slept, "utf8").split("\n").filter(Boolean).map(Number),
  };
}

describe("wait-for-github-limit.sh", () => {
  test("lets the release start at once when there are calls left, and says how many were used", () => {
    const { status, stdout, slept } = waits([300]);
    expect({ status, slept }).toEqual({ status: 0, slept: [] });
    expect(stdout).toContain("core: 4700 of 5000 calls used");
  });

  test.each([
    ["REST", [0, 5000], [5000]],
    ["nearly used up REST", [299, 5000], [5000]],
    ["GraphQL", [5000], [0, 5000]],
  ])(
    "waits until the %s limit starts again, then lets the release start",
    (_name, core, graphql) => {
      const { status, slept } = waits(core, graphql);
      expect(status).toBe(0);
      expect(slept).toHaveLength(1);
      expect(slept[0]).toBeGreaterThan(590);
      expect(slept[0]).toBeLessThan(790);
    },
  );

  test("fails when the limit is used up again after the wait, so it is never green without a release", () => {
    const { status, stdout, slept } = waits([0]);
    expect({ status, waits: slept.length }).toEqual({ status: 1, waits: 1 });
    expect(stdout).toContain("::error title=GitHub limit::");
  });

  test("asks GitHub again after one failed answer", () => {
    expect(waits(["none", 5000])).toMatchObject({ status: 0, slept: [10] });
  });

  test("fails at once when the token is refused, because waiting would not help", () => {
    const { status, stdout, slept } = waits(["refused"]);
    expect({ status, slept }).toEqual({ status: 1, slept: [] });
    expect(stdout).toContain("renew RELEASE_PLEASE_TOKEN");
  });

  test("fails when GitHub never says how many calls are left", () => {
    const { status, stdout } = waits(["none"]);
    expect(status).toBe(1);
    expect(stdout).toContain("GitHub did not say");
  });

  test("runs before release-please, with the token release-please uses", () => {
    const workflow = readFileSync(join(root, ".github/workflows/release-please.yml"), "utf8");
    const [before = ""] = workflow.split("uses: googleapis/release-please-action");
    expect(before).toMatch(
      /GH_TOKEN: \$\{\{ secrets\.RELEASE_PLEASE_TOKEN \}\}\n\s+run: bash \.github\/scripts\/wait-for-github-limit\.sh/,
    );
  });
});
