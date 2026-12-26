/**
 * @jest-environment node
 */
/**
 * run-android-flows.sh themes and flow sets (owner, 26 November 2026): pull requests run light only
 * and shared-package pull requests the smoke set; the missing-screenshot check covers exactly the
 * flows and themes that ran.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { run, SHOTS, SITE_SHOTS, TABLET_SHOTS } from "./run-android-flows.harness";

describe("run-android-flows.sh themes and flow sets", () => {
  it("with themes light, runs every flow once, in light only, and checks light screenshots", () => {
    const { result, calls } = run({ themes: "light" });
    expect(result.status).toBe(0);
    const flows = calls.filter((c) => c.startsWith("maestro "));
    expect(flows).toHaveLength(42);
    expect(flows.every((c) => c.endsWith(" light"))).toBe(true);
    expect(calls).toContain("shell cmd uimode night no");
    expect(calls).not.toContain("shell cmd uimode night yes");
  });

  it("the smoke set runs engine-check and sign-in only", () => {
    const { result, calls } = run({ themes: "light", flowSet: "smoke" });
    expect(result.status).toBe(0);
    expect(calls.filter((c) => c.startsWith("maestro "))).toEqual([
      "maestro engine-check light",
      "maestro sign-in light",
    ]);
  });

  it("the tablet set runs the flows-tablet flows only, and needs their screenshots", () => {
    const { result, calls } = run({ themes: "light", flowSet: "tablet" });
    expect(result.status).toBe(0);
    expect(calls.filter((c) => c.startsWith("maestro "))).toEqual([
      "maestro tablet-sidebar light",
      "maestro tablet-wide-pages light",
    ]);
    // A phone flow's screenshot is not required; a tablet flow's is.
    expect(run({ themes: "light", flowSet: "tablet", skipShot: "signed-in" }).result.status).toBe(
      0,
    );
    const missing = run({ themes: "light", flowSet: "tablet", skipShot: "tablet-wide-accounts" });
    expect(missing.result.status).toBe(1);
    expect(missing.result.stderr).toContain("Missing screenshot tablet-wide-accounts-light.png");
  });

  it("the site set takes the website's pictures only, under a demo status bar it takes away again", () => {
    const { result, calls } = run({ themes: "light", flowSet: "site" });
    expect(result.status).toBe(0);
    expect(calls.filter((c) => c.startsWith("maestro "))).toEqual(["maestro site-pictures light"]);
    expect(demoStatusBar(calls)).toEqual([
      "enter",
      "clock -e hhmm 0941",
      "battery -e level 100 -e plugged false",
      "network -e wifi show -e level 4 -e fully true",
      "network -e mobile hide",
      "notifications -e visible false",
      "exit",
    ]);
    expect(calls.indexOf("maestro site-pictures light")).toBeGreaterThan(
      calls.findIndex((c) => c.endsWith("notifications -e visible false")),
    );
    const hidden = calls.indexOf("shell cmd statusbar send-disable-flag notification-icons");
    const shown = calls.indexOf("shell cmd statusbar send-disable-flag none");
    const taken = calls.indexOf("maestro site-pictures light");
    expect([hidden, taken, shown].toSorted((a, b) => a - b)).toEqual([hidden, taken, shown]);
    expect(hidden).toBeGreaterThan(-1);
    const demoAllowed = calls.filter((c) => /^shell settings (put|delete) .*demo_allowed/.test(c));
    expect(demoAllowed).toEqual([
      "shell settings put global sysui_demo_allowed 1",
      "shell settings delete global sysui_demo_allowed",
    ]);
    const missing = run({ themes: "light", flowSet: "site", skipShot: "site-budget" });
    expect(missing.result.status).toBe(1);
    expect(missing.result.stderr).toContain("Missing screenshot site-budget-light.png");
    expect(demoStatusBar(run({ themes: "light", flowSet: "smoke" }).calls)).toEqual([]);
  });

  it("a list of flow names runs just those flows, in the order given", () => {
    const { result, calls } = run({
      themes: "light",
      flowSet: "mortgage,budget",
    });
    expect(result.status).toBe(0);
    expect(calls.filter((c) => c.startsWith("maestro "))).toEqual([
      "maestro mortgage light",
      "maestro budget light",
    ]);
  });

  it("fails on a missing screenshot from a flow that ran, in the theme that ran", () => {
    const light = run({ themes: "light", skipShot: "terms-required" });
    expect(light.result.status).toBe(1);
    expect(light.result.stderr).toContain("Missing screenshot terms-required-light.png");
    const both = run({ skipShot: "signed-in" });
    expect(both.result.stderr).toContain("Missing screenshot signed-in-light.png");
    expect(both.result.stderr).toContain("Missing screenshot signed-in-dark.png");
  });

  it("the smoke set requires its own flows' screenshots, not the others'", () => {
    // terms-required's flow did not run, so its screenshot is not required.
    expect(
      run({ themes: "light", flowSet: "smoke", skipShot: "terms-required" }).result.status,
    ).toBe(0);
    const missing = run({
      themes: "light",
      flowSet: "smoke",
      skipShot: "signed-in",
    });
    expect(missing.result.status).toBe(1);
    expect(missing.result.stderr).toContain("Missing screenshot signed-in-light.png");
  });

  it("refuses an unknown theme, an empty theme list or an unknown flow set or flow before installing", () => {
    for (const opts of [
      { themes: "sepia" },
      { themes: " " },
      { flowSet: "some" },
      { flowSet: "budget,nope" },
      { flowSet: "../flows/budget" },
      { flowSet: "," },
    ]) {
      const { result, calls } = run(opts);
      expect(result.status).toBe(2);
      expect(calls).toEqual([]);
    }
  });

  it("the full set's screenshots are the ones the flows take, each named per theme", () => {
    // The runner reads `- takeScreenshot: <name>-${THEME}` from each flow that ran; a screenshot
    // named any other way would never be checked.
    const text = flowText("flows");
    // The runner reads top-level steps only, so an indented one (inside runFlow, when or repeat)
    // would never be checked: none is allowed.
    expect(text).not.toMatch(/^\s+- takeScreenshot:/m);
    const all = [...text.matchAll(/^- takeScreenshot: (.*)$/gm)].map((m) => m[1] ?? "");
    const perTheme = /^(.+)-\$\{THEME\}$/;
    expect(all.filter((name) => !perTheme.test(name))).toEqual([]);
    expect(all.map((name) => name.replace(perTheme, "$1")).sort()).toEqual([...SHOTS].sort());
  });

  it("the site set's screenshots are the ones its flow takes, each named per theme", () => {
    const all = [...flowText("flows-site").matchAll(/^\s*- takeScreenshot: (.*)$/gm)].map(
      (m) => m[1],
    );
    expect(all).toEqual(SITE_SHOTS.map((name) => `${name}-\${THEME}`));
  });

  it("the tablet set's screenshots are the ones its flows take, each named per theme", () => {
    const text = flowText("flows-tablet");
    expect(text).not.toMatch(/^\s+- takeScreenshot:/m);
    const all = [...text.matchAll(/^- takeScreenshot: (.*)$/gm)].map((m) => m[1] ?? "");
    const perTheme = /^(.+)-\$\{THEME\}$/;
    expect(all.filter((name) => !perTheme.test(name))).toEqual([]);
    expect(all.map((name) => name.replace(perTheme, "$1")).sort()).toEqual(
      [...TABLET_SHOTS].sort(),
    );
  });
});

/** Every flow in one folder of e2e, joined. */
function flowText(dir: "flows" | "flows-site" | "flows-tablet"): string {
  const flowsDir = join(__dirname, dir);
  return readdirSync(flowsDir)
    .filter((f) => f.endsWith(".yaml"))
    .map((f) => readFileSync(join(flowsDir, f), "utf8"))
    .join("\n");
}

function demoStatusBar(calls: Array<string>): Array<string> {
  return calls.flatMap((c) => /systemui\.demo -e command (.*)$/.exec(c)?.[1] ?? []);
}
