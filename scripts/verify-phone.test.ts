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
/** An address somebody set for the app by name, which outranks the simulator-wide one. */
const CHOSEN = "localhost:19000";
/** One a killed run left for the whole simulator. */
const LEFT_BEHIND = "localhost:8092";

const FAKES = {
  docker: `#!/usr/bin/env bash
printf 'docker %s\\n' "$*" >> "$FAKE_LOG"
if [ "$1" = ps ]; then printf '%s' "$FAKE_CONTAINER_LEFT"; fi
`,
  adb: `#!/usr/bin/env bash
if [ "$*" = devices ]; then printf '%b' "$FAKE_EMULATORS"; fi
`,
  bunx: `#!/usr/bin/env bash
case "$1" in expo) exec sleep 60 ;; turbo)
    echo $$ > "$HOME/turbo.pid"
    echo "bunx turbo" >> "$FAKE_LOG"
    if [ "$FAKE_BUILD" = hang ]; then exec sleep 60; fi
    exit "$FAKE_BUILD" ;; esac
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
  *"defaults read app.flump.mobile RCT_jsLocation") echo "${CHOSEN}" ;;
  *"defaults read -g RCT_jsLocation") echo "${LEFT_BEHIND}" ;;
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

function start(args: Array<string>, env: Record<string, string> = {}) {
  return Bun.spawn(["bash", join(repo, SKILL, "verify-phone"), ...args], {
    env: {
      HOME: dir,
      PATH: path,
      ANDROID_HOME: join(dir, "no-sdk"),
      XDG_CACHE_HOME: join(dir, "cache"),
      VERIFY_EVIDENCE_ROOT: join(dir, "evidence"),
      FAKE_LOG: join(dir, "log"),
      FAKE_BOOTED: "",
      FAKE_EMULATORS: "",
      FAKE_BUILD: "0",
      FAKE_CONTAINER_LEFT: "",
      ...env,
    },
    stdout: "ignore",
    stderr: "pipe",
  });
}

async function verifyPhone(args: Array<string>, env?: Record<string, string>) {
  const proc = start(args, env);
  const stderr = await new Response(proc.stderr).text();
  return { code: await proc.exited, stderr };
}

const up = (env?: Record<string, string>) => verifyPhone(["up", "ios"], env);

const ANOTHER_TIME = "Mon Jan 1 00:00:00 2024 ";
/** When a process started, as run-claims.sh reads it: runs of spaces become one, the last one stays. */
const startOf = (pid: number) =>
  Bun.spawnSync(["ps", "-o", "lstart=", "-p", String(pid)], {
    env: { ...process.env, LC_ALL: "C", TZ: "UTC0" },
  })
    .stdout.toString()
    .replaceAll("\n", "")
    .replaceAll(/ +/g, " ");
const claim = (name: string, holder: string) => {
  const at = join(dir, "cache/flump/e2e-claims", name);
  mkdirSync(at, { recursive: true });
  writeFileSync(join(at, "owner"), `${holder}\n`);
};

/** A process whose command line reads as `command`, until it is stopped. */
function runner(command: string) {
  const script = join(dir, command);
  writeFileSync(script, "sleep 60 & wait");
  return Bun.spawn(["bash", script]);
}

/** A run as `up` records it. With one pid, its processes have gone and `pid` was given to another. */
function recordRun(...holders: Array<string>) {
  const state = join(repo, ".verify/phone/run1");
  mkdirSync(state, { recursive: true });
  const pids = ["METRO", "BACKEND", "OUTSIDE"].map((name, i) => {
    const is = holders[i] ?? holders[0] ?? "";
    return `${name}_PID=${is.split(" ")[0]}\n${name}_IS='${is}'\n`;
  });
  writeFileSync(
    join(state, "run.env"),
    `RUN_ID=run1\nEVIDENCE_DIR=${join(dir, "evidence/run1")}\nPLATFORM=ios\nDEVICE=${DEVICE}\n` +
      `DEVICE_NAME=iPhone\\ 17\nBOOTED=1\nSETTINGS_KEPT=1\nOLD_JS_LOCATION=\nMETRO_PORT=8082\n` +
      `OLD_APP_JS_LOCATION=\nOLD_APPROVAL=\nOLD_APPEARANCE=light\nPG_CONTAINER=pg-run1\n${pids.join("")}`,
  );
  return state;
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
  const left = calls().slice(calls().indexOf(started ?? ""));
  expect(calls()).toContain(`${setting} delete app.flump.mobile RCT_jsLocation`);
  expect(left).toContain(`${setting} delete -g RCT_jsLocation`);
  expect(left).toContain(`${setting} write app.flump.mobile RCT_jsLocation ${CHOSEN}`);
  expect(left.filter((c) => c.startsWith("xcrun")).at(-1)).toBe(`xcrun simctl shutdown ${DEVICE}`);

  expect(entries("repo/.verify/phone")).toEqual([]);
  expect(entries("cache/flump/e2e-claims")).toEqual([]);
  expect(existsSync(join(dir, "evidence", run, "logs/migrations.log"))).toBe(true);
});

test("an up that fails before the app is installed leaves the simulator's settings alone", async () => {
  const { stderr } = await up({ FAKE_BUILD: "1" });
  expect(stderr).toContain("build failed");
  expect(calls()).toContain(`xcrun simctl shutdown ${DEVICE}`);
  expect(calls().filter((c) => /defaults (write|delete)|appearance/.test(c))).toEqual([]);
});

test("down leaves a process and a simulator that are no longer the run's", async () => {
  const other = Bun.spawn(["sleep", "60"]);
  try {
    const state = recordRun(`${other.pid} ${ANOTHER_TIME}`);
    const { code, stderr } = await verifyPhone(["down"]);
    expect(stderr).toContain("left iPhone 17 alone");
    expect(code).toBe(0);
    expect(other.exitCode).toBe(null);
    expect(other.signalCode).toBe(null);
    expect(calls().filter((c) => c.startsWith("xcrun"))).toEqual([]);
    expect(calls()).toContain("docker rm -fv pg-run1");
    expect(existsSync(state)).toBe(false);
  } finally {
    other.kill();
  }
});

test("down stops the run's own processes, puts the simulator back and frees its claims", async () => {
  const own = [0, 1, 2].map(() => Bun.spawn(["sleep", "60"]));
  const holders = own.map(({ pid }) => `${pid} ${startOf(pid)}`);
  recordRun(...holders);
  claim(`ios-${DEVICE}`, holders[0] ?? "");
  claim("ports-0", holders[0] ?? "");
  claim("ports-1", "1 somebody else");
  const { code } = await verifyPhone(["down"]);
  expect(code).toBe(0);
  await Promise.all(own.map((p) => p.exited));
  expect(own.map((p) => p.signalCode)).toEqual(["SIGTERM", "SIGTERM", "SIGTERM"]);
  expect(calls()).toContain(`xcrun simctl spawn ${DEVICE} defaults delete -g RCT_jsLocation`);
  expect(calls()).toContain(`xcrun simctl ui ${DEVICE} appearance light`);
  expect(calls()).toContain(`xcrun simctl shutdown ${DEVICE}`);
  expect(entries("cache/flump/e2e-claims")).toEqual(["ports-1"]);
});

test.each([
  ["Maestro", (device: string) => `maestro.cli.AppKt --device ${device} test`],
  ["xcodebuild", (device: string) => `xcodebuild test-without-building ${device}`],
])(
  "down stops the %s an interrupted drive left on its simulator, and no other",
  async (_, command) => {
    const own = Bun.spawn(["sleep", "60"]);
    const left = runner(command(DEVICE));
    const other = runner(command("66666666-2222-3333-4444-555555555555"));
    try {
      const holder = `${own.pid} ${startOf(own.pid)}`;
      recordRun(holder);
      claim(`ios-${DEVICE}`, holder);
      expect((await verifyPhone(["down"])).code).toBe(0);
      await left.exited;
      expect(left.signalCode).toBe("SIGTERM");
      expect(other.exitCode).toBe(null);
      expect(other.signalCode).toBe(null);
    } finally {
      for (const { pid } of [left, other]) {
        Bun.spawnSync(["pkill", "-P", String(pid)]);
      }
      left.kill();
      other.kill();
      own.kill();
    }
  },
);

test("down cleans up after an up that was killed while it was building", async () => {
  const proc = start(["up", "ios"], { FAKE_BUILD: "hang" });
  while (!calls().includes("bunx turbo")) {
    await Bun.sleep(20);
  }
  const [building = ""] = readFileSync(join(dir, "turbo.pid"), "utf8").split("\n");
  proc.kill("SIGKILL");
  process.kill(Number(building), "SIGKILL");
  await proc.exited;
  expect(calls()).not.toContain(`xcrun simctl shutdown ${DEVICE}`);

  const { code } = await verifyPhone(["down"]);
  expect(code).toBe(0);
  expect(calls()).toContain(`xcrun simctl shutdown ${DEVICE}`);
  expect(entries("cache/flump/e2e-claims")).toEqual([]);
});

test("a drive is refused once the run's Metro has gone", async () => {
  recordRun(`${process.pid} ${ANOTHER_TIME}`);
  writeFileSync(join(dir, "mine.yaml"), "appId: app.flump.mobile\n---\n");
  const { code, stderr } = await verifyPhone(["drive", join(dir, "mine.yaml")]);
  expect(stderr).toContain("the app no longer loads from this run");
  expect(code).toBe(1);
  expect(calls().filter((c) => /launch|appearance/.test(c))).toEqual([]);
});

test.each([
  ["Metro", "node", "--import"],
  ["the backend", "bun", "--preload"],
])("%s listens on this machine only", (_, runtime, flag) => {
  const serve = `require("node:http").createServer().listen(0, function () {
    console.log(this.address().address); this.close(); })`;
  const { stdout } = Bun.spawnSync([runtime, flag, join(ROOT, SKILL, "loopback.mjs"), "-e", serve]);
  expect(stdout.toString().trim()).toBe("127.0.0.1");
});

test("down fails and keeps the run's record while its database is still there", async () => {
  const state = recordRun(`${process.pid} ${ANOTHER_TIME}`);
  const { code, stderr } = await verifyPhone(["down"], { FAKE_CONTAINER_LEFT: "abc123" });
  expect(stderr).toContain("could not remove the database pg-run1");
  expect(code).toBe(1);
  expect(existsSync(join(state, "run.env"))).toBe(true);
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
