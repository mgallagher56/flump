import { MONEY_AREAS } from "../../utils/featureAreas";
import type { MoneyAreaKey } from "../../utils/featureAreas";
import type { OrbTone } from "../GlassOrb/GlassOrb";

/** A stop on the journey: one of the five areas, then the finished Home page ("the picture"). */
export type JourneyStopKey = MoneyAreaKey | "picture";

export interface JourneyStopCopy {
  readonly key: JourneyStopKey;
  /** The short name the page's stop control shows (`data-home-section-name`). */
  readonly short: string;
  readonly title: string;
  readonly lead: string;
  /** One short fact under the lead. The last stop has none: its tiles carry their own info tips. */
  readonly fact?: string;
  /** The area page; the last stop has the page's call to action (Join the waitlist) instead. */
  readonly link?: { readonly to: string; readonly label: string };
  /**
   * The orb's two colours at this stop (prototype 11's `STOP_ORB_TONES`): its own on arrival, and
   * an accent from the other set it turns to during the rest. Orb only: never a card.
   */
  readonly orbTones: readonly [OrbTone, OrbTone];
  /** The small dot beside "N of 6" (prototype 11's quiet accent, orb-like). */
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
 * Each stop's orb colours, a chain where each stop arrives in the colour the one before turned to,
 * mixing both sets along the way (prototype 11). The journey opens with sky, the neutral colour.
 * Debt keeps sky and teal, never violet or rose (STYLE-GUIDE MC2: no orb colour is paired with a
 * debt; MK6).
 */
const ORB_TONES: Record<JourneyStopKey, readonly [OrbTone, OrbTone]> = {
  pay: ["sky", "violet"],
  budget: ["violet", "sky"],
  "debt-and-borrowing": ["sky", "teal"],
  "savings-and-pension": ["teal", "rose"],
  accounts: ["rose", "violet"],
  picture: ["violet", "teal"],
};

/**
 * The kicker dot: violet and rose alternating along the journey, as prototype 11's accent. Debt,
 * third, is violet: never rose on debt. Only the travelling orb at debt stays sky and teal
 * (owner-side ruling B, `ORB_TONES` above).
 */
const DOT: Record<JourneyStopKey, OrbTone> = {
  pay: "violet",
  budget: "rose",
  "debt-and-borrowing": "violet",
  "savings-and-pension": "rose",
  accounts: "violet",
  picture: "rose",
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
 * pages cannot drift apart. The last stop ends on the page's call to action, Join the waitlist.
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
    dot: DOT[area.key],
  })),
  {
    key: "picture",
    short: SHORT.picture,
    title: "Where you stand, on one page",
    // The figures the app's Home shows; breathing room is explained by its tile's info tip, not a
    // line here (owner feedback, 16 Dec 2026).
    lead: "Your Home page brings it all together: net worth, left over each month, breathing room and what you owe.",
    orbTones: ORB_TONES.picture,
    dot: DOT.picture,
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
