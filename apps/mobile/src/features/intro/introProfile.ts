/**
 * The intro for new users on the phone (Marc, 16 Dec 2026), as web's `features/intro`: whether an
 * intro is seen (`introsSeen` on the profile, so web and phone agree), which tour screens and
 * section switches are open (rollout flags), and the one profile save that ends the tour. Plain
 * functions; the words are in `@flump/copy/intro`, the keys in `@flump/api-contract`.
 */
import {
  isIntroKey,
  SECTION_SWITCH_AREA,
  SECTION_SWITCH_KEYS,
  SETTINGS_SWITCH_KEYS,
  sectionSwitchAllowedInCountry,
  TOUR_AREA_FEATURE,
  TOUR_AREA_KEYS,
} from "@flump/api-contract";
import type {
  IntroKey,
  SectionSwitchKey,
  SettingsSwitchKey,
  TourAreaKey,
} from "@flump/api-contract";
import { inferModules } from "@flump/finance-engine/onboarding";
import type { OnboardingPageKey, OnboardingValues } from "@flump/finance-engine/onboarding";
import { isFeatureOn } from "../../data/features";
import type { RolloutFeatures } from "../../data/features";
import { withSectionSwitches } from "../../navigation/pageSwitches";

/** The profile fields the intro reads. */
export interface IntroProfile {
  readonly introsSeen?: ReadonlyArray<string> | null;
  readonly enabledPages?: ReadonlyArray<string> | null;
  readonly country?: string | null;
}

/**
 * The intros a profile has seen, each a key this app knows (a newer backend's key is left out, so a
 * save never sends one the contract refuses), each once.
 */
function introsSeenOf(profile: IntroProfile | null | undefined): Array<IntroKey> {
  const seen = Array.isArray(profile?.introsSeen) ? profile.introsSeen : [];
  return seen.filter(isIntroKey).filter((key, index, all) => all.indexOf(key) === index);
}

/**
 * Whether set-up opens on the tour: the profile carries `introsSeen` and the tour is not in it. A
 * backend that sends no `introsSeen` could not save the tour as seen either, so set-up shows straight
 * away rather than a tour that would never let the person through.
 */
export function tourDue(profile: IntroProfile | null | undefined): boolean {
  return Array.isArray(profile?.introsSeen) && !hasSeenIntro(profile, "tour");
}

/** Whether the person has seen this intro (web's `hasSeenIntro`). */
export function hasSeenIntro(profile: IntroProfile | null | undefined, key: IntroKey): boolean {
  return introsSeenOf(profile).includes(key);
}

/** The intros seen with `keys` added, each once, in the order they were seen (web's `introsSeenWith`). */
export function introsSeenWith(
  profile: IntroProfile | null | undefined,
  ...keys: ReadonlyArray<IntroKey>
): Array<IntroKey> {
  const seen = introsSeenOf(profile);
  return [...seen, ...keys.filter((key, i) => !seen.includes(key) && keys.indexOf(key) === i)];
}

/** The tour's area screens open to this person, in journey order (web's `openTourAreas`). */
export function openTourAreas(features: RolloutFeatures): Array<TourAreaKey> {
  return TOUR_AREA_KEYS.filter((key) => isFeatureOn(features, TOUR_AREA_FEATURE[key]));
}

/** Whether a switch's area is open to this person and their country has it. */
const isSwitchOpen = (
  key: SettingsSwitchKey,
  features: RolloutFeatures,
  country: string | null | undefined,
): boolean =>
  isFeatureOn(features, SECTION_SWITCH_AREA[key]) && sectionSwitchAllowedInCountry(key, country);

/**
 * The section switches whose area is open to this person and that their country has, in order (web's
 * `openSectionSwitches`).
 */
export function openSectionSwitches(
  features: RolloutFeatures,
  country?: string | null,
): Array<SectionSwitchKey> {
  return SECTION_SWITCH_KEYS.filter((key) => isSwitchOpen(key, features, country));
}

/** Settings' switches: as `openSectionSwitches`, with the two pages the tour does not ask about. */
export function openSettingsSwitches(
  features: RolloutFeatures,
  country?: string | null,
): Array<SettingsSwitchKey> {
  return SETTINGS_SWITCH_KEYS.filter((key) => isSwitchOpen(key, features, country));
}

/** Each switch the tour offers, on or off; a switch not offered is off. */
export type SwitchChoices = Partial<Record<SectionSwitchKey, boolean>>;

/**
 * The one profile save that ends the tour (web's `tourProfileUpdate`): the tour as seen, and every
 * section switch as the screen left it. Start saves each as chosen; Skip (`null`) saves them all
 * off, the screen's starting state. So after the tour the saved switches are always the person's
 * choice, never the defaults a new profile is made with (which hold `mortgage`). Every other page
 * stays as it was (an empty list reads as the defaults, so they are written out first).
 */
export function tourProfileUpdate(
  profile: IntroProfile | null | undefined,
  choices: SwitchChoices | null,
) {
  // A switch the person's country does not have was never theirs to answer: it stays as saved.
  const all = Object.fromEntries(
    SECTION_SWITCH_KEYS.filter((key) => sectionSwitchAllowedInCountry(key, profile?.country)).map(
      (key) => [key, choices?.[key] === true],
    ),
  );
  return {
    introsSeen: introsSeenWith(profile, "tour"),
    enabledPages: withSectionSwitches(profile?.enabledPages, all),
  };
}

/**
 * The pages and switches set-up's Finish saves (web's `pagesToSaveOnFinish`): those the answers
 * point to (`inferModules`), with the section switches already saved kept on, so Finish never turns
 * off a switch the person chose. The saved switches count as choices only once the tour is seen:
 * the tour saves every switch. Before that the stored list is the defaults a new profile is made
 * with (`mortgage` included), or a profile that started set-up before the tour existed, so the
 * answers alone decide.
 */
export function pagesToSaveOnFinish(
  values: OnboardingValues,
  saved:
    | (IntroProfile & {
        readonly hasRentalIncome?: boolean | null;
        readonly country?: string | null;
      })
    | null
    | undefined,
): Array<OnboardingPageKey> {
  const inferred = inferModules(values, {
    hasRentalIncome: saved?.hasRentalIncome ?? false,
    country: saved?.country,
  });
  const chosen = hasSeenIntro(saved, "tour") ? (saved?.enabledPages ?? []) : [];
  const kept = SECTION_SWITCH_KEYS.filter((key) => chosen.includes(key) && !inferred.includes(key));
  return [...inferred, ...kept];
}
