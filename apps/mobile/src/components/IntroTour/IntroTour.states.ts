import { FEATURE_KEYS, SETUP_PICK_KEYS } from "@flump/api-contract";
import type { IntroTourProps } from "./IntroTour";

const noop = () => {};
const base = {
  features: FEATURE_KEYS,
  offered: SETUP_PICK_KEYS,
  onFinish: noop,
  onGoStraightTo: noop,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const introTourStates = {
  welcome: base,
  question: { ...base, initialScreen: 1 },
  picked: { ...base, initialScreen: 1, initialPicks: ["debt", "pension"] },
  /** Only an area that needs no figures: the way straight in. */
  straightIn: { ...base, initialScreen: 1, initialPicks: ["splitCosts"] },
  /** The Budget screen: an arrow and its note. */
  budget: { ...base, initialScreen: 2, initialPicks: ["debt", "pension"] },
  /** The Debt screen: a toast. */
  debt: { ...base, initialScreen: 3, initialPicks: ["debt", "pension"] },
  saving: { ...base, initialScreen: 4, initialPicks: ["debt", "pension"], saving: true },
  failed: {
    ...base,
    initialScreen: 1,
    initialPicks: ["splitCosts"],
    error: "We could not save that change. Nothing has changed. Try again.",
  },
  /** No area to pick is open yet: no question. */
  noQuestion: { ...base, features: ["pay", "budget"], offered: [], initialScreen: 1 },
} satisfies Record<string, IntroTourProps>;
