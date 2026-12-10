/**
 * Runs run-ios-flows.sh with a fake xcrun and maestro on PATH, for run-ios-flows.test.ts. The fake
 * simulator keeps its appearance in a file, so a test can read what the runner left behind.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isolatedPath } from "../../../scripts/lib/fake-bin";
import { SHOTS } from "./run-android-flows.harness";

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
  } = {},
) {
  const dir = mkdtempSync(join(tmpdir(), "ios-flows-"));
  const log = join(dir, "calls.log");
  const appearance = join(dir, "appearance");
  writeFileSync(appearance, "dark");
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
  *) exit 1 ;;
esac
`;
  const maestro = `#!/usr/bin/env bash
for arg in "$@"; do [[ $arg == THEME=* ]] && theme=\${arg#THEME=}; done
flow=\${@: -1}; flow=\${flow##*/}; flow=\${flow%.yaml}
echo "maestro $1 $2 $flow $theme" >> "${log}"
for s in ${SHOTS.filter((s) => s !== opts.skipShot).join(" ")}; do : > "$s-$theme.png"; done
${opts.failFlow ? `[ "$flow" = "${opts.failFlow}" ] && exit 1` : ""}
exit 0
`;
  const bin = isolatedPath(dir, { fakes: { xcrun, maestro }, tools: ["find", "sed"] });
  const env: NodeJS.ProcessEnv = { ...process.env, PATH: bin };
  delete env.IOS_UDID;
  if (opts.iosUdid !== undefined) {
    env.IOS_UDID = opts.iosUdid;
  }
  const args = [join(dir, "out"), opts.themes ?? "light", opts.flowSet ?? "full"];
  const result = spawnSync(join(bin, "bash"), [script, ...args], { encoding: "utf8", env });
  const calls = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [];
  return {
    result,
    calls,
    appearance: readFileSync(appearance, "utf8").trim(),
  };
}
