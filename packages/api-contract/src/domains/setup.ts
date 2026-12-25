import {
  chosenSwitches,
  isPageEnabled,
  openSettingsSwitches,
  sectionSwitchAllowedInCountry,
  sectionSwitchUpdate,
} from "./areas.js";
import type { EnabledKey, SettingsSwitchChoices } from "./areas.js";
import { FEATURE_NAME } from "./features.js";
import type { FeatureKey } from "./features.js";
import { SETTINGS_SWITCH_KEYS, TOUR_AREA_FEATURE } from "./intro.js";
import type { SettingsSwitchKey, TourAreaKey } from "./intro.js";
import { DASHBOARD_SECTION_KEYS } from "./update-profile.js";

/**
 * Set-up's one question, "What would you like Flump to help with?" (Marc, 22 Dec 2026, plan "Set-up
 * and feature choices"): its answers, the switches each turns on, and the short tour that follows.
 * The answers themselves are never saved, only which switches are on. The words are in
 * `@flump/copy/onboarding`.
 */
export const SETUP_PICK_KEYS = [
  "debt",
  "mortgage",
  "pension",
  "selfEmployed",
  "renting",
  "splitCosts",
] as const;
export type SetupPickKey = (typeof SETUP_PICK_KEYS)[number];

interface SetupPick {
  /** The switches it turns on. The first is its own: the answer is offered while that is open. */
  readonly switches: readonly [SettingsSwitchKey, ...Array<SettingsSwitchKey>];
  /** The tour screen that shows it, if one does. The others have an intro on their first visit. */
  readonly tour?: TourAreaKey;
  /** Useful with no figures typed, so someone here only for it can go straight in. */
  readonly noFiguresNeeded?: true;
}

const SETUP_PICKS: Readonly<Record<SetupPickKey, SetupPick>> = {
  debt: { switches: ["debt"], tour: "debt" },
  mortgage: { switches: ["mortgage"] },
  pension: { switches: ["pension"], tour: "savings" },
  selfEmployed: { switches: ["invoicing", "tax"] },
  renting: { switches: ["landlord", "tax"] },
  splitCosts: { switches: ["splitCosts"], noFiguresNeeded: true },
};

type OpenAreas = ReadonlyArray<FeatureKey> | null;

/** The answers offered to a person: those whose area is open to them and in their country. */
export function openSetupPicks(features: OpenAreas, country?: string | null): Array<SetupPickKey> {
  const open = openSettingsSwitches(features, country);
  return SETUP_PICK_KEYS.filter((key) => open.includes(SETUP_PICKS[key].switches[0]));
}

const ALWAYS_ON: ReadonlyArray<FeatureKey> = ["pay", "budget", "savings", "accountsList"];

/** The names of the pages everyone has without picking them, less those not open to them yet. */
export function openAlwaysNames(features: OpenAreas): Array<string> {
  return ALWAYS_ON.flatMap((area) =>
    features === null || features.includes(area) ? FEATURE_NAME[area] : [],
  );
}

/** The most tour screens anyone sees after the question. */
const TOUR_LENGTH = 3;

/** The tour after the question: Budget, then the areas picked that have a screen. */
export function setupTourAreas(
  features: OpenAreas,
  picks: ReadonlyArray<SetupPickKey>,
): Array<TourAreaKey> {
  const areas: Array<TourAreaKey> = [
    "budget",
    ...SETUP_PICK_KEYS.filter((key) => picks.includes(key)).flatMap(
      (key) => SETUP_PICKS[key].tour ?? [],
    ),
  ];
  return areas
    .filter((area) => features === null || features.includes(TOUR_AREA_FEATURE[area]))
    .slice(0, TOUR_LENGTH);
}

/** The area someone can go straight to: the only one picked, when it needs no figures. */
export function straightInArea(picks: ReadonlyArray<SetupPickKey>): SettingsSwitchKey | null {
  const [only, ...others] = picks;
  return only && others.length === 0 && SETUP_PICKS[only].noFiguresNeeded
    ? SETUP_PICKS[only].switches[0]
    : null;
}

