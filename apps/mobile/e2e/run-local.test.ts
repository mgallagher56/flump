/**
 * @jest-environment node
 */
/**
 * run-local.sh, the one way to run the Android flows since they left CI (owner, 4 December 2026):
 * it refuses unknown arguments and stops with a clear message before building anything when adb,
 * ANDROID_HOME or a booted emulator is missing. The full run needs an emulator, so it is run by hand.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isolatedPath } from "../../../scripts/lib/fake-bin";

const script = join(__dirname, "run-local.sh");

function run(
  args: Array<string>,
  adbState?: string,
  androidHome: string | null = "sdk",
  extraEnv: Record<string, string> = {},
) {
  const dir = mkdtempSync(join(tmpdir(), "run-local-"));
  const sdk = join(dir, "sdk");
  mkdirSync(sdk);
  const log = join(dir, "calls.log");
  // Any build tool the script reaches is recorded, so a test can prove nothing was built.
  const record = `#!/usr/bin/env bash\necho "$(basename "$0") $*" >> "${log}"\n`;
  const adb = `#!/usr/bin/env bash\necho "adb $*" >> "${log}"\n[ "$1" = devices ] && printf 'List of devices attached\\n${
    adbState ? `emulator-5554\\t${adbState}\\n` : ""
  }'\nexit 0\n`;
  const tools = { bun: record, bunx: record };
  const bin = isolatedPath(dir, {
    fakes: adbState === undefined ? tools : { ...tools, adb },
    // run-claims.sh reads who holds a claim with ps.
    tools: ["ps"],
  });
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PATH: bin,
    E2E_CLAIMS: join(dir, "claims"),
    ...extraEnv,
  };
  delete env.ANDROID_HOME;
  if (!("ANDROID_SERIAL" in extraEnv)) {
    delete env.ANDROID_SERIAL;
  }
  if (androidHome !== null) {
    env.ANDROID_HOME = androidHome === "sdk" ? sdk : androidHome;
  }
  const result = spawnSync(join(bin, "bash"), [script, ...args], {
    encoding: "utf8",
    env,
  });
  const calls = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [];
  return { result, calls };
}

describe("run-local.sh", () => {
  it("refuses an unknown theme or flow set", () => {
    const theme = run(["sepia"], "device");
    expect(theme.result.status).toBe(2);
    expect(theme.result.stderr).toContain("Unknown theme sepia");
    const set = run(["light", "most", "--rebuild"], "device");
    expect(set.result.status).toBe(2);
    expect(set.result.stderr).toContain("Unknown flow set most");
    // A list with a name that is not a flow stops before building too.
    const calls = [...theme.calls, ...set.calls];
    for (const bad of ["budget,most", "../flows/budget", ","]) {
      const list = run(["light", bad], "device");
      expect(list.result.status).toBe(2);
      expect(list.result.stderr).toContain(`Unknown flow set ${bad}`);
      calls.push(...list.calls);
    }
    expect(calls).toEqual([]);
  });

  it("stops before building when ANDROID_HOME is not set or not a folder", () => {
    for (const home of [null, "", "/no/such/sdk"]) {
      const { result, calls } = run(["--rebuild"], "device", home);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("ANDROID_HOME is not set");
      expect(calls).toEqual([]);
    }
  });

  it("stops before building when adb is missing", () => {
    const { result, calls } = run([]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("adb is not on PATH");
    expect(calls).toEqual([]);
  });

  it("stops before building when no emulator is booted", () => {
    const { result, calls } = run(["both", "smoke"], "");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("No booted emulator");
    expect(calls).toEqual(["adb devices"]);
  });

  it("stops before building when ANDROID_SERIAL is not a booted emulator", () => {
    const { result, calls } = run(["light", "smoke"], "device", "sdk", {
      ANDROID_SERIAL: "emulator-5556",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("ANDROID_SERIAL emulator-5556 is not a booted emulator");
    expect(calls).toEqual(["adb devices"]);
  });

  it("stops before building when another run holds the emulator", () => {
    // A claim held by a live process (this test's own) on the only booted emulator.
    const claims = mkdtempSync(join(tmpdir(), "run-local-claims-"));
    mkdirSync(join(claims, "android-emulator-5554"));
    const owner = spawnSync(
      "bash",
      ["-c", `source "${join(__dirname, "run-claims.sh")}"; claims_identity ${process.pid}`],
      { encoding: "utf8" },
    ).stdout;
    writeFileSync(join(claims, "android-emulator-5554", "owner"), owner);
    const { result, calls } = run(["light", "smoke"], "device", "sdk", {
      E2E_CLAIMS: claims,
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Every booted android device is in use by another flow run");
    expect(calls).toEqual(["adb devices"]);
  });
});
