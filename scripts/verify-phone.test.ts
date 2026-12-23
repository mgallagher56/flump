import { afterEach, beforeEach, expect, test } from "bun:test";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { isolatedPath } from "./lib/fake-bin";

// verify-phone runs in a throwaway copy of the repo layout with a fake simulator, docker and build
// tools, which record their calls. The app is already in the fake cache, and the migrations fail
// for real (the copy has no package.json), so `up` fails with everything started.
const ROOT = resolve(import.meta.dir, "..");
const SKILL = ".claude/skills/verify-phone/scripts";
const DEVICE = "11111111-2222-3333-4444-555555555555";
/** An address another run left for the app by name, which outranks the simulator-wide one. */
const LEFT_BEHIND = "localhost:8092";

const FAKES = {
  docker: `#!/usr/bin/env bash
printf 'docker %s\\n' "$*" >> "$FAKE_LOG"
`,
  adb: `#!/usr/bin/env bash
if [ "$*" = devices ]; then printf '%b' "$FAKE_EMULATORS"; fi
`,
  bunx: `#!/usr/bin/env bash
case "$1" in expo) exec sleep 60 ;; esac
`,
  node: `#!/usr/bin/env bash
echo native1
`,
  lsof: `#!/usr/bin/env bash
exit 1
`,
  xcrun: `#!/usr/bin/env bash
printf 'xcrun %s\\n' "$*" >> "$FAKE_LOG"
case "$*" in
  "simctl list devices available") echo "    iPhone 17 (${DEVICE}) (Shutdown) " ;;
  "simctl list devices booted") printf '%b' "$FAKE_BOOTED" ;;
  *"defaults read app.flump.mobile RCT_jsLocation") echo "${LEFT_BEHIND}" ;;
  *"defaults read"*) exit 1 ;;
esac
`,
};

let dir: string;
let repo: string;
let path: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "verify-phone-"));
  repo = join(dir, "repo");
  mkdirSync(join(repo, SKILL), { recursive: true });
  copyFileSync(join(ROOT, SKILL, "verify-phone"), join(repo, SKILL, "verify-phone"));
  for (const sub of ["apps/mobile/e2e", "apps/backend", "node_modules"]) {
    mkdirSync(join(repo, sub), { recursive: true });
  }
  const claims = "apps/mobile/e2e/run-claims.sh";
  copyFileSync(join(ROOT, claims), join(repo, claims));
  mkdirSync(join(dir, "cache/flump/phone-app/ios-native1/Flump.app"), { recursive: true });
  writeFileSync(join(dir, "log"), "");
  const git = ["git", "-C", repo, "-c", "user.email=t@t", "-c", "user.name=t"];
  Bun.spawnSync(["git", "init", "-q", repo]);
  Bun.spawnSync([...git, "commit", "-q", "--allow-empty", "-m", "x"]);
  path = isolatedPath(dir, {
    fakes: FAKES,
    tools: ["git", "bun", "curl", "openssl", "cksum", "ps", "pgrep", "pkill", "nohup", "find"],
  });
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

async function up(env: Record<string, string> = {}) {
  const proc = Bun.spawn(["bash", join(repo, SKILL, "verify-phone"), "up", "ios"], {
    env: {
      HOME: dir,
      PATH: path,
      ANDROID_HOME: join(dir, "no-sdk"),
      XDG_CACHE_HOME: join(dir, "cache"),
      VERIFY_EVIDENCE_ROOT: join(dir, "evidence"),
      FAKE_LOG: join(dir, "log"),
      FAKE_BOOTED: "",
      FAKE_EMULATORS: "",
      ...env,
    },
    stdout: "ignore",
    stderr: "pipe",
  });
  const stderr = await new Response(proc.stderr).text();
  return { code: await proc.exited, stderr };
}

const calls = () => readFileSync(join(dir, "log"), "utf8").trim().split("\n");
const entries = (sub: string) => (existsSync(join(dir, sub)) ? readdirSync(join(dir, sub)) : []);

test("a failed up stops what it started, puts the simulator back and keeps the evidence", async () => {
  const { code, stderr } = await up();
  expect(stderr).toContain("migrations failed");
  expect(code).toBe(1);

  const started = calls().find((c) => c.startsWith("docker run "));
  expect(started).toContain("--label flump.purpose=test-db");
  expect(started).toContain(`--label flump.worktree=${realpathSync(repo)} `);
  const [run = ""] = entries("evidence");
  expect(calls()).toContain(`docker rm -fv flump-verify-phone-${run}`);

  const setting = `xcrun simctl spawn ${DEVICE} defaults`;
  const left = calls().slice(calls().indexOf(`docker rm -fv flump-verify-phone-${run}`));
  expect(calls()).toContain(`${setting} delete app.flump.mobile RCT_jsLocation`);
  expect(left).toContain(`${setting} delete -g RCT_jsLocation`);
  expect(left).toContain(`${setting} write app.flump.mobile RCT_jsLocation ${LEFT_BEHIND}`);
  expect(left.at(-1)).toBe(`xcrun simctl shutdown ${DEVICE}`);

  expect(entries("repo/.verify/phone")).toEqual([]);
  expect(entries("cache/flump/e2e-claims")).toEqual([]);
  expect(existsSync(join(dir, "evidence", run, "logs/migrations.log"))).toBe(true);
});

test("a device that is already running is left alone", async () => {
  const { code, stderr } = await up({ FAKE_BOOTED: `    iPhone 17 (${DEVICE}) (Booted) \n` });
  expect(stderr).toContain("iPhone 17 is already running");
  expect(code).toBe(1);
  expect(calls().filter((c) => /simctl (boot|shutdown|spawn|install)/.test(c))).toEqual([]);
});

test.each([
  [String.raw`emulator-5554\tdevice\nemulator-5556\tdevice\n`, "migrations failed"],
  [
    String.raw`emulator-5554\tdevice\nemulator-5556\tdevice\nemulator-5558\tdevice\n`,
    "3 devices are running already",
  ],
])("a third device starts and a fourth does not (%#)", async (emulators, message) => {
  const { stderr } = await up({ FAKE_EMULATORS: emulators });
  expect(stderr).toContain(message);
});
