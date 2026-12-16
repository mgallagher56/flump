/**
 * Runs run-ios-flows.sh with a fake xcrun and maestro on PATH, for run-ios-flows.test.ts. The fake
 * simulator keeps its appearance in a file, so a test can read what the runner left behind.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isolatedPath } from "../../../scripts/lib/fake-bin";
import { SHOTS, TABLET_SHOTS } from "./run-android-flows.harness";

const script = join(__dirname, "run-ios-flows.sh");
export const BOOTED = "8EF7549B-D211-4EFB-9B7D-D1508B360996";

export function runIos(
  opts: {
    themes?: string;
    flowSet?: string;
    iosUdid?: string;
    /** `simctl list devices booted` lines; defaults to one booted iPhone. */
    booted?: Array<string>;
    notInstalled?: boolean;
    /** The appearance the simulator will not leave. */
    appearanceStuck?: string;
    failFlow?: string;
    skipShot?: string;
    /** The simulator's RCT_jsLocation before the run. */
    jsLocation?: string;
    /** The simulator's link approval for flump:// before the run. */
    approval?: string;
    metroPort?: string;
    fixturePort?: string;
  } = {},
) {
  const dir = mkdtempSync(join(tmpdir(), "ios-flows-"));
  const log = join(dir, "calls.log");
  const appearance = join(dir, "appearance");
  writeFileSync(appearance, "dark");
  // The simulator's global RCT_jsLocation default: none unless the test gives one.
  const jsLocation = join(dir, "js-location");
  if (opts.jsLocation !== undefined) {
    writeFileSync(jsLocation, opts.jsLocation);
  }
  // The simulator's approval for the bridge to open flump:// links: none unless the test gives one.
  const approval = join(dir, "approval");
  if (opts.approval !== undefined) {
    writeFileSync(approval, opts.approval);
  }
  const booted = (opts.booted ?? [`    iPhone 18 Pro (${BOOTED}) (Booted) `])
    .map((line) => `printf '%s\\n' '${line}'`)
    .join("; ");
  const xcrun = `#!/usr/bin/env bash
echo "xcrun $*" >> "${log}"
[ "$1" = simctl ] || exit 1
shift
case "$1 $3" in
  "list booted") echo "== Devices =="; ${booted} ;;
  "get_app_container "*) ${opts.notInstalled ? "exit 2" : "echo /container"} ;;
  "terminate "*) exit 3 ;;
  "ui appearance")
    if [ -n "$4" ]; then
      ${opts.appearanceStuck ? `[ "$4" = "${opts.appearanceStuck}" ] || true` : `echo "$4" > "${appearance}"`}
    else cat "${appearance}"; fi ;;
  "spawn defaults")
    case "$4 $5 $6" in
      "read -g RCT_jsLocation") cat "${jsLocation}" 2> /dev/null || exit 1 ;;
      "write -g RCT_jsLocation") echo "$7" > "${jsLocation}" ;;
      "delete -g RCT_jsLocation") rm "${jsLocation}" 2> /dev/null || exit 1 ;;
      "read com.apple.launchservices.schemeapproval com.apple.CoreSimulator.CoreSimulatorBridge-->flump")
        cat "${approval}" 2> /dev/null || exit 1 ;;
      "write com.apple.launchservices.schemeapproval com.apple.CoreSimulator.CoreSimulatorBridge-->flump")
        echo "$7" > "${approval}" ;;
      "delete com.apple.launchservices.schemeapproval com.apple.CoreSimulator.CoreSimulatorBridge-->flump")
        rm "${approval}" 2> /dev/null || exit 1 ;;
      *) exit 1 ;;
    esac ;;
  *) exit 1 ;;
esac
`;
  // What each flow saw: the simulator's RCT_jsLocation, the fixture port Maestro was given and the
  // app approved to open flump:// links.
  const seen = join(dir, "seen.log");
  const maestro = `#!/usr/bin/env bash
for arg in "$@"; do [[ $arg == THEME=* ]] && theme=\${arg#THEME=}; done
port=; for arg in "$@"; do [[ $arg == FIXTURE_PORT=* ]] && port=\${arg#FIXTURE_PORT=}; done
echo "$(cat "${jsLocation}" 2> /dev/null) $port $(cat "${approval}" 2> /dev/null)" >> "${seen}"
flow=\${@: -1}; flow=\${flow##*/}; flow=\${flow%.yaml}
echo "maestro $1 $2 $flow $theme" >> "${log}"
for s in ${[...SHOTS, ...TABLET_SHOTS].filter((s) => s !== opts.skipShot).join(" ")}; do : > "$s-$theme.png"; done
${opts.failFlow ? `[ "$flow" = "${opts.failFlow}" ] && exit 1` : ""}
exit 0
`;
  const bin = isolatedPath(dir, {
    fakes: { xcrun, maestro },
    tools: ["find", "sed"],
  });
  const env: NodeJS.ProcessEnv = { ...process.env, PATH: bin };
  delete env.IOS_UDID;
  delete env.METRO_PORT;
  delete env.FIXTURE_PORT;
  if (opts.metroPort !== undefined) {
    env.METRO_PORT = opts.metroPort;
  }
  if (opts.fixturePort !== undefined) {
    env.FIXTURE_PORT = opts.fixturePort;
  }
  if (opts.iosUdid !== undefined) {
    env.IOS_UDID = opts.iosUdid;
  }
  const args = [join(dir, "out"), opts.themes ?? "light", opts.flowSet ?? "full"];
  const result = spawnSync(join(bin, "bash"), [script, ...args], {
    encoding: "utf8",
    env,
  });
  const calls = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [];
  return {
    result,
    calls,
    appearance: readFileSync(appearance, "utf8").trim(),
    seen: existsSync(seen) ? readFileSync(seen, "utf8").trim().split("\n") : [],
    jsLocation: existsSync(jsLocation) ? readFileSync(jsLocation, "utf8").trim() : undefined,
    approval: existsSync(approval) ? readFileSync(approval, "utf8").trim() : undefined,
  };
}
