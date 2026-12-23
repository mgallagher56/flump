import { act, renderHook } from "@testing-library/react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import {
  createFrameRateCheck,
  decideScenePower,
  readDeviceHints,
  readWebgl,
  useScenePower,
} from "./useScenePower";
import type { ScenePowerInputs } from "./useScenePower";

function mockReducedMotion(initial: boolean) {
  let matches = initial;
  const listeners = new Set<() => void>();
  const mql = {
    get matches() {
      return matches;
    },
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
  };
  Object.defineProperty(window, "matchMedia", { value: () => mql, configurable: true });
  return (value: boolean) => {
    matches = value;
    for (const l of [...listeners]) {
      l();
    }
  };
}

const capable: ScenePowerInputs = {
  reducedMotion: false,
  saveData: false,
  deviceMemoryGb: 8,
  cores: 8,
  webgl: true,
};

describe("decideScenePower", () => {
  it("goes live on a capable device", () => {
    expect(decideScenePower(capable)).toEqual({ mode: "live", reason: null });
  });

  it("is still under reduced motion", () => {
    expect(decideScenePower({ ...capable, reducedMotion: true })).toEqual({
      mode: "still",
      reason: "reduced-motion",
    });
  });

  it("is still with data saver on", () => {
    expect(decideScenePower({ ...capable, saveData: true }).reason).toBe("save-data");
  });

  it("is still under 4 GB of memory, live at exactly 4, and live when memory is unknown", () => {
    expect(decideScenePower({ ...capable, deviceMemoryGb: 2 }).reason).toBe("low-memory");
    expect(decideScenePower({ ...capable, deviceMemoryGb: 4 }).mode).toBe("live");
    expect(decideScenePower({ ...capable, deviceMemoryGb: undefined }).mode).toBe("live");
  });

  it("is still under 4 cores, live at exactly 4, and live when cores are unknown", () => {
    expect(decideScenePower({ ...capable, cores: 3 }).reason).toBe("few-cores");
    expect(decideScenePower({ ...capable, cores: 4 }).mode).toBe("live");
    expect(decideScenePower({ ...capable, cores: undefined }).mode).toBe("live");
  });

  it("is still without WebGL", () => {
    expect(decideScenePower({ ...capable, webgl: false }).reason).toBe("no-webgl");
  });

  it("is still where WebGL is drawn on the processor, and live when that is unknown", () => {
    expect(decideScenePower({ ...capable, softwareWebgl: true })).toEqual({
      mode: "still",
      reason: "software-webgl",
    });
    expect(decideScenePower({ ...capable, softwareWebgl: undefined }).mode).toBe("live");
  });

  it("is still under 28 fps, live at exactly 28, and live before measuring", () => {
    expect(decideScenePower({ ...capable, fps: 27.9 }).reason).toBe("slow-frames");
    expect(decideScenePower({ ...capable, fps: 28 }).mode).toBe("live");
    expect(decideScenePower({ ...capable, fps: undefined }).mode).toBe("live");
  });

  it("names the first failing check in order", () => {
    const weak = { reducedMotion: true, saveData: true, deviceMemoryGb: 1, cores: 1, webgl: false };
    expect(decideScenePower(weak).reason).toBe("reduced-motion");
    expect(decideScenePower({ ...weak, reducedMotion: false }).reason).toBe("save-data");
    expect(decideScenePower({ ...weak, reducedMotion: false, saveData: false }).reason).toBe(
      "low-memory",
    );
  });
});

const canvas = (context: object | null) => ({
  getContext: (kind: string) => (kind === "webgl" ? context : null),
});

const doc = (context: object | null) =>
  ({ createElement: () => canvas(context) }) as unknown as Document;

/** A context whose renderer is `name`; `masked` is all the browser says without the debug extension. */
const namedContext = (name: string | null, masked = "WebKit WebGL", onRelease = () => {}) => ({
  RENDERER: 1,
  getExtension: (extension: string) =>
    extension === "WEBGL_lose_context"
      ? { loseContext: onRelease }
      : name === null
        ? null
        : { UNMASKED_RENDERER_WEBGL: 2 },
  getParameter: (parameter: number) => (parameter === 2 ? name : masked),
});

