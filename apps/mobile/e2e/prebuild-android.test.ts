/**
 * @jest-environment node
 */
/**
 * prebuild-android.sh: run-local.sh prebuilds the native project only when Expo's fingerprint of
 * it changed since the last prebuild, or when asked with --rebuild. Fake node answers the
 * fingerprint and fake bunx records the prebuild, so no real Expo runs.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isolatedPath } from "../../../scripts/lib/fake-bin";

const script = join(__dirname, "prebuild-android.sh");

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "prebuild-android-"));
  const mobile = join(dir, "mobile");
  mkdirSync(mobile);
  const log = join(dir, "calls.log");
  const hashFile = join(dir, "hash");
  writeFileSync(hashFile, "aaa\n");
  // The real prebuild --clean replaces android/, so the fake does too.
  const bunx = `#!/usr/bin/env bash\necho "bunx $*" >> "${log}"\nrm -rf android && mkdir android\n`;
  const node = `#!/usr/bin/env bash\ncat "${hashFile}"\n`;
  const bin = isolatedPath(dir, { fakes: { bunx, node } });
  const run = (...args: Array<string>) => {
    const result = spawnSync(join(bin, "bash"), [script, mobile, ...args], {
      encoding: "utf8",
      env: { ...process.env, PATH: bin },
    });
    const calls = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [];
    return { result, calls };
  };
  return { mobile, hashFile, run };
}

const prebuild = "bunx expo prebuild --platform android --no-install --clean";

describe("prebuild-android.sh", () => {
  it("prebuilds when there is no android folder, then keeps it while the fingerprint holds", () => {
    const { mobile, run } = setup();
    const first = run();
    expect(first.result.status).toBe(0);
    expect(first.calls).toEqual([prebuild]);
    expect(readFileSync(join(mobile, "android/.flump-native-fingerprint"), "utf8")).toBe("aaa\n");

    const second = run();
    expect(second.result.status).toBe(0);
    expect(second.result.stdout).toContain("Nothing native changed");
    expect(second.calls).toEqual([prebuild]);
  });

  it("prebuilds again when the fingerprint changes", () => {
    const { mobile, hashFile, run } = setup();
    run();
    writeFileSync(hashFile, "bbb\n");
    const { result, calls } = run();
    expect(result.status).toBe(0);
    expect(calls).toEqual([prebuild, prebuild]);
    expect(readFileSync(join(mobile, "android/.flump-native-fingerprint"), "utf8")).toBe("bbb\n");
  });

  it("prebuilds with --rebuild even when nothing changed", () => {
    const { run } = setup();
    run();
    const { result, calls } = run("--rebuild");
    expect(result.status).toBe(0);
    expect(calls).toEqual([prebuild, prebuild]);
  });

  it("fails rather than prebuilds when the fingerprint cannot be worked out", () => {
    const { hashFile, run } = setup();
    writeFileSync(hashFile, "");
    const { result, calls } = run();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Could not work out the native fingerprint");
    expect(calls).toEqual([]);
  });

  it("refuses an unknown option", () => {
    const { run } = setup();
    const { result, calls } = run("--force");
    expect(result.status).toBe(2);
    expect(calls).toEqual([]);
  });
});
