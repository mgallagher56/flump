/**
 * @jest-environment node
 */
/**
 * run-claims.sh, which lets several local flow runs share this computer: a device or port slot one
 * live run holds is never handed to another, a claim left by a run that has gone is taken over, and
 * a run lets go of everything it claimed.
 */
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findOnPath, isolatedPath } from "../../../scripts/lib/fake-bin";

const claimsScript = join(__dirname, "run-claims.sh");

/** Runs `body` in a bash that has sourced run-claims.sh with its claims under `claims`. */
function bash(claims: string, body: string, env: Record<string, string> = {}) {
  return spawnSync("bash", ["-c", `set -euo pipefail\nsource "${claimsScript}"\n${body}`], {
    encoding: "utf8",
    env: { ...process.env, E2E_CLAIMS: claims, ...env },
  });
}

/**
 * A PATH whose mkdir reports success when the folder already exists, as the Rust coreutils mkdir
 * (Ubuntu's default from 25.10, and on GitHub's ubuntu-26.04 runners) does before 0.11 when another
 * process makes the folder between its check and its own make (uutils/coreutils#13970). A claim
 * must hold whatever mkdir says.
 */
function lenientMkdirPath(dir: string) {
  const realMkdir = findOnPath("mkdir");
  if (!realMkdir) {
    throw new Error("mkdir is not installed");
  }
  const mkdir = `#!/bin/sh
for last; do :; done
"${realMkdir}" "$@" 2> /dev/null || [ -d "$last" ]
`;
  return isolatedPath(dir, { fakes: { mkdir }, tools: ["ps", "find", "cksum"] });
}

/** A claim held by this test's own process, which stays alive while the test runs. */
function holdLive(claims: string, name: string) {
  mkdirSync(join(claims, name), { recursive: true });
  const owner = spawnSync(
    "bash",
    ["-c", `source "${join(__dirname, "run-claims.sh")}"; claims_identity ${process.pid}`],
    { encoding: "utf8" },
  ).stdout;
  writeFileSync(join(claims, name, "owner"), owner);
}

/** One run claiming a device and ports, then holding them until both runs have written theirs. */
function claimingRun(mine: string) {
  return `source "${claimsScript}"; id="$(claim_device android "" emulator-5554 emulator-5556)"
claims_record_device android "$id"; claim_ports
echo "$id $METRO_PORT $FIXTURE_PORT" > "$OUT/${mine}.tmp"; mv "$OUT/${mine}.tmp" "$OUT/${mine}"
for _ in $(seq 1 200); do [ -f "$OUT/a" ] && [ -f "$OUT/b" ] && break; sleep 0.1; done`;
}

