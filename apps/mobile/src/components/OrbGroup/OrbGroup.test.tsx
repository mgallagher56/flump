import { act, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Animated, AppState, Easing, StyleSheet } from "react-native";
import type { AppStateStatus } from "react-native";
import { memoryMotionPreferenceStore } from "../../device/motionPreference";
import { asElement, stringProp } from "../../testing/hostTree";
import { viewStyle } from "../../testing/styles";
import { MotionProvider } from "../../theme/MotionProvider/MotionProvider";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { OrbGroup } from "./OrbGroup";
import { orbGroupStates } from "./OrbGroup.states";
import {
  CROSS_OFFSET,
  DRIFT_DURATION,
  DRIFT_EASING,
  driftFrames,
  ORB_DRIFT,
  ORB_TONES_BY_AREA,
} from "./OrbGroup.styles";
import type { OrbArea } from "./OrbGroup.styles";

// Jest turns every image into the number 1, so each W1 orb file gets a name the tests can read.
jest.mock("../../../../../packages/ui/src/assets/orbs/teal-light.webp", () => "teal-light");
jest.mock("../../../../../packages/ui/src/assets/orbs/teal-dark.webp", () => "teal-dark");
jest.mock("../../../../../packages/ui/src/assets/orbs/sky-light.webp", () => "sky-light");
jest.mock("../../../../../packages/ui/src/assets/orbs/sky-dark.webp", () => "sky-dark");
jest.mock("../../../../../packages/ui/src/assets/orbs/violet-light.webp", () => "violet-light");
jest.mock("../../../../../packages/ui/src/assets/orbs/violet-dark.webp", () => "violet-dark");
jest.mock("../../../../../packages/ui/src/assets/orbs/rose-light.webp", () => "rose-light");
jest.mock("../../../../../packages/ui/src/assets/orbs/rose-dark.webp", () => "rose-dark");

const HIDDEN = { includeHiddenElements: true } as const;

let reduceTransparency = false;
let darkerColours = false;
beforeEach(() => {
  reduceTransparency = false;
  darkerColours = false;
  jest
    .spyOn(AccessibilityInfo, "isDarkerSystemColorsEnabled")
    .mockImplementation(() => Promise.resolve(darkerColours));
  jest
    .spyOn(AccessibilityInfo, "isReduceTransparencyEnabled")
    .mockImplementation(() => Promise.resolve(reduceTransparency));
  jest.spyOn(AccessibilityInfo, "isHighTextContrastEnabled").mockResolvedValue(false);
});
afterEach(() => jest.restoreAllMocks());

async function draw(area: OrbArea, scheme: "light" | "dark" = "light") {
  await render(
    <ThemeProvider scheme={scheme}>
      <OrbGroup area={area} testID="o" />
    </ThemeProvider>,
  );
  // Let the accessibility settings answer.
  await act(async () => {});
}

const sources = () =>
  [1, 2, 3].map((slot) =>
    stringProp(asElement(screen.getByTestId(`o-${slot}`, HIDDEN).children[0]), "source"),
  );

