import { durations, easings } from "@flump/tokens/native";
import { StyleSheet } from "react-native";
import type { ImageSourcePropType } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The four orb images (`apps/marketing/scripts/generate-app-orbs.ts`): sky and teal, violet and rose. */
export type OrbTone = "teal" | "sky" | "violet" | "rose";

/** The app's areas, as web's `OrbArea` (packages/ui OrbGroup) names them. */
export type OrbArea =
  | "home"
  | "accounts"
  | "budget"
  | "pay"
  | "debt"
  | "mortgage"
  | "savings"
  | "pension"
  | "settings"
  | "onboarding"
  | "other";

type ThreeTones = readonly [OrbTone, OrbTone, OrbTone];

const DEFAULT_TONES: ThreeTones = ["sky", "violet", "teal"];

/**
 * The image in each phone slot, by area: web's `ORB_TONES_BY_AREA` (packages/ui OrbGroup, spec 4)
 * without its fourth slot, which web hides under 48rem. Debt is violet, teal and sky, never rose.
 */
export const ORB_TONES_BY_AREA: Readonly<Record<OrbArea, ThreeTones>> = {
  home: DEFAULT_TONES,
  settings: DEFAULT_TONES,
  onboarding: DEFAULT_TONES,
  other: DEFAULT_TONES,
  accounts: ["teal", "sky", "violet"],
  budget: ["rose", "sky", "teal"],
  pay: ["rose", "sky", "teal"],
  debt: ["violet", "teal", "sky"],
  mortgage: ["teal", "sky", "violet"],
  savings: ["teal", "sky", "violet"],
  pension: ["sky", "violet", "teal"],
};

/** Web's page header shows no orbs in Settings (spec 4) or onboarding. */
export const showsOrbs = (area: OrbArea): boolean => area !== "settings" && area !== "onboarding";

/**
 * W1's orb images, read where W1 keeps them (no copy in the app). Metro bundles each `require` as
 * an image asset; Expo's Metro watches the whole workspace, as it does for
 * `@repo/ui/illustration-data`. One file per tone and theme serves every density: the largest
 * phone title orb from these files is 60 points drawn at 140%, 252 pixels at 3x, inside the 256 pixel file. `OrbBand` draws
 * them larger than the file; soft glass with a clipped edge stands that.
 */
export const ORB_IMAGES: Record<OrbTone, Record<Theme["scheme"], ImageSourcePropType>> = {
  teal: {
    light: require("../../../../../packages/ui/src/assets/orbs/teal-light.webp"),
    dark: require("../../../../../packages/ui/src/assets/orbs/teal-dark.webp"),
  },
  sky: {
    light: require("../../../../../packages/ui/src/assets/orbs/sky-light.webp"),
    dark: require("../../../../../packages/ui/src/assets/orbs/sky-dark.webp"),
  },
  violet: {
    light: require("../../../../../packages/ui/src/assets/orbs/violet-light.webp"),
    dark: require("../../../../../packages/ui/src/assets/orbs/violet-dark.webp"),
  },
  rose: {
    light: require("../../../../../packages/ui/src/assets/orbs/rose-light.webp"),
    dark: require("../../../../../packages/ui/src/assets/orbs/rose-dark.webp"),
  },
};

/** An orb's size and place, in points from its group's top right corner. */
export interface OrbSlot {
  readonly size: number;
  readonly right: number;
  readonly top: number;
}

/**
 * The phone geometry: web's phone group (`orbGroup` and `orbSlots` `base` in packages/ui
 * OrbGroup.styles.ts, 112 by 56) at five sevenths of its size, so the band is only as tall as the
 * title's one line and the page's figures start higher (owner, 22 December 2026).
 */
export const ORB_GROUP_BOX = { width: 80, height: 40 } as const;
export const ORB_SLOTS = [
  { size: 34, right: 16, top: 0 },
  { size: 17, right: 0, top: 21 },
  { size: 11, right: 57, top: 24 },
] as const;

