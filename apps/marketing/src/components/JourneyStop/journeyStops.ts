import { GROUP_TONES } from "../../utils/areaOrbTones";
import { MONEY_AREAS } from "../../utils/featureAreas";
import type { MoneyAreaKey } from "../../utils/featureAreas";
import type { OrbTone } from "../GlassOrb/GlassOrb";

/** A stop on the journey: one of the five areas, then the picture they make. */
export type JourneyStopKey = MoneyAreaKey | "picture";

export interface JourneyStopCopy {
  readonly key: JourneyStopKey;
  /** The short name the page's stop control shows (`data-home-section-name`). */
  readonly short: string;
  readonly title: string;
  readonly lead: string;
  /** One short fact under the lead. The last stop has none: its tiles carry their own info tips. */
  readonly fact?: string;
  /** The area page; the last stop has the page's call to action (Get started) instead. */
  readonly link?: { readonly to: string; readonly label: string };
  /**
   * The orb's two colours at this stop (prototype 11's `STOP_ORB_TONES`): the area's own on
   * arrival, and the next stop's, which it turns to during the rest (pay and the last stop keep one
   * colour). Orb only: never a card.
   */
  readonly orbTones: readonly [OrbTone, OrbTone];
  /** The small dot beside "N of 6" (orb-like), in the area's colour. */
  readonly dot: OrbTone;
}

/** One short fact per area, from the feature pages' own facts (prototype 11's picks). */
const FACT_INDEX: Record<MoneyAreaKey, 0 | 1 | 2> = {
  accounts: 1,
  budget: 2,
  pay: 1,
  "savings-and-pension": 2,
  "debt-and-borrowing": 1,
};

const SHORT: Record<JourneyStopKey, string> = {
  accounts: "Accounts",
  budget: "Budget",
  pay: "Income",
  "savings-and-pension": "Savings",
  "debt-and-borrowing": "Debt",
  picture: "The picture",
};

/**
 * The order the journey takes (feature review, 9 Dec 2026): it follows a pound from the payslip,
 * through the month's budget, to what you owe and what you put by, then every account and the
 * net worth they add up to, then the picture. The Features menu keeps the app's own order.
 */
const JOURNEY_ORDER: ReadonlyArray<MoneyAreaKey> = [
  "pay",
  "budget",
  "debt-and-borrowing",
  "savings-and-pension",
  "accounts",
];

/**
 * Each stop's orb colours, a chain where each stop arrives in the colour the one before turned to.
 * A stop's first colour is its area's own (`GROUP_TONES`), as in the app, so the travelling orb and
 * the kicker dot both name the area. Debt is apricot, never rose (STYLE-GUIDE MC2; MK6). The last
 * stop is the whole picture, in net worth's teal.
 */
const ORB_TONES: Record<JourneyStopKey, readonly [OrbTone, OrbTone]> = {
  pay: [GROUP_TONES.pay, GROUP_TONES.budget],
  budget: [GROUP_TONES.budget, GROUP_TONES["debt-and-borrowing"]],
  "debt-and-borrowing": [GROUP_TONES["debt-and-borrowing"], GROUP_TONES["savings-and-pension"]],
  "savings-and-pension": [GROUP_TONES["savings-and-pension"], GROUP_TONES.accounts],
  accounts: [GROUP_TONES.accounts, GROUP_TONES.home],
  picture: [GROUP_TONES.home, GROUP_TONES.home],
};

const areaFor = (key: MoneyAreaKey) => {
  const area = MONEY_AREAS.find((candidate) => candidate.key === key);
  if (!area) {
    throw new Error(`No money area ${key}`);
  }
  return area;
};

/**
 * The six stops in reading order, their copy from `featureAreas.ts` so the journey and the feature
 * pages cannot drift apart. The last stop ends on the page's call to action, Get started.
 */
export const JOURNEY_STOPS: ReadonlyArray<JourneyStopCopy> = [
  ...JOURNEY_ORDER.map(areaFor).map((area) => ({
    key: area.key,
    short: SHORT[area.key],
    title: area.h1,
    lead: area.lead,
    fact: area.facts[FACT_INDEX[area.key]].text,
    link: { to: area.path, label: `About ${area.name.toLowerCase()} in Flump` },
    orbTones: ORB_TONES[area.key],
    dot: ORB_TONES[area.key][0],
  })),
  {
    key: "picture",
    short: SHORT.picture,
    title: "Where you stand, in one picture",
    // The app shows left over each month on Budget, not Home, so this never says "your Home page".
    // Breathing room is explained by its tile's info tip, not a line here (owner feedback, 16 Dec
    // 2026).
    lead: "Flump brings it all together: net worth, left over each month, breathing room and what you owe.",
    orbTones: ORB_TONES.picture,
    dot: ORB_TONES.picture[0],
  },
];

/** The id of a stop's section, for a link into the journey. */
export const journeyStopId = (key: JourneyStopKey) => `journey-stop-${key}`;

/**
 * How the stops play once the journey is live: `pinned` (the default) changes the pairs over in
 * place under the header; `scroll` (`?stops=scroll`, owner, 28 Nov 2026) lets each pair scroll in
 * with the page, hold centred for a run of scroll and scroll out.
 */
export type StopsMode = "pinned" | "scroll";

/** Reads the stops' mode from the address on the client: `?stops=scroll`, otherwise pinned. */
export const stopsModeFrom = (search: string): StopsMode =>
  new URLSearchParams(search).get("stops") === "scroll" ? "scroll" : "pinned";

/**
 * How near, in screens, the journey must come before its scene and its stops' moments load: three,
 * not the site's usual one and a half (9 Dec 2026). Building the glass shaders and setting up the
 * first stop take seconds on a slow machine, and the hero and features above can push the journey
 * past a screen and a half, so that work would land on the first stop's arrival. The scene also
 * waits for the first scroll when the journey starts below the fold (SceneStage); the stops do not.
 */
export const JOURNEY_REACH = 3;
