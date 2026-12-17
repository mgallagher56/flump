import { SECTION_SWITCH_KEYS, TOUR_AREA_KEYS } from "@flump/api-contract";
import type { IntroTourProps } from "./IntroTour";

const noop = () => {};
const base = { areas: TOUR_AREA_KEYS, switches: SECTION_SWITCH_KEYS, onSkip: noop, onStart: noop };

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const introTourStates = {
  welcome: base,
  /** The Pay screen: an arrow and its note. */
  pay: { ...base, initialScreen: 1 },
  /** The Debt screen: a toast. */
  debt: { ...base, initialScreen: 3 },
  switches: { ...base, initialScreen: 6 },
  saving: { ...base, initialScreen: 6, saving: true },
  failed: {
    ...base,
    initialScreen: 6,
    error: "We could not save that change. Nothing has changed. Try again.",
  },
  /** Budget and Debt closed, and Self-employed work: three area screens, three switches. */
  someClosed: {
    ...base,
    areas: ["pay", "savings", "accounts"],
    switches: ["tax", "mortgage", "landlord"],
  },
  /** Every switch area closed: no switches screen, Start on the last area. */
  noSwitches: { ...base, areas: ["pay", "budget"], switches: [], initialScreen: 2 },
} satisfies Record<string, IntroTourProps>;
