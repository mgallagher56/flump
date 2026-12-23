/**
 * The header's orb group (A4, G6; spec 4): top right of the page header, beside the title only.
 * Under 48rem a 112 by 56 box at the header's top; from 48rem 220 by 128, at its top too, so a
 * header made taller by actions keeps them where every other page has them.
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
  md: { width: "220px", height: "128px" },
  // Beside a tablet's open side menu the page has 480px: half size, as on a phone.
  _besideMenu: { transform: "scale(0.5)", transformOrigin: "top right" },
  _highContrast: { display: "none" },
  _print: { display: "none" },
};

/** The drift's state, set on the group from `useAmbientMotion` and the reduced-motion state. */
const RUNNING = "[data-motion-state=running] > &";
const PAUSED = "[data-motion-state=paused] > &";
/** The Pause motion choice, from the pre-paint script: wins before React has run. */
const NOT_CHOSEN_STILL = "html:not([data-motion=reduce])";

/** One drift cycle. The up-and-down move runs a quarter of it apart from the across move. */
const CYCLE = "token(durations.drift)";

/**
 * The drift (spec 5.2): two animations over `durations.drift` with `easings.drift` on each half.
 * `drift` moves the orb across and changes its size; `driftCross` moves it up or down a quarter
 * cycle apart, so the orb circles a small ellipse and never comes to a stop (one axis is at full
 * speed while the other turns). Each orb starts `--orb-phase` of the way into its cycle. They run
 * while the group is `running`, hold their phase while `paused` (off screen, hidden tab, or before
 * hydration), and are absent while `still` (reduced motion or the Pause motion choice), so the orbs
 * snap to rest. The media query and the `<html>` attribute give the same stillness before script
 * runs. Transform and translate only, both on the compositor; `will-change` only while running.
 */
const drift = {
  _motionSafe: {
    [`${NOT_CHOSEN_STILL} ${RUNNING}, ${NOT_CHOSEN_STILL} ${PAUSED}`]: {
      animationName: "drift, driftCross",
      animationDuration: `${CYCLE}, ${CYCLE}`,
      animationTimingFunction: "token(easings.drift)",
      animationIterationCount: "infinite",
      animationFillMode: "both",
      animationDelay: `calc(${CYCLE} * var(--orb-phase, 0) * -1), calc(${CYCLE} * (var(--orb-phase, 0) + 0.25) * -1)`,
    },
    [`${NOT_CHOSEN_STILL} ${RUNNING}`]: { willChange: "transform, translate" },
    [`${NOT_CHOSEN_STILL} ${PAUSED}`]: { animationPlayState: "paused" },
  },
} as const;

/**
 * Each orb's slot: size, place, drift reach (`--orb-dx`, `--orb-dy`, towards the group's middle),
 * size change (`--orb-ds`) and phase (`--orb-phase`, a share of the cycle), per spec 4 and 5.2.
 * Phases 0, 0.075, 0.13125 and 0.0375 (0, 1.2s, 2.1s and 0.6s of 16s), so each orb is on its own.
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
    "--orb-phase": "0.075",
  },
  3: {
    "--orb-size": { base: "16px", md: "26px" },
    right: { base: "80px", md: "160px" },
    top: { base: "34px", md: "74px" },
    "--orb-dx": { base: "7px", md: "16px" },
    "--orb-dy": { base: "-4px", md: "-9px" },
    "--orb-ds": "1.05",
    "--orb-phase": "0.13125",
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
    "--orb-phase": "0.0375",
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