/**
 * Each phone slot's drift (spec 5.2), W1's `orbSlots` (`base`) at the same five sevenths: the move at the middle
 * of the cycle towards the group's middle (`dx`, `dy`, points), the size there (`scale`, 2.5 to 5%
 * larger) and the phase, as a share of the cycle (web's negative `animationDelay`: 0, -0.075 and
 * -0.13125 of `durations.drift`), so each orb is on its own phase.
 */
export const ORB_DRIFT = [
  { dx: -4, dy: 2, scale: 1.025, phase: 0 },
  { dx: -4, dy: -4, scale: 1.04, phase: 0.075 },
  { dx: 5, dy: -3, scale: 1.05, phase: 0.13125 },
] as const;

/**
 * How far apart the up-and-down move runs from the across move, as a share of the cycle (web's
 * `driftCross`, a quarter cycle). One axis is then at full speed whenever the other turns, so
 * an orb circles a small ellipse and never stops; on one shared timing it moved out and back on a
 * line and stopped at each end, which read as stop-start rather than a float.
 */
export const CROSS_OFFSET = 0.25;

/** One drift cycle, from the native tokens (16 s). */
export const DRIFT_DURATION = durations.drift;
/** The drift's sine ease from the native tokens, for `Easing.bezier`. */
export const DRIFT_EASING = easings.drift;

/** How many straight pieces one drift cycle is drawn with: 0.25 s each over 16 s, too small to see. */
const DRIFT_SAMPLES = 64;

/**
 * How far along its move an orb is (0 at rest, 1 at the middle of the cycle) at each sample of the
 * cycle clock, for an `Animated` interpolation on the native driver. Web's `drift` keyframes run 0%
 * rest, 50% moved, 100% rest, with `easings.drift` on each half; an orb with phase p is p of the
 * way through its own cycle when the clock reads 0.
 */
export function driftFrames(phase: number, ease: (t: number) => number, samples = DRIFT_SAMPLES) {
  const inputRange: Array<number> = [];
  const outputRange: Array<number> = [];
  for (let i = 0; i <= samples; i++) {
    const clock = i / samples;
    const own = (clock + phase) % 1;
    const half = own < 0.5 ? own * 2 : (1 - own) * 2;
    inputRange.push(clock);
    outputRange.push(ease(half));
  }
  return { inputRange, outputRange };
}
/** The picture is drawn at 140% of its slot, centred (OrbImage.styles.ts `backgroundSize`). */
const ORB_IMAGE_SCALE = 1.4;

/**
 * Web hides the orbs when the header is under 16rem wide (`LARGE_TEXT_PHONE` in PageHeader.styles),
 * so the title takes the room at large text. A rem is the body size times the text scale here.
 */
const LARGE_TEXT_REMS = 16;

/** Whether the orbs show beside a title this many points wide at this text scale. */
export function orbsFit(theme: Theme, titleWidth: number, textScale: number): boolean {
  return titleWidth >= LARGE_TEXT_REMS * theme.fontSizes.md * textScale;
}

export const createStyles = (_theme: Theme) =>
  StyleSheet.create({
    group: {
      position: "absolute",
      top: 0,
      right: 0,
      width: ORB_GROUP_BOX.width,
      height: ORB_GROUP_BOX.height,
    },
    // Round and clipped: the image is transparent past the glass, so the round clip draws the edge.
    orb: { position: "absolute", overflow: "hidden" },
    image: { position: "absolute" },
  });

/** One slot's box and its picture's, the picture centred at 140% of the slot. */
export function slotLayout(slot: OrbSlot) {
  const picture = slot.size * ORB_IMAGE_SCALE;
  const offset = (slot.size - picture) / 2;
  return {
    box: {
      width: slot.size,
      height: slot.size,
      borderRadius: slot.size / 2,
      right: slot.right,
      top: slot.top,
    },
    picture: { width: picture, height: picture, left: offset, top: offset },
  };
}
