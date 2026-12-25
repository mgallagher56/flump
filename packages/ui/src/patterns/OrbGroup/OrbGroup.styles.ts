/**
 * The header's orb group (A4, G6; spec 4): top right of the page header, beside the title only.
 * A 112 by 56 box at the header's top at every width, so a header made taller by actions keeps them
 * where every other page has them.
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
};

/**
 * The drift's state, set on the group from `useAmbientMotion` and the reduced-motion state. The
 * Pause motion choice on `<html>`, from the pre-paint script, wins before React has run.
 */
const MOVING = "html:not([data-motion=reduce]) :not([data-motion-state=still]) > &";
const PAUSED = "html:not([data-motion=reduce]) [data-motion-state=paused] > &";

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
 * runs. Transform and translate only, both on the compositor. No `will-change`: a browser gives a
 * running transform animation its own layer without it.
 */
const drift = {
  _motionSafe: {
    [MOVING]: {
      animation: `drift ${CYCLE} token(easings.drift) infinite both, driftCross ${CYCLE} token(easings.drift) infinite both`,
      animationDelay: `calc(${CYCLE} * var(--orb-phase, 0)), calc(${CYCLE} * (var(--orb-phase, 0) - 0.25))`,
    },
    [PAUSED]: { animationPlayState: "paused" },
  },
} as const;

/**
 * Each orb's slot: size, place, drift reach (`--orb-dx`, `--orb-dy`, towards the group's middle),
 * and phase (`--orb-phase`, a share of the cycle), per spec 4 and 5.2.
 * Negative, as a delay that has already passed: 0, 0.075 and 0.13125 (0, 1.2s and 2.1s of 16s), so each orb is on its own.
 */
const orbSlots = {
  1: {
    "--orb-size": "48px",
    right: "22px",
    top: "0",
    "--orb-dx": "-5px",
    "--orb-dy": "3px",
  },
  2: {
    "--orb-size": "24px",
    right: "0",
    top: "30px",
    "--orb-dx": "-6px",
    "--orb-dy": "-5px",
    "--orb-phase": "-0.075",
  },
  3: {
    "--orb-size": "16px",
    right: "80px",
    top: "34px",
    "--orb-dx": "7px",
    "--orb-dy": "-4px",
    "--orb-phase": "-0.13125",
  },
};

/**
 * From md, over a page whose first block is a card, two of the header's orbs rest partly behind that
 * card's top edge instead of beside the title (owner, 25 Dec 2026). The card is `position: relative`
 * and later in the page, so it covers them; they are larger, and still, like every bubble in the
 * background. The group's box ends at the card's top edge, the section gap below the header.
 */
const FIRST_CARD = [
  "+ [data-card]",
  "+ [data-hero-figure]",
  "+ * [data-hero-figure]",
  "+ :empty + * [data-hero-figure]",
];
const OVER_A_CARD = `[data-page-header]:has(${FIRST_CARD.join(", ")})`;
/** The page itself when its header's orbs are behind a card, so from md nothing on it drifts. */
export const PAGE_WITH_STILL_ORBS = `html:has(${FIRST_CARD.map((card) => `[data-page-header] ${card}`).join(", ")})`;
const tuckedOrbs = {
  [`${OVER_A_CARD} > [data-orb-group]`]: {
    md: { top: "calc(100% + token(spacing.page.section) - 56px)" },
  },
  [`${OVER_A_CARD} > [data-orb-group] > [data-orb]`]: {
    md: { animation: "none" },
    '&[data-orb="1"]': { md: { "--orb-size": "118px", right: "12px", top: "-31px" } },
    '&[data-orb="2"]': { md: { "--orb-size": "42px", right: "130px", top: "26px" } },
    '&[data-orb="3"]': { md: { display: "none" } },
  },
  "[data-page-header] ~ :where(*)": { position: "relative" },
};

/** An orb's picture is 1.4 times as wide as its disc. */
const disc = (px: number) => `${Math.round(px * 1.4)}px`;
const picture = (tone: string, place: string, px: number) =>
  `var(--orb-${tone}) ${place} / ${disc(px)} no-repeat`;

/** Not in print and not in forced colours, where a picture would draw over system colours. */
const ON_SCREEN = "@media screen and (forced-colors: none)";
/** One layer behind an element's own content that holds all of its bubbles. */
const behind = {
  content: '""',
  position: "absolute",
  zIndex: "-1",
  pointerEvents: "none",
} as const;

