/**
 * Runs run-android-flows.sh with a fake adb and maestro on PATH, for run-android-flows.test.ts and
 * run-android-flows.sets.test.ts (two files so each stays under 5 seconds).
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isolatedPath } from "../../../scripts/lib/fake-bin";

const script = join(__dirname, "run-android-flows.sh");
export const SHOTS = [
  "welcome",
  "engine-check",
  "sign-in",
  "signed-in",
  "sign-in-denied",
  "signed-out",
  "session-ended",
  "check-in-summary",
  "check-in-backend-down",
  "terms-required",
  "terms-reader",
  "older-backend",
  "signed-in-again",
  "sign-out-confirm",
  "update-required",
  "tab-home",
  "tab-accounts",
  "tab-budget",
  "tab-pay",
  "tab-more",
  "more-page",
  "link-not-found",
  "not-set-up",
  "onboarding-review",
  "onboarding-question",
  "home-owner",
  "home-renter",
  "home-out-of-step",
  "home-empty",
  "home-cards-renter",
  "home-cards-choose",
  "home-cards-no-budget",
  "budget-renter",
  "budget-what-if",
  "budget-saved",
  "budget-empty",
  "debt-owner",
  "debt-what-if",
  "debt-edit",
  "mortgage-owner",
  "mortgage-rate-change",
  "mortgage-details",
  "mortgage-estimates-hero",
  "mortgage-estimates-result",
  "mortgage-estimates-stamp-duty",
  "pay-renter",
  "pay-working",
  "pay-what-if",
  "pay-saved",
  "savings-owner",
  "savings-what-if",
  "savings-edit",
  "pension-owner",
  "pension-what-if",
  "pension-rules",
  "retirement-owner",
  "retirement-what-if",
  "retirement-rules",
  "retirement-saved",
  "self-assessment-off",
  "self-assessment-hero",
  "self-assessment-added",
  "self-assessment-source",
  "self-assessment-deleted",
  "invoicing-work-log",
  "invoicing-draft",
  "invoicing-paid",
  "invoicing-strip",
  "accounts-owner",
  "accounts-joint",
  "accounts-empty",
  "accounts-out-of-step",
  "account-joint-mortgage",
  "account-not-found",
  "account-add-empty",
  "account-add-filled",
  "account-add-saved",
  "account-add-needs-plan",
  "account-quick-update",
  "account-edit",
  "account-delete-confirm",
  "account-delete-done",
  "history-owner",
  "history-two-months",
  "settings-net-worth-saved",
  "home-not-counting-property",
  "settings-theme-dark",
  "settings-theme-system",
  "settings-data",
  "account-deleted",
  "calculators-list",
  "calculators-overdraft",
  "calculators-pay-rise",
  "signed-out-calculators-list",
  "signed-out-calculator",
  "connect-ai-choose",
  "connect-ai-steps",
  "send-feedback-form",
  "send-feedback-sent",
];
/** The screenshots the tablet flows (flows-tablet, the "tablet" flow set) take, per theme. */
export const TABLET_SHOTS = [
  "tablet-sidebar-home",
  "tablet-sidebar-accounts",
  "tablet-sidebar-settings",
  "tablet-wide-home",
  "tablet-wide-accounts",
  "tablet-wide-settings",
  "tablet-wide-calculators",
  "tablet-wide-calculator",
  "tablet-upright-calculator",
];

/** The screenshots the website's phone pictures come from (flows-site, the "site" flow set). */
export const SITE_SHOTS = ["site-home", "site-budget", "site-check-in"];

/** A line of `dumpsys package` for Chrome's local network permission. */
const permissionLine = (granted: boolean) =>
  `echo "        android.permission.ACCESS_LOCAL_NETWORK: granted=${granted}, flags=[ USER_SET]"`;

