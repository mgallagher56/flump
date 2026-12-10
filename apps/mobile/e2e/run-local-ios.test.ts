/**
 * @jest-environment node
 */
/**
 * run-local-ios.sh, the one way to run the iOS flows (S18 follow-up): it refuses unknown arguments
 * and stops with a clear message before building anything when xcrun or a booted simulator is
 * missing. The full run needs a simulator, so it is run by hand.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isolatedPath } from "../../../scripts/lib/fake-bin";

const script = join(__dirname, "run-local-ios.sh");

function run(args: Array<string>, booted?: boolean) {
  const dir = mkdtempSync(join(tmpdir(), "run-local-ios-"));
  const log = join(dir, "calls.log");
  // Any build tool the script reaches is recorded, so a test can prove nothing was built.
  const record = `#!/usr/bin/env bash\necho "$(basename "$0") $*" >> "${log}"\n`;
  const xcrun = `#!/usr/bin/env bash\necho "xcrun $*" >> "${log}"\n${
    booted ? 'echo "    iPhone 18 Pro (8EF7549B-D211-4EFB-9B7D-D1508B360996) (Booted)"' : ""
  }\nexit 0\n`;
  const tools = { bun: record, bunx: record };
  const bin = isolatedPath(dir, { fakes: booted === undefined ? tools : { ...tools, xcrun } });
  const env: NodeJS.ProcessEnv = { ...process.env, PATH: bin };
  delete env.IOS_UDID;
  const result = spawnSync(join(bin, "bash"), [script, ...args], { encoding: "utf8", env });
  const calls = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [];
  return { result, calls };
}

describe("run-local-ios.sh", () => {
  it("refuses an unknown theme or flow set before building", () => {
    const calls: Array<string> = [];
    const theme = run(["sepia"], true);
    expect(theme.result.status).toBe(2);
    expect(theme.result.stderr).toContain("Unknown theme sepia");
    calls.push(...theme.calls);
    for (const bad of ["most", "budget,most", "../flows/budget", ","]) {
      const list = run(["light", bad], true);
      expect(list.result.status).toBe(2);
      expect(list.result.stderr).toContain(`Unknown flow set ${bad}`);
      calls.push(...list.calls);
    }
    expect(calls).toEqual([]);
  });

  it("stops before building when xcrun is missing", () => {
    const { result, calls } = run([]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("xcrun is not on PATH");
    expect(calls).toEqual([]);
  });

  it("stops before building when no simulator is booted", () => {
    const { result, calls } = run(["both", "smoke"], false);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("No booted iPhone simulator");
    expect(calls).toEqual(["xcrun simctl list devices booted"]);
  });
});
