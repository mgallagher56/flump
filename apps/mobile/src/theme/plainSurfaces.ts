import { useSyncExternalStore } from "react";
import { AccessibilityInfo } from "react-native";

/**
 * Whether the phone asks for plainer surfaces: Reduce transparency or Increase contrast on iOS,
 * High contrast text on Android (the native match for web's forced colours and `prefers-contrast`,
 * G1). The grain (`GrainLayer`) and the header orbs (`OrbGroup`) go under it.
 *
 * Read once for the whole app, not once per grained card: the first surface to ask reads the three
 * settings and adds one listener for each; the last to go removes them, and the next to ask reads
 * again. Unknown counts as plain, so a person with a setting on never sees the grain flash before
 * the answer arrives; a failed read keeps the grain off.
 */
type Setting = "reduceTransparency" | "highContrast" | "darkerColours";
type Settings = Readonly<Record<Setting, boolean | null>>;

const UNKNOWN: Settings = { reduceTransparency: null, highContrast: null, darkerColours: null };

let settings: Settings = UNKNOWN;
let plain = true;
const subscribers = new Set<() => void>();
let stopListening: (() => void) | null = null;

const isPlain = (s: Settings) =>
  s.reduceTransparency !== false || s.highContrast !== false || s.darkerColours !== false;

function update(setting: Setting, on: boolean) {
  settings = { ...settings, [setting]: on };
  plain = isPlain(settings);
  for (const subscriber of subscribers) {
    subscriber();
  }
}

function listen(): () => void {
  let live = true;
  const settle = (setting: Setting) => (on: boolean) => {
    if (live) {
      update(setting, on);
    }
  };
  const failed = (setting: Setting) => () => {
    if (live) {
      update(setting, true);
    }
  };
  // A platform without the setting answers false.
  AccessibilityInfo.isReduceTransparencyEnabled().then(
    settle("reduceTransparency"),
    failed("reduceTransparency"),
  );
  AccessibilityInfo.isHighTextContrastEnabled().then(
    settle("highContrast"),
    failed("highContrast"),
  );
  AccessibilityInfo.isDarkerSystemColorsEnabled().then(
    settle("darkerColours"),
    failed("darkerColours"),
  );
  const subscriptions = [
    AccessibilityInfo.addEventListener("reduceTransparencyChanged", settle("reduceTransparency")),
    AccessibilityInfo.addEventListener("highTextContrastChanged", settle("highContrast")),
    AccessibilityInfo.addEventListener("darkerSystemColorsChanged", settle("darkerColours")),
  ];
  return () => {
    live = false;
    for (const subscription of subscriptions) {
      subscription.remove();
    }
    settings = UNKNOWN;
    plain = true;
  };
}

function subscribe(subscriber: () => void): () => void {
  subscribers.add(subscriber);
  if (stopListening === null) {
    stopListening = listen();
  }
  return () => {
    subscribers.delete(subscriber);
    if (subscribers.size === 0 && stopListening !== null) {
      stopListening();
      stopListening = null;
    }
  };
}

const read = () => plain;
/** One setting on already decides it; otherwise every answer is needed. */
const readUnanswered = () => {
  const answers = Object.values(settings);
  return answers.includes(null) && !answers.includes(true);
};

/** True while the grain and orbs should not draw (see above). */
export function usePlainSurfaces(): boolean {
  return useSyncExternalStore(subscribe, read);
}

/**
 * True until the phone has answered. A surface that takes room in the page (`OrbBand`) keeps that
 * room while this is true, or the page would move down when the answer comes.
 */
export function usePlainSurfacesUnanswered(): boolean {
  return useSyncExternalStore(subscribe, readUnanswered);
}