describe("run-claims.sh", () => {
  it("claims the first booted device no live run holds, and lets go on release", () => {
    const claims = mkdtempSync(join(tmpdir(), "claims-"));
    holdLive(claims, "android-emulator-5554");
    const result = bash(
      claims,
      `id="$(claim_device android "" emulator-5554 emulator-5556)"
claims_record_device android "$id"
echo "$id"
[ -d "$claims_root/android-emulator-5556" ] && echo held
release_claims
[ -d "$claims_root/android-emulator-5556" ] || echo released`,
    );
    expect(result.status).toBe(0);
    expect(result.stdout.trim().split("\n")).toEqual(["emulator-5556", "held", "released"]);
    // The other run's claim is untouched.
    expect(existsSync(join(claims, "android-emulator-5554", "owner"))).toBe(true);
  });

  it("refuses a named device a live run holds, and when every booted device is held", () => {
    const claims = mkdtempSync(join(tmpdir(), "claims-"));
    holdLive(claims, "ios-AAAA");
    const named = bash(claims, `claim_device ios AAAA AAAA`);
    expect(named.status).toBe(1);
    expect(named.stderr).toContain(`AAAA is in use by another flow run (process ${process.pid})`);
    const all = bash(claims, `claim_device ios "" AAAA`);
    expect(all.status).toBe(1);
    expect(all.stderr).toContain("Every booted ios device is in use by another flow run");
  });

  it("takes over a claim whose run has gone", () => {
    const claims = mkdtempSync(join(tmpdir(), "claims-"));
    // A process that has exited: its id no longer names it (or names a different process).
    const gone = spawnSync("bash", ["-c", "echo $$"], {
      encoding: "utf8",
    }).stdout.trim();
    mkdirSync(join(claims, "android-emulator-5554"));
    writeFileSync(
      join(claims, "android-emulator-5554", "owner"),
      `${gone} Thu Jan 1 00:00:00 1970\n`,
    );
    const result = bash(claims, `claim_device android emulator-5554 emulator-5554`);
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe("emulator-5554");
  });

  it("sees a live claim as live whatever locale or time zone wrote it", () => {
    const claims = mkdtempSync(join(tmpdir(), "claims-"));
    mkdirSync(join(claims, "android-emulator-5554"));
    const owner = spawnSync(
      "bash",
      ["-c", `source "${claimsScript}"; claims_identity ${process.pid}`],
      {
        encoding: "utf8",
        env: { ...process.env, LC_ALL: "de_DE.UTF-8", TZ: "America/New_York" },
      },
    ).stdout;
    writeFileSync(join(claims, "android-emulator-5554", "owner"), owner);
    const result = bash(claims, `claim_device android emulator-5554 emulator-5554`);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("is in use by another flow run");
  });

  it("never takes a live run's claim when its start time was not read", () => {
    const claims = mkdtempSync(join(tmpdir(), "claims-"));
    // The owner a run writes when it could not read its own start time: the pid alone.
    mkdirSync(join(claims, "android-emulator-5554"));
    writeFileSync(join(claims, "android-emulator-5554", "owner"), `${process.pid} \n`);
    const result = bash(claims, `claim_device android emulator-5554 emulator-5554`);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("is in use by another flow run");
  });

  it("lets go of its own claim even when its start time reads differently now", () => {
    const claims = mkdtempSync(join(tmpdir(), "claims-"));
    const result = bash(
      claims,
      `id="$(claim_device ios "" AAAA)"; claims_record_device ios "$id"
echo "$$ some other start" > "$claims_root/ios-AAAA/owner"
release_claims
[ -d "$claims_root/ios-AAAA" ] || echo released`,
    );
    expect(result.stdout.trim()).toBe("released");
  });

  it("takes over a claim with an empty owner only once it is a minute old", () => {
    const claims = mkdtempSync(join(tmpdir(), "claims-"));
    // The owner file is won first and written next: empty, it is a claim being made now.
    mkdirSync(join(claims, "ios-AAAA"));
    writeFileSync(join(claims, "ios-AAAA", "owner"), "");
    expect(bash(claims, `claim_device ios AAAA AAAA`).status).toBe(1);
    const old = new Date(Date.now() - 5 * 60 * 1000);
    utimesSync(join(claims, "ios-AAAA", "owner"), old, old);
    expect(bash(claims, `claim_device ios AAAA AAAA`).status).toBe(0);
  });

  it("claims a folder that has no owner file, since the owner file is the claim", () => {
    const claims = mkdtempSync(join(tmpdir(), "claims-"));
    mkdirSync(join(claims, "ios-AAAA"));
    const result = bash(
      claims,
      `claim_device ios AAAA AAAA; cut -d ' ' -f 1 "$claims_root/ios-AAAA/owner"`,
    );
    expect(result.status).toBe(0);
    expect(result.stdout.trim().split("\n")[1]).toMatch(/^\d+$/);
  });

  it("never removes a claim another run won while this run was taking over a let-go one", () => {
    const claims = mkdtempSync(join(tmpdir(), "claims-"));
    holdLive(claims, "ios-AAAA");
    const winner = readFileSync(join(claims, "ios-AAAA", "owner"), "utf8");
    // In this order: this run's create fails (a live run holds it), the holder lets go just as
    // this run takes the takeover lock, and a fresh claim (which takes no takeover lock) wins the
    // owner file just after this run saw it missing.
    const result = bash(
      claims,
      `eval "orig_$(declare -f claims_create)"
claims_create() {
  case "$1" in *.takeover) rm -f "$claims_root/ios-AAAA/owner" ;; esac
  orig_claims_create "$@"
}
claims_trace() {
  case "$*" in *"takeover holder=''"*) printf '%s' "$WINNER" > "$claims_root/ios-AAAA/owner" ;; esac
}
claim_device ios AAAA AAAA`,
      { WINNER: winner },
    );
    expect(result.status).toBe(1);
    expect(readFileSync(join(claims, "ios-AAAA", "owner"), "utf8")).toBe(winner);
  });

  it("keeps a live run's device and ports when mkdir says it made a folder that was there", () => {
    const claims = mkdtempSync(join(tmpdir(), "claims-"));
    const PATH = lenientMkdirPath(mkdtempSync(join(tmpdir(), "claims-bin-")));
    holdLive(claims, "android-emulator-5554");
    holdLive(claims, "ports-0");
    const result = bash(
      claims,
      `id="$(claim_device android "" emulator-5554 emulator-5556)"; claim_ports
echo "$id $METRO_PORT $FIXTURE_PORT"`,
      { PATH },
    );
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe("emulator-5556 8083 8789");
    // The live run's claims still name it.
    for (const name of ["android-emulator-5554", "ports-0"]) {
      expect(readFileSync(join(claims, name, "owner"), "utf8")).toMatch(
        new RegExp(`^${process.pid} `),
      );
    }
  });

  it("leaves a claim alone while another run is taking it over", () => {
    const claims = mkdtempSync(join(tmpdir(), "claims-"));
    mkdirSync(join(claims, "ios-AAAA"));
    writeFileSync(join(claims, "ios-AAAA", "owner"), "1 Thu Jan 1 00:00:00 1970\n");
    mkdirSync(join(claims, "ios-AAAA.takeover"));
    expect(bash(claims, `claim_device ios AAAA AAAA`).status).toBe(1);
    // A takeover lock left by a killed run is cleared after a minute, and the next try wins.
    const old = new Date(Date.now() - 5 * 60 * 1000);
    utimesSync(join(claims, "ios-AAAA.takeover"), old, old);
    expect(bash(claims, `claim_device ios AAAA AAAA`).status).toBe(1);
    expect(bash(claims, `claim_device ios AAAA AAAA`).status).toBe(0);
  });

  it("lets go only of claims it still holds", () => {
    const claims = mkdtempSync(join(tmpdir(), "claims-"));
    const result = bash(
      claims,
      `id="$(claim_device ios "" AAAA)"; claims_record_device ios "$id"
echo "99999 someone else" > "$claims_root/ios-AAAA/owner"
release_claims
[ -d "$claims_root/ios-AAAA" ] && echo kept`,
    );
    expect(result.stdout.trim()).toBe("kept");
  });

  // On Linux a run is named by its start in clock ticks since boot, which never moves; ps's lstart
  // follows wall clock adjustments, which let one run take another's live device on CI.
  const linuxOnly = existsSync("/proc/self/stat") ? it : it.skip;
  linuxOnly("names a run by its start in ticks since boot, not by the wall clock", () => {
    const claims = mkdtempSync(join(tmpdir(), "claims-"));
    const result = bash(
      claims,
      `echo "$(claims_identity "$$")"; echo "$$ $(sed 's/.*) //' /proc/$$/stat | cut -d ' ' -f 20)"`,
    );
    const [identity, expected] = result.stdout.trim().split("\n");
    expect(identity).toMatch(/^\d+ \d+$/);
    expect(identity).toBe(expected);
  });

  it("gives two runs at once different devices and different ports", () => {
    const claims = mkdtempSync(join(tmpdir(), "claims-"));
    // Two shells claim together. Each stays alive, holding its claims, until both have written what
    // they claimed: a holder that exited first would leave a claim the other may rightly take over.
    writeFileSync(join(claims, "a.sh"), claimingRun("a"));
    writeFileSync(join(claims, "b.sh"), claimingRun("b"));
    const both = spawnSync(
      "bash",
      ["-c", `bash "$OUT/a.sh" & bash "$OUT/b.sh" & wait; cat "$OUT/a" "$OUT/b"`],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          OUT: claims,
          // The mkdir of GitHub's ubuntu-26.04 runners, which let both runs win one device.
          PATH: lenientMkdirPath(join(claims, "tools")),
          E2E_CLAIMS: join(claims, "store"),
          E2E_CLAIMS_TRACE: join(claims, "trace"),
        },
      },
    );
    const lines = both.stdout.trim().split("\n");
    expect(lines).toHaveLength(2);
    const [a = [], b = []] = lines.map((line) => line.split(" "));
    // On a clash, the failure shows every claim decision both runs made, so CI says how it happened.
    const trace = existsSync(join(claims, "trace"))
      ? readFileSync(join(claims, "trace"), "utf8")
      : "";
    for (const i of [0, 1, 2]) {
      expect({ claimed: a[i], trace }).not.toEqual({ claimed: b[i], trace });
    }
    for (const [, metro, fixture] of [a, b]) {
      expect(Number(metro)).toBeGreaterThanOrEqual(8082);
      expect(Number(fixture)).toBeGreaterThanOrEqual(8788);
    }
  });
});