describe("readDeviceHints and readWebgl", () => {
  it("reads the navigator's hints and leaves missing ones unknown", () => {
    expect(
      readDeviceHints({ deviceMemory: 2, hardwareConcurrency: 6, connection: { saveData: true } }),
    ).toEqual({ saveData: true, deviceMemoryGb: 2, cores: 6 });
    expect(readDeviceHints({})).toEqual({
      saveData: false,
      deviceMemoryGb: undefined,
      cores: undefined,
    });
    expect(readDeviceHints(undefined).saveData).toBe(false);
  });

  it("finds WebGL from a canvas, releases the probe, and is false without one or on a throw", () => {
    let released = 0;
    const gl = namedContext("Apple GPU", undefined, () => released++);
    expect(readWebgl(doc(gl))).toEqual({ webgl: true, softwareWebgl: false });
    expect(released).toBe(1);
    const none = { webgl: false, softwareWebgl: false };
    expect(readWebgl(doc(null))).toEqual(none);
    const throwing = {
      createElement: () => {
        throw new Error("blocked");
      },
    } as unknown as Document;
    expect(readWebgl(throwing)).toEqual(none);
    expect(readWebgl(undefined)).toEqual(none);
  });

  it.each([
    [
      "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)",
    ],
    ["llvmpipe (LLVM 19.1.1, 256 bits)"],
    ["ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)"],
    ["Apple Software Renderer"],
  ])("knows %s draws on the processor", (name) => {
    expect(readWebgl(doc(namedContext(name))).softwareWebgl).toBe(true);
    // A browser without the debug extension may say it in the plain name.
    expect(readWebgl(doc(namedContext(null, name))).softwareWebgl).toBe(true);
  });

  it.each([
    ["ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)"],
    ["ANGLE (Apple, ANGLE Metal Renderer: Apple M4, Unspecified Version)"],
    ["Adreno (TM) 730"],
    ["Mali-G78"],
  ])("leaves %s to the frame rate check", (name) => {
    expect(readWebgl(doc(namedContext(name)))).toEqual({ webgl: true, softwareWebgl: false });
  });

  it("counts a browser that hides the name as having a graphics chip", () => {
    expect(readWebgl(doc(namedContext(null))).softwareWebgl).toBe(false);
  });
});

/** Ticks at a steady rate for `ms`, from `start`; returns the verdicts and the end time. */
function run(check: ReturnType<typeof createFrameRateCheck>, fps: number, ms: number, start = 0) {
  const verdicts = [];
  const step = 1000 / fps;
  let now = start;
  for (; now <= start + ms; now += step) {
    const v = check.tick(now);
    if (v) {
      verdicts.push(v.kind);
    }
  }
  return { verdicts, end: now };
}

/** A check whose page visibility the test sets. */
function withVisibility() {
  const page = { hidden: false };
  return { page, check: createFrameRateCheck({ isHidden: () => page.hidden }) };
}