describe("OrbGroup", () => {
  it.each([
    // Web's ORB_TONES_BY_AREA (packages/ui OrbGroup), copied by hand: slots 1 to 3.
    ["accounts", ["teal", "sky", "violet"]],
    ["budget", ["rose", "sky", "teal"]],
    ["pay", ["rose", "sky", "teal"]],
    ["debt", ["violet", "teal", "sky"]],
    ["mortgage", ["teal", "sky", "violet"]],
    ["home", ["sky", "violet", "teal"]],
    ["other", ["sky", "violet", "teal"]],
  ] as const)("%s draws W1's %j orbs in slots 1 to 3", async (area, tones) => {
    await draw(area);
    expect(sources()).toEqual(tones.map((tone) => `${tone}-light`));
    expect(screen.queryByTestId("o-4", HIDDEN)).toBeNull();
  });

  it("takes the dark files in Midnight", async () => {
    await draw("accounts", "dark");
    expect(sources()).toEqual(["teal-dark", "sky-dark", "violet-dark"]);
  });

  it("debt is never rose, in any slot", () => {
    expect(ORB_TONES_BY_AREA.debt).not.toContain("rose");
  });

  it("is decoration: no touches and hidden from screen readers", async () => {
    await draw("accounts");
    const group = screen.getByTestId("o", HIDDEN);
    expect(group.props.pointerEvents).toBe("none");
    expect(group.props.accessibilityElementsHidden).toBe(true);
    expect(group.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(screen.queryByTestId("o")).toBeNull();
  });

  it("sits in an 80 by 40 box, web's phone group at five sevenths, each orb round and drawn at 140%", async () => {
    await draw("accounts");
    expect(StyleSheet.flatten(screen.getByTestId("o", HIDDEN).props.style)).toMatchObject({
      position: "absolute",
      top: 0,
      right: 0,
      width: 80,
      height: 40,
    });
    const slot = (n: number) => viewStyle(screen.getByTestId(`o-${n}`, HIDDEN).props.style);
    expect(slot(1)).toMatchObject({ width: 34, height: 34, borderRadius: 17, right: 16, top: 0 });
    expect(slot(2)).toMatchObject({ width: 17, height: 17, right: 0, top: 21 });
    expect(slot(3)).toMatchObject({ width: 11, height: 11, right: 57, top: 24 });
    expect(slot(1).overflow).toBe("hidden");
    const image = asElement(screen.getByTestId("o-1", HIDDEN).children[0]);
    const picture = viewStyle(image?.props.style);
    expect(picture.width).toBeCloseTo(47.6, 6);
    expect(picture.left).toBeCloseTo(-6.8, 6);
  });

  it("draws nothing under Reduce transparency, as the grain", async () => {
    reduceTransparency = true;
    await draw("accounts");
    expect(screen.queryByTestId("o", HIDDEN)).toBeNull();
  });

  it("draws nothing under iOS Increase contrast, as the grain", async () => {
    darkerColours = true;
    await draw("accounts");
    expect(screen.queryByTestId("o", HIDDEN)).toBeNull();
  });

  it("draws nothing in Settings", async () => {
    await draw("settings");
    expect(screen.queryByTestId("o", HIDDEN)).toBeNull();
  });

  it.each(Object.entries(orbGroupStates))("%s renders", async (_name, props) => {
    await draw(props.area);
    expect(screen.toJSON() === null).toBe(props.area === "settings");
  });
});

async function drawWith(reduceChosen = false) {
  await render(
    <ThemeProvider scheme="light">
      <MotionProvider store={memoryMotionPreferenceStore(reduceChosen)}>
        <OrbGroup area="accounts" testID="o" />
      </MotionProvider>
    </ThemeProvider>,
  );
  await act(async () => {});
}

const transformOf = (slot: number) =>
  viewStyle(screen.getByTestId(`o-${slot}`, HIDDEN).props.style).transform;
const DRIFTING = [
  { translateX: expect.any(Number) },
  { translateY: expect.any(Number) },
  { scale: expect.any(Number) },
];
const linear = (t: number) => t;
/** What a finished or stopped animation tells its `start` callback. */
type EndCallback = (result: { finished: boolean }) => void;
const tellAppState = (state: AppStateStatus, listeners: Array<(s: AppStateStatus) => void>) => {
  for (const listener of listeners) {
    listener(state);
  }
};

describe("OrbGroup drift (A4, G6)", () => {
  type Timing = {
    start: jest.Mock<void, [EndCallback?]>;
    stop: jest.Mock;
    reset: jest.Mock;
  };
  let timings: Array<{ config: Animated.TimingAnimationConfig; animation: Timing }>;
  let systemReduced: boolean;
  let appStateListeners: Array<(state: AppStateStatus) => void>;
  let reduceMotionListeners: Array<(on: boolean) => void>;

  beforeEach(() => {
    timings = [];
    systemReduced = false;
    appStateListeners = [];
    reduceMotionListeners = [];
    jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation((event, handler) => {
      if (event === "reduceMotionChanged") {
        reduceMotionListeners.push(handler);
        return { remove: jest.fn() };
      }
      return { remove: jest.fn() };
    });
    jest.spyOn(Animated, "timing").mockImplementation((_value, config) => {
      const animation: Timing = {
        start: jest.fn((_done?: EndCallback) => {}),
        stop: jest.fn(),
        reset: jest.fn(),
      };
      timings.push({ config, animation });
      return animation;
    });
    jest
      .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
      .mockImplementation(() => Promise.resolve(systemReduced));
    jest.spyOn(AppState, "addEventListener").mockImplementation((_event, handler) => {
      appStateListeners.push(handler);
      return { remove: jest.fn() };
    });
    Object.defineProperty(AppState, "currentState", { value: "active", configurable: true });
  });

  it("runs one 16 second cycle from the drift token on the native driver, transform only", async () => {
    await drawWith();
    expect(timings).toHaveLength(1);
    expect(timings[0]?.config).toMatchObject({
      toValue: 1,
      duration: 16_000,
      useNativeDriver: true,
    });
    expect(timings[0]?.animation.start).toHaveBeenCalledTimes(1);
    for (const slot of [1, 2, 3]) {
      expect(transformOf(slot)).toEqual(DRIFTING);
    }
    // Slot 1's phase is 0, so at the clock's start it is at rest across and in size, and a quarter
    // cycle into its up-and-down move (half way, 1 of its 2 points); slot 2 is 0.075 further on.
    expect(transformOf(1)).toEqual([{ translateX: 0 }, { translateY: 1 }, { scale: 1 }]);
    expect(transformOf(2)).not.toEqual(transformOf(1));
  });

  it("starts the next cycle when one finishes", async () => {
    await drawWith();
    const finish = timings[0]?.animation.start.mock.calls[0]?.[0];
    await act(async () => finish?.({ finished: true }));
    expect(timings).toHaveLength(2);
    expect(timings[1]?.config.duration).toBe(16_000);
  });

  it("is still under the phone's Reduce Motion: nothing runs and every orb is at rest", async () => {
    systemReduced = true;
    await drawWith();
    expect(timings).toHaveLength(0);
    for (const slot of [1, 2, 3]) {
      expect(transformOf(slot)).toBeUndefined();
    }
  });

  it("is still under the app's Reduce motion choice", async () => {
    await drawWith(true);
    expect(timings).toHaveLength(0);
    expect(transformOf(1)).toBeUndefined();
  });

  it("stops while the app is in the background, holding its place, and runs again after", async () => {
    await drawWith();
    const first = timings[0]?.animation;
    await act(async () => tellAppState("background", appStateListeners));
    expect(first?.stop).toHaveBeenCalled();
    expect(timings).toHaveLength(1);
    // Paused, not still: the orbs keep their drift transform where they stopped.
    expect(transformOf(1)).toHaveLength(3);
    await act(async () => tellAppState("active", appStateListeners));
    expect(timings).toHaveLength(2);
  });

  it("goes back to rest when the phone's Reduce Motion turns on mid-drift", async () => {
    await drawWith();
    const first = timings[0]?.animation;
    await act(async () => {
      for (const listener of reduceMotionListeners) {
        listener(true);
      }
    });
    expect(first?.stop).toHaveBeenCalled();
    expect(timings).toHaveLength(1);
    for (const slot of [1, 2, 3]) {
      expect(transformOf(slot)).toBeUndefined();
    }
  });

  it("stops its cycle when it leaves the screen", async () => {
    await drawWith();
    const first = timings[0]?.animation;
    await screen.unmount();
    expect(first?.stop).toHaveBeenCalled();
  });
});

describe("driftFrames", () => {
  it("moves out over the first half of the cycle and back over the second", () => {
    const { inputRange, outputRange } = driftFrames(0, linear, 4);
    // Clock 0, 0.25, 0.5, 0.75, 1: rest, half way out, fully out, half way back, rest.
    expect(inputRange).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(outputRange).toEqual([0, 0.5, 1, 0.5, 0]);
  });

  it("starts an orb its phase into its own cycle", () => {
    // Phase 0.25: at clock 0 the orb is a quarter in, half way out; at clock 0.25 fully out.
    expect(driftFrames(0.25, linear, 4).outputRange).toEqual([0.5, 1, 0.5, 0, 0.5]);
  });

  it("eases each half with the drift token's sine ease", () => {
    const { outputRange } = driftFrames(0, Easing.bezier(...DRIFT_EASING), 8);
    // The ease is symmetric (0.37, 0, 0.63, 1), so half way through a half it is half way out;
    // it starts slower than linear, so a quarter of the way through a half it is under 0.25.
    expect(outputRange[2]).toBeCloseTo(0.5, 3);
    expect(outputRange[1]).toBeLessThan(0.25);
    expect(outputRange[4]).toBeCloseTo(1, 6);
  });

  it("runs the up-and-down move a quarter cycle apart from the across move, so an orb never stops", () => {
    const ease = Easing.bezier(...DRIFT_EASING);
    const across = driftFrames(0, ease).outputRange;
    const upDown = driftFrames(CROSS_OFFSET, ease).outputRange;
    expect(CROSS_OFFSET).toBe(0.25);
    // On one timing both axes turned at once and the orb stood still; a quarter apart, one axis
    // is always moving well (each step is at least a fifth of the fastest step).
    const steps = across.slice(1).map((value, i) => {
      const dAcross = Math.abs(value - (across[i] ?? 0));
      const dUpDown = Math.abs((upDown[i + 1] ?? 0) - (upDown[i] ?? 0));
      return Math.max(dAcross, dUpDown);
    });
    expect(Math.min(...steps)).toBeGreaterThan(Math.max(...steps) / 5);
  });

  it("keeps every orb's size change between 2.5 and 5%, and the phases apart", () => {
    expect(ORB_DRIFT.map((d) => d.scale)).toEqual([1.025, 1.04, 1.05]);
    expect(new Set(ORB_DRIFT.map((d) => d.phase)).size).toBe(3);
    expect(DRIFT_DURATION).toBe(16_000);
  });
});
