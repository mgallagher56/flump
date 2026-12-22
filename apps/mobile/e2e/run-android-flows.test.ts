/**
 * @jest-environment node
 */
/**
 * run-android-flows.sh with a fake adb and maestro on PATH (E12 S2a). Pins the fix for CI run
 * 45649031045: the app is stopped, and its screens gone, before each theme switch; a theme that
 * does not switch, or screens that will not go, fail the run instead of being retried.
 */
import { run } from "./run-android-flows.harness";

const scalePuts = (calls: Array<string>) =>
  calls.filter((c) => /^shell settings (put|delete) global /.test(c));

describe("run-android-flows.sh", () => {
  it("stops the app and waits for its screens to go before each theme switch", () => {
    const { result, calls } = run();
    expect(result.status).toBe(0);
    for (const mode of ["no", "yes"]) {
      const switchAt = calls.indexOf(`shell cmd uimode night ${mode}`);
      const stopAt = calls.lastIndexOf("shell am force-stop app.flump.mobile", switchAt);
      expect(stopAt).toBeGreaterThan(-1);
      expect(calls.slice(stopAt, switchAt)).toContain("shell dumpsys activity activities");
    }
  });

  it("stops the app and waits for its screens to go before the install replaces it", () => {
    const { result, calls } = run({ themes: "light", flowSet: "budget" });
    expect(result.status).toBe(0);
    const install = calls.findIndex((c) => c.startsWith("install "));
    const before = calls.slice(0, install);
    const stop = before.indexOf("shell am force-stop app.flump.mobile");
    expect(stop).toBeGreaterThan(-1);
    expect(before.slice(stop)).toContain("shell dumpsys activity activities");
  });

  it("runs one flow at a time, each after a stop and settle, in both themes", () => {
    const { result, calls } = run();
    expect(result.status).toBe(0);
    const flows = calls.filter((c) => c.startsWith("maestro "));
    // Forty-three flows in each theme (account-add, account-delete, account-detail,
    // account-edit, accounts-list, budget, calculators, check-in-backend-down,
    // check-in-walkthrough, connect-ai, debt, delete-account, engine-check, home-empty, home-strip,
    // home-with-data, invoicing, mortgage, mortgage-estimates, net-worth-history, not-invited, not-set-up,
    // onboarding, older-backend, pay, pension, retirement, savings, self-assessment, send-feedback, session-ended,
    // settings-export, settings-hide-amounts, settings-net-worth, settings-theme, sign-in, sign-in-after-sign-out,
    // sign-in-denied, sign-out, signed-out-calculators, tabs, terms-required, update-required).
    expect(flows).toHaveLength(86);
    for (const flow of flows) {
      const at = calls.indexOf(flow);
      const before = calls.slice(0, at);
      const lastStop = before.lastIndexOf("shell am force-stop app.flump.mobile");
      const lastFlow = before.map((c) => c.startsWith("maestro ")).lastIndexOf(true);
      expect(lastStop).toBeGreaterThan(lastFlow);
      expect(calls.slice(lastStop, at)).toContain("shell dumpsys activity activities");
    }
  });

  it("a failed flow does not stop the others, and the run then fails", () => {
    const { result, calls } = run({ failFlow: "not-invited" });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Flow not-invited failed in light");
    expect(calls.filter((c) => c.startsWith("maestro "))).toHaveLength(86);
  });

  it("fails, without retrying, when the screens are still alive after the force-stop", () => {
    const { result, calls } = run({ screensStay: true });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("still alive");
    expect(calls).not.toContain("shell cmd uimode night no");
  });

  it("fails when night mode does not switch", () => {
    const { result } = run({ nightStuck: true });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Night mode did not switch to yes");
  });

  it("turns the animation scales off before the app is installed and puts them back at the end", () => {
    const { result, calls } = run({ themes: "light", flowSet: "budget" });
    expect(result.status).toBe(0);
    expect(scalePuts(calls)).toEqual([
      "shell settings put global window_animation_scale 0",
      "shell settings put global transition_animation_scale 0",
      "shell settings put global animator_duration_scale 0",
      "shell settings put global window_animation_scale 1.0",
      "shell settings delete global transition_animation_scale",
      "shell settings put global animator_duration_scale 0.5",
    ]);
    const lastOff = calls.indexOf("shell settings put global animator_duration_scale 0");
    expect(lastOff).toBeLessThan(calls.findIndex((c) => c.startsWith("install ")));
    expect(lastOff).toBeLessThan(calls.indexOf("maestro budget light"));
  });

  it("puts the animation scales back when the run fails", () => {
    for (const opts of [{ screensStay: true }, { failFlow: "budget", flowSet: "budget" }]) {
      const { result, calls } = run({ themes: "light", ...opts });
      expect(result.status).toBe(1);
      expect(scalePuts(calls).slice(-3)).toEqual([
        "shell settings put global window_animation_scale 1.0",
        "shell settings delete global transition_animation_scale",
        "shell settings put global animator_duration_scale 0.5",
      ]);
    }
  });

  it("lets Chrome reach the fixture server before any flow, and takes that back at the end", () => {
    const permission = "com.android.chrome android.permission.ACCESS_LOCAL_NETWORK";
    for (const failFlow of [undefined, "budget"]) {
      const { calls } = run({
        themes: "light",
        flowSet: "budget",
        chromeLocalNetwork: "refused",
        failFlow,
      });
      const grant = calls.indexOf(`shell pm grant ${permission}`);
      const flow = calls.indexOf("maestro budget light");
      expect(grant).toBeGreaterThan(-1);
      expect(flow).toBeGreaterThan(grant);
      expect(calls.indexOf(`shell pm revoke ${permission}`)).toBeGreaterThan(flow);
    }
  });

  it.each([
    { state: "already granted", chromeLocalNetwork: "granted" as const },
    { state: "not asked for by an older Chrome", chromeLocalNetwork: undefined },
  ])("leaves Chrome's permission alone when it is $state", ({ chromeLocalNetwork }) => {
    const { result, calls } = run({ themes: "light", flowSet: "budget", chromeLocalNetwork });
    expect(result.status).toBe(0);
    expect(calls.filter((c) => /^shell pm (grant|revoke) /.test(c))).toEqual([]);
  });

  it("fails before installing when an animation scale will not turn off", () => {
    const { result, calls } = run({ scaleStuck: "transition_animation_scale" });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Could not turn off the emulator's transition_animation_scale");
    expect(calls.some((c) => c.startsWith("install "))).toBe(false);
    expect(calls.some((c) => c.startsWith("maestro "))).toBe(false);
  });

  it("sends Maestro and every adb call to ANDROID_SERIAL when it is set", () => {
    const { result, maestroCalls, adbSerials } = run({
      themes: "light",
      flowSet: "smoke",
      androidSerial: "emulator-5556",
      devices: ["emulator-5554\tdevice", "emulator-5556\tdevice"],
    });
    expect(result.status).toBe(0);
    expect(maestroCalls).toHaveLength(2);
    for (const call of maestroCalls) {
      expect(call.startsWith("--device emulator-5556 test ")).toBe(true);
    }
    expect(adbSerials.length).toBeGreaterThan(0);
    expect(new Set(adbSerials)).toEqual(new Set(["emulator-5556"]));
  });

  it("with ANDROID_SERIAL unset, sends Maestro and every adb call to the first booted emulator", () => {
    const { result, maestroCalls, adbSerials } = run({
      themes: "light",
      flowSet: "smoke",
      devices: ["emulator-5552\toffline", "emulator-5554\tdevice", "emulator-5556\tdevice"],
    });
    expect(result.status).toBe(0);
    expect(maestroCalls).toHaveLength(2);
    for (const call of maestroCalls) {
      expect(call.startsWith("--device emulator-5554 test ")).toBe(true);
    }
    // adb with two devices and no serial refuses, so every call after the listing names one.
    expect(new Set(adbSerials)).toEqual(new Set(["emulator-5554"]));
  });

  it("stops before touching any device when ANDROID_SERIAL is unset and no emulator is booted", () => {
    const { result, calls, maestroCalls } = run({
      themes: "light",
      flowSet: "smoke",
      devices: ["emulator-5552\toffline"],
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("No booted emulator");
    expect(calls).toEqual(["devices"]);
    expect(maestroCalls).toEqual([]);
  });

  it("gives Maestro the run's fixture port, 8787 when none is given", () => {
    const given = run({
      themes: "light",
      flowSet: "smoke",
      fixturePort: "8790",
    });
    expect(given.result.status).toBe(0);
    for (const call of given.maestroCalls) {
      expect(call).toContain(" -e FIXTURE_PORT=8790 ");
    }
    const unset = run({ themes: "light", flowSet: "smoke" });
    for (const call of unset.maestroCalls) {
      expect(call).toContain(" -e FIXTURE_PORT=8787 ");
    }
  });
});