/** Accounts has no section of its own on Home: the net worth card already lists them. */
type DashboardSectionKey = Exclude<(typeof DASHBOARD_SECTION_KEYS)[number], "accounts">;

interface SetupProfile {
  readonly enabledPages?: ReadonlyArray<string> | null;
  readonly dashboardWidgets?: ReadonlyArray<string> | null;
  readonly country?: string | null;
  readonly introsSeen?: ReadonlyArray<string> | null;
}

/** The switches a new profile can be stored with, so one of them on says nothing of the person. */
const STORED_ON: ReadonlySet<SettingsSwitchKey> = new Set(
  SETTINGS_SWITCH_KEYS.filter((key) => isPageEnabled([], key)),
);

/**
 * The answers ticked when the question opens: those already switched on before set-up, such as by
 * joining a group from a link. Otherwise none.
 */
export function startingPicks(
  profile: SetupProfile | null | undefined,
  offered: ReadonlyArray<SetupPickKey>,
): Array<SetupPickKey> {
  return offered.filter((key) => {
    const [own] = SETUP_PICKS[key].switches;
    return !STORED_ON.has(own) && isPageEnabled(profile?.enabledPages, own);
  });
}

/**
 * The switches the question saves: on for each answer picked, off for the rest, so from then on they
 * are the person's own choice. A switch their country does not have stays as saved, and so does one
 * already on that no answer ticked at the start stood for, such as Business, or Group expenses joined
 * by a link while the question was open. An answer ticked at the start and still ticked changes
 * nothing: its own switch was on already, and any other it stands for may be off by choice.
 * `tickedAtStart` is the answers as the question opened.
 */
export function setupPicksUpdate(
  profile: SetupProfile | null | undefined,
  features: OpenAreas,
  picks: ReadonlyArray<SetupPickKey>,
  tickedAtStart: ReadonlyArray<SetupPickKey>,
): { enabledPages: Array<string>; dashboardWidgets?: Array<string> } {
  const open = openSettingsSwitches(features, profile?.country);
  const switchesOf = (keys: ReadonlyArray<SetupPickKey>) =>
    new Set(keys.flatMap((key) => SETUP_PICKS[key].switches));
  const picked = switchesOf(picks);
  const seenTicked = switchesOf(tickedAtStart);
  const newlyPicked = switchesOf(picks.filter((key) => !tickedAtStart.includes(key)));
  const stillTicked = switchesOf(picks.filter((key) => tickedAtStart.includes(key)));
  const isTheirsAlready = (key: SettingsSwitchKey) =>
    !STORED_ON.has(key) && !seenTicked.has(key) && isPageEnabled(profile?.enabledPages, key);
  const choices: SettingsSwitchChoices = Object.fromEntries(
    SETTINGS_SWITCH_KEYS.filter(
      (key) =>
        sectionSwitchAllowedInCountry(key, profile?.country) &&
        (open.includes(key) || STORED_ON.has(key)) &&
        !isTheirsAlready(key) &&
        (newlyPicked.has(key) || !stillTicked.has(key)),
    ).map((key) => [key, open.includes(key) && picked.has(key)]),
  );
  return sectionSwitchUpdate(profile ?? {}, choices);
}

/**
 * The picks as set-up goes on: those it opened with, and any switch turned on elsewhere since, such
 * as by joining a group. `fromAnswers` is what a Finish that got part of the way switched on for the
 * answers alone: those are not picks, and go again if the answer changes.
 */
export function picksWithLater(
  opened: ReadonlyArray<SettingsSwitchKey>,
  current: ReadonlyArray<SettingsSwitchKey>,
  fromAnswers: ReadonlyArray<EnabledKey>,
): Array<SettingsSwitchKey> {
  return SETTINGS_SWITCH_KEYS.filter(
    (key) => opened.includes(key) || (current.includes(key) && !fromAnswers.includes(key)),
  );
}

const isOnWithNoFigures = (profile: SetupProfile | null | undefined, key: SetupPickKey) =>
  SETUP_PICKS[key].noFiguresNeeded === true &&
  isPageEnabled(profile?.enabledPages, SETUP_PICKS[key].switches[0]);