/**
 * Bubbles partly behind the outer edges of the cards under a page's main figure (owner, 25 Dec 2026):
 * a KPI strip, or Home's section cards (`data-card-row="tall"`), which have a third low on the
 * right. Backgrounds of one pseudo-element, so they add nothing to a page's script and are never in
 * the reading order. Only from 80rem, where the page has a margin to show them in; the layer reaches
 * no further right than the 48px a 1280px window leaves, so the page never scrolls sideways. The
 * third stays below the second when Home has a single short row.
 */
const cardRow = (after = "") =>
  `[data-hero-figure] ~ [data-card-row]${after}, [data-hero-figure] ~ div > [data-card-row]${after}`;
const WIDE_SCREEN = `${ON_SCREEN} and (min-width: 80rem)`;
const TEAL_AT_THE_RIGHT = picture("teal", "right -17px top 29px", 84);
const cardRowOrbs = {
  [cardRow()]: { position: "relative", isolation: "isolate" },
  [cardRow("::before")]: {
    [WIDE_SCREEN]: {
      ...behind,
      inset: "-30px -48px -30px -102px",
      background: `${picture("violet", "left bottom", 132)}, ${TEAL_AT_THE_RIGHT}`,
    },
  },
  '[data-hero-figure] ~ div[data-card-row="tall"]::before': {
    [WIDE_SCREEN]: {
      background: `${picture("violet", "left top 123px", 132)}, ${TEAL_AT_THE_RIGHT}, ${picture("sky", "right -24px top max(100% - 90px, 126px)", 120)}`,
    },
  },
};

/**
 * A Home card with nothing set yet: two bubbles in its lower right corner, cut by the card's edge
 * (owner, 25 Dec 2026). Not in a narrow card, where they would be behind its words. The debt card's
 * is violet, because debt is never rose.
 */
const unsetCardOrbs = {
  "[data-section-card]:has([data-unknown])::after": {
    [ON_SCREEN]: {
      "@container sections (min-width: 46rem)": {
        ...behind,
        inset: "0",
        borderRadius: "inherit",
        opacity: "0.7",
        background: `${picture("rose", "right -40px bottom -44px", 92)}, ${picture("sky", "right 76px bottom 8px", 30)}`,
      },
    },
  },
  "[data-section-card=debt]": { "--orb-rose": "var(--orb-violet)" },
};

/**
 * Settings (owner, 25 Dec 2026): from lg, on a tab that opens with a card beside its name, two still
 * bubbles rest behind that card's top edge in place of the header's, and from 80rem one more behind
 * the outer edge of the second section's card and every third after it. A plain section has none.
 */
const FIRST_BESIDE = "section:first-child > [data-beside=tinted]";
const settingsOrbs = {
  [`#settings-page:has(${FIRST_BESIDE}) [data-orb-group], html:has(#settings-page ${FIRST_BESIDE}) [data-pause-motion]`]:
    { lg: { display: "none" } },
  [`#settings-page ${FIRST_BESIDE}::before`]: {
    [`${ON_SCREEN} and (min-width: 64rem)`]: {
      ...behind,
      inset: "-64px 0 0",
      background: `${picture("teal", "right -11px top 0", 118)}, ${picture("violet", "right 122px top 32px", 42)}`,
    },
  },
  "#settings-page section:nth-child(3n + 2) > [data-beside=tinted]::before": {
    [WIDE_SCREEN]: {
      ...behind,
      inset: "24px -44px auto auto",
      width: disc(84),
      height: disc(84),
      background: picture("sky", "0 0", 84),
    },
  },
};

/** The group, its orbs' slots and their drift, for the web app's Panda `globalCss`. */
export const orbGroupGlobalCss = {
  "[data-orb-group]": orbGroup,
  // The drift's selectors name the group's state as the orb's parent.
  "[data-orb]": { position: "absolute", ...drift },
  ...Object.fromEntries(
    Object.entries(orbSlots).map(([slot, style]) => [`[data-orb="${slot}"]`, style]),
  ),
  ...tuckedOrbs,
  ...cardRowOrbs,
  ...unsetCardOrbs,
  ...settingsOrbs,
};
