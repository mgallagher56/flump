/**
 * The header's orb group (A4, G6; spec 4): top right of the page header, beside the title only.
 * Under 48rem a 112 by 56 box at the header's top; from 48rem 220 by 128, centred on the header.
 * Never takes a pointer, so it can never cover a control.
 *
 * Global CSS keyed on the group's data attributes (`data-orb-group`, each orb's `data-orb`), added
 * by the web app's Panda config, so no style object ships in any page's script (app redesign
 * G11). A caller's class still outranks it.
 */
const orbGroup = {
  position: "absolute",
  top: "0",
  right: "0",
  width: "112px",
  height: "56px",
  pointerEvents: "none",
  md: { width: "220px", height: "128px", top: "50%", translate: "0 -50%" },
  _highContrast: { display: "none" },
  _print: { display: "none" },
};

/** The drift's state, set on the group from `useAmbientMotion` and the reduced-motion state. */
const RUNNING = "[data-motion-state=running] > &";
const PAUSED = "[data-motion-state=paused] > &";
/** The Pause motion choice, from the pre-paint script: wins before React has run. */
const NOT_CHOSEN_STILL = "html:not([data-motion=reduce])";

/**
 * The drift (spec 5.2): `drift` keyframes over `durations.drift` with `easings.drift`, transform
 * only. It runs while the group is `running`, holds its phase while `paused` (off screen, hidden
 * tab, or before hydration), and is absent while `still` (reduced motion or the Pause motion
 * choice), so the orbs snap to rest. The media query and the `<html>` attribute give the same
 * stillness before script runs. `will-change` only while running.
 */
const drift = {
  _motionSafe: {
    [`${NOT_CHOSEN_STILL} ${RUNNING}, ${NOT_CHOSEN_STILL} ${PAUSED}`]: {
      animationName: "drift",
      animationDuration: "drift",
      animationTimingFunction: "drift",
      animationIterationCount: "infinite",
      animationFillMode: "both",
    },
    [`${NOT_CHOSEN_STILL} ${RUNNING}`]: { willChange: "transform" },
    [`${NOT_CHOSEN_STILL} ${PAUSED}`]: { animationPlayState: "paused" },
  },
} as const;

/**
 * Each orb's slot: size, place, drift vector (`--orb-dx`, `--orb-dy`, towards the group's middle)
 * and size change (`--orb-ds`), per spec 4 and 5.2. Phases are shares of the drift token
 * (-1.2s, -2.1s and -0.6s of 16s), so each orb is on its own phase.
 */
const orbSlots = {
  1: {
    "--orb-size": { base: "48px", md: "92px" },
    right: { base: "22px", md: "44px" },
    top: { base: "0", md: "8px" },
    "--orb-dx": { base: "-5px", md: "-10px" },
    "--orb-dy": { base: "3px", md: "6px" },
    "--orb-ds": "1.025",
  },
  2: {
    "--orb-size": { base: "24px", md: "40px" },
    right: "0",
    top: { base: "30px", md: "78px" },
    "--orb-dx": { base: "-6px", md: "-14px" },
    "--orb-dy": { base: "-5px", md: "-10px" },
    "--orb-ds": "1.04",
    animationDelay: "calc(token(durations.drift) * -0.075)",
  },
  3: {
    "--orb-size": { base: "16px", md: "26px" },
    right: { base: "80px", md: "160px" },
    top: { base: "34px", md: "74px" },
    "--orb-dx": { base: "7px", md: "16px" },
    "--orb-dy": { base: "-4px", md: "-9px" },
    "--orb-ds": "1.05",
    animationDelay: "calc(token(durations.drift) * -0.13125)",
  },
  // Hidden on a phone: three orbs fit beside a phone title, so three move there at most.
  4: {
    display: { base: "none", md: "block" },
    "--orb-size": "16px",
    right: "150px",
    top: "14px",
    "--orb-dx": { base: "6px", md: "12px" },
    "--orb-dy": { base: "5px", md: "11px" },
    "--orb-ds": "1.04",
    animationDelay: "calc(token(durations.drift) * -0.0375)",
  },
};

/** The group, its orbs' slots and their drift, for the web app's Panda `globalCss`. */
export const orbGroupGlobalCss = {
  "[data-orb-group]": orbGroup,
  // Gone in forced colours and print as heavily as a slot is placed, so the fourth slot's display
  // never outranks it.
  "[data-orb-group] > [data-orb]": {
    position: "absolute",
    _highContrast: { display: "none" },
    _print: { display: "none" },
  },
  // The drift's selectors name the group's state as the orb's parent.
  "[data-orb]": drift,
  ...Object.fromEntries(
    Object.entries(orbSlots).map(([slot, style]) => [
      `[data-orb-group] > [data-orb="${slot}"]`,
      style,
    ]),
  ),
};