/**
 * Whether Home could be seen before set-up was finished: set-up was left with "Save and exit", or an
 * area that needs no figures is on. Only then can a page with no Home section be one the person hid.
 */
export function hadHomeBeforeSetup(profile: SetupProfile | null | undefined): boolean {
  return (
    profile?.introsSeen?.includes("setup") === true ||
    SETUP_PICK_KEYS.some((key) => isOnWithNoFigures(profile, key))
  );
}

/**
 * Whether someone who has not finished set-up can use Flump all the same: an area that needs no
 * figures is on and still open. Home then opens with a way back to set-up in place of sending them there.
 */
export function canUseBeforeSetup(
  profile: SetupProfile | null | undefined,
  features: OpenAreas,
): boolean {
  return openSetupPicks(features, profile?.country).some((key) => isOnWithNoFigures(profile, key));
}

/**
 * The switches the person picked at the start of set-up. None until the tour is seen: before that
 * the stored list is the defaults a new profile is made with, or one from before the tour existed.
 */
export function pickedAtSetup(
  profile:
    | (SetupProfile & { readonly introsSeen?: ReadonlyArray<string> | null })
    | null
    | undefined,
): Array<SettingsSwitchKey> {
  return profile?.introsSeen?.includes("tour") ? chosenSwitches(profile) : [];
}

/**
 * The pages and switches Finish saves: those the answers point to, with the picks kept on, so Finish
 * never turns off a switch the person chose. `switches` is what the last step switched off, which
 * wins over both.
 */
export function setupPagesToSave(
  fromAnswers: ReadonlyArray<EnabledKey>,
  picked: ReadonlyArray<SettingsSwitchKey>,
  switches: SettingsSwitchChoices = {},
): Array<EnabledKey> {
  const switchedOff = new Set<EnabledKey>(
    SETTINGS_SWITCH_KEYS.filter((key) => switches[key] === false),
  );
  return [...new Set<EnabledKey>([...fromAnswers, ...picked])].filter(
    (key) => !switchedOff.has(key),
  );
}

const isDashboardSection = (key: EnabledKey): key is DashboardSectionKey =>
  key !== "accounts" && (DASHBOARD_SECTION_KEYS as ReadonlyArray<string>).includes(key);

/**
 * The Home sections Finish saves: those of the pages it switches on, less any the person had hidden.
 * Someone using an area that needs no figures has Home before set-up is finished, so a page that is
 * on with no section there was hidden by them. `sawHome` says so (`hadHomeBeforeSetup`), as set-up
 * opened: Finish can switch that area off and be tried again. The switches that are not pages have
 * no section.
 */
export function setupSectionsToSave(
  pages: ReadonlyArray<EnabledKey>,
  profile: SetupProfile | null | undefined,
  sawHome: boolean,
): Array<DashboardSectionKey> {
  const sections = profile?.dashboardWidgets;
  const isHidden = (key: string) =>
    Boolean(sections && sawHome && profile.enabledPages?.includes(key) && !sections.includes(key));
  return pages.filter(isDashboardSection).filter((key) => !isHidden(key));
}

/**
 * What "Save and exit" saves of the last step's switches, so the menu shows what was asked for:
 * those switched off, and a pick switched on again after a Finish that saved it off part of the way.
 * Nothing when nothing changes.
 */
export function setupSwitchesUpdate(
  profile: SetupProfile | null | undefined,
  switches: SettingsSwitchChoices,
  picked: ReadonlyArray<SettingsSwitchKey>,
): Partial<ReturnType<typeof sectionSwitchUpdate>> {
  const changed = SETTINGS_SWITCH_KEYS.filter(
    (key) =>
      switches[key] === false ||
      (switches[key] === true &&
        picked.includes(key) &&
        !isPageEnabled(profile?.enabledPages, key)),
  );
  return profile && changed.length > 0
    ? sectionSwitchUpdate(profile, Object.fromEntries(changed.map((key) => [key, switches[key]])))
    : {};
}