describe("createFrameRateCheck", () => {
  it("settles at 60 fps after the first two-second window", () => {
    expect(run(createFrameRateCheck(), 60, 4500).verdicts).toEqual(["settled"]);
  });

  it("downgrades under 40 fps, then settles if the second window reaches 28", () => {
    const check = createFrameRateCheck();
    const first = run(check, 30, 2100);
    expect(first.verdicts).toEqual(["downgrade"]);
    expect(run(check, 30, 2500, first.end).verdicts).toEqual(["settled"]);
  });

  it("is too slow when the second window stays under 28 fps", () => {
    const check = createFrameRateCheck();
    const first = run(check, 20, 2100);
    expect(run(check, 20, 2500, first.end).verdicts).toEqual(["too-slow"]);
  });

  it("does not count a pause after reset as slow frames", () => {
    const check = createFrameRateCheck();
    run(check, 60, 1000);
    check.reset();
    // Ten seconds hidden, then steady frames again: still fast.
    expect(run(check, 60, 2500, 11_000).verdicts).toEqual(["settled"]);
  });

  it("ignores frames ticked while the page is hidden, however slow", () => {
    const { page, check } = withVisibility();
    page.hidden = true;
    // A throttled background page: 5 fps for ten seconds would be downgrade then too slow if counted.
    expect(run(check, 5, 10_000).verdicts).toEqual([]);
    page.hidden = false;
    // Visible again at 60 fps: 1 s settle, then one 2 s window settles.
    expect(run(check, 60, 3500, 10_100).verdicts).toEqual(["settled"]);
  });

  it("does not count the first second after the page shows again", () => {
    const { page, check } = withVisibility();
    run(check, 60, 1000);
    page.hidden = true;
    check.reset();
    page.hidden = false;
    // Back from the background: 10 fps for 950 ms, then 45 fps. Counted, the first window would be
    // (9 + 47) frames over 2 s, 28 fps, a downgrade; settled out, it is 45 fps.
    const slow = run(check, 10, 950, 5000);
    expect(slow.verdicts).toEqual([]);
    const rest = run(check, 45, 2500, slow.end);
    expect(rest.verdicts).toEqual(["settled"]);
  });

  it("starts the settle on the first frame after a hidden tick, and counts from exactly 1 s", () => {
    const { page, check } = withVisibility();
    page.hidden = true;
    expect(check.tick(0)).toBeNull();
    page.hidden = false;
    // The settle runs from the first visible frame (at 100) to 1100; frames 4 apart then count.
    for (let now = 100; now < 1100; now += 4) {
      expect(check.tick(now)).toBeNull();
    }
    // At 1100 the window starts; 2 s of 4 ms frames is 250 fps: settled, never a downgrade.
    let verdict = null;
    for (let now = 1100; now <= 3100 && !verdict; now += 4) {
      verdict = check.tick(now);
    }
    expect(verdict).toEqual({ kind: "settled", fps: 250 });
  });

  it("drops a visible page whose frames come 300 ms apart: slow frames are never a pause", () => {
    // 3.3 fps, as a software renderer on a busy machine: a downgrade after the first two
    // seconds, too slow after the next two, so the still shows within the first seconds.
    const check = createFrameRateCheck({ isHidden: () => false });
    expect(run(check, 1000 / 300, 4500).verdicts).toEqual(["downgrade", "too-slow"]);
  });

  it("drops a visible page with one frame every 2 s", () => {
    const check = createFrameRateCheck({ isHidden: () => false });
    expect(run(check, 0.5, 6000).verdicts).toEqual(["downgrade", "too-slow"]);
  });

  it("is still too slow at a steady 20 fps on a visible page", () => {
    const { check } = withVisibility();
    expect(run(check, 20, 4500).verdicts).toEqual(["downgrade", "too-slow"]);
  });
});

function Probe() {
  const power = useScenePower();
  return createElement("span", null, `${power.mode}:${power.reason}`);
}

describe("useScenePower", () => {
  it("renders the still on the server, before the browser is asked", () => {
    mockReducedMotion(false);
    expect(renderToString(createElement(Probe))).toBe("<span>still:pending</span>");
  });

  it("decides from the device after mount and falls back for good on slow frames", () => {
    mockReducedMotion(false);
    Object.defineProperty(navigator, "deviceMemory", { value: 8, configurable: true });
    Object.defineProperty(navigator, "hardwareConcurrency", { value: 8, configurable: true });
    const original = document.createElement.bind(document);
    document.createElement = ((tag: string) =>
      tag === "canvas"
        ? { getContext: () => namedContext(null) }
        : original(tag)) as typeof document.createElement;
    try {
      const { result } = renderHook(() => useScenePower());
      expect(result.current).toMatchObject({ mode: "live", reason: null });
      act(() => result.current.reportFps(20));
      expect(result.current).toMatchObject({ mode: "still", reason: "slow-frames" });
      act(() => result.current.reportFps(60));
      expect(result.current.reason).toBe("slow-frames");
    } finally {
      document.createElement = original;
    }
  });

  it("is still without WebGL, and at once when reduced motion turns on", () => {
    const setReduced = mockReducedMotion(false);
    const { result } = renderHook(() => useScenePower());
    // happy-dom's canvas has no WebGL.
    expect(result.current.reason).toBe("no-webgl");
    act(() => setReduced(true));
    expect(result.current).toMatchObject({ mode: "still", reason: "reduced-motion" });
  });
});