export function run(
  opts: {
    screensStay?: boolean;
    nightStuck?: boolean;
    /** An animation scale the fake adb will not change. */
    scaleStuck?: string;
    failFlow?: string;
    /** A screenshot the fake maestro leaves out. */
    skipShot?: string;
    themes?: string;
    flowSet?: string;
    androidSerial?: string;
    devices?: Array<string>;
    fixturePort?: string;
    /** Chrome's local network permission, as dumpsys tells it; left out, Chrome has no such line. */
    chromeLocalNetwork?: "granted" | "refused";
  } = {},
) {
  const dir = mkdtempSync(join(tmpdir(), "flows-"));
  const log = join(dir, "adb.log");
  const maestroLog = join(dir, "maestro.log");
  const night = join(dir, "night");
  writeFileSync(night, "no");
  // The emulator's animation scales before the run: one never set (Android answers "null").
  const scales = join(dir, "scales");
  mkdirSync(scales);
  writeFileSync(join(scales, "window_animation_scale"), "1.0");
  writeFileSync(join(scales, "animator_duration_scale"), "0.5");
  // The PATH holds the fakes and links to the named real tools only (isolatedPath), so a real adb
  // or maestro on the machine can never answer in place of a fake.
  const devicesOutput = (opts.devices ?? ["emulator-5554\tdevice"])
    .map((line) => `printf '%s\\n' '${line.replaceAll("'", String.raw`'\''`)}'`)
    .join("; ");
  const serials = join(dir, "serials.log");
  // The Chrome in use, then the factory version an update leaves behind, never granted.
  const chromePackage = opts.chromeLocalNetwork
    ? `${permissionLine(opts.chromeLocalNetwork === "granted")}; ${permissionLine(false)}`
    : 'echo "  (no permission lines)"';
  const adb = `#!/usr/bin/env bash
echo "$*" >> "${log}"
echo "\${ANDROID_SERIAL:-none}" >> "${serials}"
case "$*" in
  "devices")
    echo "List of devices attached"
    ${devicesOutput} ;;
  "shell dumpsys activity activities")
    ${opts.screensStay ? 'echo "  * ActivityRecord{abc u0 io.flump.app/.MainActivity t9}"' : 'echo "  (nothing)"'} ;;
  "shell dumpsys package com.android.chrome") ${chromePackage} ;;
  "shell cmd uimode night yes") ${opts.nightStuck ? "" : `echo yes > "${night}"`} ;;
  "shell cmd uimode night no") echo no > "${night}" ;;
  "shell cmd uimode night") echo "Night mode: $(cat "${night}")" ;;
  "shell settings get global "*) cat "${scales}/$5" 2>/dev/null || echo null ;;
  "shell settings put global "*) [ "$5" = "${opts.scaleStuck ?? ""}" ] || echo "$6" > "${scales}/$5" ;;
  "shell settings delete global "*) rm -f "${scales}/$5" ;;
esac
`;
  // The fake maestro writes every screenshot the runner requires for the theme it is given. It uses
  // shell built-ins only: a process per screenshot (touch) was some 1,900 spawns per theme, which
  // made this file take 5 to 22 seconds on a busy machine.
  const maestro = `#!/usr/bin/env bash
for arg in "$@"; do [[ $arg == THEME=* ]] && theme=\${arg#THEME=}; done
flow=\${@: -1}; flow=\${flow##*/}; flow=\${flow%.yaml}
echo "maestro $flow $theme" >> "${log}"
echo "$*" >> "${maestroLog}"
for s in ${[...SHOTS, ...TABLET_SHOTS, ...SITE_SHOTS].filter((s) => s !== opts.skipShot).join(" ")}; do : > "$s-$theme.png"; done
${opts.failFlow ? `[ "$flow" = "${opts.failFlow}" ] && exit 1` : ""}
exit 0
`;
  const bin = isolatedPath(dir, {
    fakes: { adb, maestro },
    tools: ["find", "sed"],
  });
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PATH: bin,
    SETTLE_TRIES: "2",
  };
  delete env.FIXTURE_PORT;
  if (opts.fixturePort !== undefined) {
    env.FIXTURE_PORT = opts.fixturePort;
  }
  if (opts.androidSerial === undefined) {
    delete env.ANDROID_SERIAL;
  } else {
    env.ANDROID_SERIAL = opts.androidSerial;
  }
  const args = [join(dir, "app.apk"), join(dir, "out"), opts.themes ?? "light dark"];
  const result = spawnSync(join(bin, "bash"), [script, ...args, opts.flowSet ?? "full"], {
    encoding: "utf8",
    env,
  });
  const calls = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [];
  const maestroCalls = existsSync(maestroLog)
    ? readFileSync(maestroLog, "utf8").trim().split("\n")
    : [];
  // The emulator each adb call went to, apart from `adb devices`, which lists them all.
  const adbSerials = existsSync(serials)
    ? readFileSync(serials, "utf8")
        .trim()
        .split("\n")
        .filter((_, i) => calls[i] !== "devices")
    : [];
  return { result, calls, maestroCalls, adbSerials };
}
