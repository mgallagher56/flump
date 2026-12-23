/**
 * @jest-environment node
 */
/**
 * run-ios-flows.sh with a fake xcrun and maestro on PATH (S18 follow-up): the same themes, flow
 * sets and screenshot check as run-android-flows.sh, always on one named simulator, with the
 * simulator's appearance put back as it was.
 */
import { BOOTED, runIos } from "./run-ios-flows.harness";

const flowCalls = (calls: Array<string>) => calls.filter((c) => c.startsWith("maestro "));

describe("run-ios-flows.sh", () => {
  it("runs every flow once per theme, each after the app is stopped", () => {
    const { result, calls } = runIos({ themes: "light dark" });
    expect(result.status).toBe(0);
    const flows = flowCalls(calls);
    // Forty-three flows in each theme, as run-android-flows.sets.test.ts counts them.
    expect(flows.filter((c) => c.endsWith(" light"))).toHaveLength(42);
    expect(flows.filter((c) => c.endsWith(" dark"))).toHaveLength(42);
    for (const flow of flows) {
      const before = calls.slice(0, calls.indexOf(flow));
      const lastStop = before.lastIndexOf(`xcrun simctl terminate ${BOOTED} app.flump.mobile`);
      const lastFlow = before.map((c) => c.startsWith("maestro ")).lastIndexOf(true);
      expect(lastStop).toBeGreaterThan(lastFlow);
    }
  });

  it("sets each theme's appearance before its flows and puts the simulator's back at the end", () => {
    const { result, calls, appearance } = runIos({
      themes: "light",
      flowSet: "smoke",
    });
    expect(result.status).toBe(0);
    const set = calls.indexOf(`xcrun simctl ui ${BOOTED} appearance light`);
    expect(set).toBeGreaterThan(-1);
    expect(set).toBeLessThan(calls.indexOf(`maestro --device ${BOOTED} engine-check light`));
    expect(appearance).toBe("dark");
  });

  it("fails before any flow when the appearance does not switch, and puts it back", () => {
    const { result, calls, appearance } = runIos({
      themes: "light",
      appearanceStuck: "light",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Appearance did not switch to light");
    expect(flowCalls(calls)).toEqual([]);
    expect(appearance).toBe("dark");
    // A failed flow puts it back too.
    expect(runIos({ flowSet: "smoke", failFlow: "sign-in" }).appearance).toBe("dark");
  });

  it("targets IOS_UDID when set, otherwise the first booted simulator", () => {
    const named = runIos({
      flowSet: "smoke",
      iosUdid: "AAAAAAAA-0000-0000-0000-000000000001",
    });
    expect(flowCalls(named.calls)[0]).toBe(
      "maestro --device AAAAAAAA-0000-0000-0000-000000000001 engine-check light",
    );
    const first = runIos({
      flowSet: "smoke",
      booted: [
        "    iPhone 18 Pro (BBBBBBBB-0000-0000-0000-000000000002) (Booted) ",
        "    iPhone 17 (CCCCCCCC-0000-0000-0000-000000000003) (Booted) ",
      ],
    });
    expect(flowCalls(first.calls)[0]).toBe(
      "maestro --device BBBBBBBB-0000-0000-0000-000000000002 engine-check light",
    );
  });

  it("points the simulator at the run's Metro and fixture ports, and puts its setting back", () => {
    const given = runIos({
      flowSet: "smoke",
      metroPort: "8083",
      fixturePort: "8789",
    });
    expect(given.result.status).toBe(0);
    expect(given.seen).toEqual([
      "localhost:8083 8789 app.flump.mobile",
      "localhost:8083 8789 app.flump.mobile",
    ]);
    // No setting before the run: none after it, even when a flow fails.
    expect(given.jsLocation).toBeUndefined();
    expect(runIos({ flowSet: "smoke", failFlow: "sign-in" }).jsLocation).toBeUndefined();
    // A setting of the user's own is put back, and the ports default to 8081 and 8787.
    const own = runIos({ flowSet: "smoke", jsLocation: "192.168.1.5:8081" });
    expect(own.seen).toEqual([
      "localhost:8081 8787 app.flump.mobile",
      "localhost:8081 8787 app.flump.mobile",
    ]);
    expect(own.jsLocation).toBe("192.168.1.5:8081");
  });

  it("approves the simulator to open flump:// links before any flow, and puts the approval back", () => {
    // iOS asks "Open in Flump?" the first time `simctl openurl` opens the scheme, and openLink is
    // that command: without the approval the alert stays up over every later flow.
    const fresh = runIos({ flowSet: "smoke" });
    expect(fresh.result.status).toBe(0);
    expect(fresh.seen.every((line) => line.endsWith(" app.flump.mobile"))).toBe(true);
    expect(fresh.approval).toBeUndefined();
    expect(runIos({ flowSet: "smoke", failFlow: "sign-in" }).approval).toBeUndefined();
    // One the simulator already held is put back as it was.
    expect(runIos({ flowSet: "smoke", approval: "host.exp.Exponent" }).approval).toBe(
      "host.exp.Exponent",
    );
  });

  it("stops with a clear message when no simulator is booted or the app is not installed", () => {
    const none = runIos({ booted: [] });
    expect(none.result.status).toBe(1);
    expect(none.result.stderr).toContain("No booted iPhone simulator");
    const missing = runIos({ notInstalled: true });
    expect(missing.result.status).toBe(1);
    expect(missing.result.stderr).toContain("development build is not installed");
    expect(flowCalls([...none.calls, ...missing.calls])).toEqual([]);
  });

  it("a failed flow does not stop the others, and the run then fails", () => {
    const { result, calls } = runIos({ failFlow: "terms-required" });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Flow terms-required failed in light");
    expect(flowCalls(calls)).toHaveLength(42);
  });

  it("runs the smoke set or a list of flows, and fails on a missing screenshot", () => {
    expect(flowCalls(runIos({ flowSet: "smoke" }).calls)).toEqual([
      `maestro --device ${BOOTED} engine-check light`,
      `maestro --device ${BOOTED} sign-in light`,
    ]);
    expect(flowCalls(runIos({ flowSet: "tablet" }).calls)).toEqual([
      `maestro --device ${BOOTED} tablet-sidebar light`,
      `maestro --device ${BOOTED} tablet-wide-pages light`,
    ]);
    expect(flowCalls(runIos({ flowSet: "mortgage,budget" }).calls)).toEqual([
      `maestro --device ${BOOTED} mortgage light`,
      `maestro --device ${BOOTED} budget light`,
    ]);
    const missing = runIos({ flowSet: "smoke", skipShot: "signed-in" });
    expect(missing.result.status).toBe(1);
    expect(missing.result.stderr).toContain("Missing screenshot signed-in-light.png");
  });

  it("refuses an unknown theme, an empty theme list or an unknown flow set before touching the simulator", () => {
    for (const opts of [
      { themes: "sepia" },
      { themes: " " },
      { flowSet: "some" },
      { flowSet: "budget,nope" },
      { flowSet: "../flows/budget" },
      { flowSet: "," },
    ]) {
      const { result, calls } = runIos(opts);
      expect(result.status).toBe(2);
      expect(calls).toEqual([]);
    }
  });
});