/** Shows the page as hidden or not, as the browser reports it. */
const hidePage = (hidden: boolean) =>
  Object.defineProperty(document, "hidden", { configurable: true, value: hidden });

describe("readDeviceHints and readWebgl at the edges", () => {
  it("leaves a hint that is not a real number unknown", () => {
    const hints = readDeviceHints({
      deviceMemory: Number.NaN,
      hardwareConcurrency: Number.POSITIVE_INFINITY,
    });
    expect(hints).toEqual({ saveData: false, deviceMemoryGb: undefined, cores: undefined });
  });

  it("still finds WebGL where the browser cannot release the probe", () => {
    const gl = { ...namedContext("Apple GPU"), getExtension: () => null };
    expect(readWebgl(doc(gl))).toEqual({ webgl: true, softwareWebgl: false });
  });
});

/** `count` frames after `start`, the last exactly two seconds after it. */
const twoSeconds = (
  check: ReturnType<typeof createFrameRateCheck>,
  start: number,
  count: number,
) => {
  for (let i = 1; i < count; i += 1) {
    check.tick(start + i);
  }
  return check.tick(start + 2000);
};

const setMemory = (value: number) =>
  Object.defineProperty(navigator, "deviceMemory", { value, configurable: true });

describe("createFrameRateCheck at the edges", () => {
  afterEach(() => {
    Reflect.deleteProperty(document, "hidden");
  });

  it("reads the page's own visibility when it is given none", () => {
    const check = createFrameRateCheck();
    hidePage(true);
    expect(run(check, 5, 10_000).verdicts).toEqual([]);
    hidePage(false);
    expect(run(createFrameRateCheck(), 5, 2500).verdicts).toEqual(["downgrade"]);
  });

  it("starts again after a hidden frame, counting none from before it", () => {
    const { page, check } = withVisibility();
    run(check, 60, 1000);
    page.hidden = true;
    check.tick(1100);
    page.hidden = false;
    // Hidden for ten seconds. Counted from the first window, 60 frames over 12 s is 5 fps.
    expect(run(check, 60, 3500, 11_100).verdicts).toEqual(["settled"]);
  });

  it("does not count the first second after a hidden frame", () => {
    const { page, check } = withVisibility();
    page.hidden = true;
    check.tick(0);
    page.hidden = false;
    // As above: 10 fps for 950 ms would make the first window 28 fps, a downgrade.
    const slow = run(check, 10, 950, 5000);
    expect(slow.verdicts).toEqual([]);
    expect(run(check, 45, 2500, slow.end).verdicts).toEqual(["settled"]);
  });

  it("settles at exactly 40 fps, and at exactly 28 after a downgrade", () => {
    const { check } = withVisibility();
    check.tick(0);
    // 80 frames in 2 s is 40 fps.
    expect(twoSeconds(check, 0, 80)).toEqual({ kind: "settled", fps: 40 });

    const slower = withVisibility().check;
    slower.tick(0);
    // 60 frames is 30 fps, then 56 frames is 28 fps.
    expect(twoSeconds(slower, 0, 60)).toEqual({ kind: "downgrade", fps: 30 });
    expect(twoSeconds(slower, 2000, 56)).toEqual({ kind: "settled", fps: 28 });
  });
});

describe("useScenePower on a device", () => {
  const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "getContext");
  beforeEach(() => {
    mockReducedMotion(false);
    Object.defineProperty(navigator, "hardwareConcurrency", { value: 8, configurable: true });
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value: () => namedContext(null),
      configurable: true,
    });
  });
  afterEach(() => {
    if (original) {
      Object.defineProperty(HTMLCanvasElement.prototype, "getContext", original);
    }
  });

  it("reads the browser's own hints", () => {
    setMemory(2);
    expect(renderHook(() => useScenePower()).result.current.reason).toBe("low-memory");
  });

  it.each([60, 28])("drops to the still on slow frames after an earlier %d fps", (earlier) => {
    setMemory(8);
    const { result } = renderHook(() => useScenePower());
    act(() => result.current.reportFps(earlier));
    expect(result.current.mode).toBe("live");
    act(() => result.current.reportFps(20));
    expect(result.current.reason).toBe("slow-frames");
  });
});
