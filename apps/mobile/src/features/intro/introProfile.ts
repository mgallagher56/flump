/**
 * The intro for new users on the phone (Marc, 16 Dec 2026), as web's `features/intro`: whether an
 * intro is seen (`introsSeen` on the profile, so web and phone agree), the one profile save that ends
 * the tour, and the pages Finish saves. Plain functions; the words are in `@flump/copy/intro`, the keys in `@flump/api-contract`.
 */
import { isIntroKey, pickedAtSetup, setupPagesToSave, setupPicksUpdate } from "@flump/api-contract";
import type {
  EnabledKey,
  IntroKey,
  SettingsSwitchChoices,
  SettingsSwitchKey,
  SetupPickKey,
} from "@flump/api-contract";
import { inferModules } from "@flump/finance-engine/onboarding";
import type { OnboardingValues } from "@flump/finance-engine/onboarding";
import type { RolloutFeatures } from "../../data/features";

/** The profile fields the intro reads. */
export interface IntroProfile {
  readonly introsSeen?: ReadonlyArray<string> | null;
  readonly enabledPages?: ReadonlyArray<string> | null;
  readonly dashboardWidgets?: ReadonlyArray<string> | null;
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

/**
 * The one profile save that ends the tour (web's `tourProfileUpdate`): the tour as seen, and every
 * switch as the question left it. Skip saves the same way, with whatever is picked by then. So after
 * the tour the saved switches are always the person's choice, never the defaults a new profile is
 * made with. Going straight to an area leaves set-up as "Save and exit" does (`setup`), so switching
 * that area off later never sends them back.
 */
export function tourProfileUpdate(
  profile: IntroProfile | null | undefined,
  features: RolloutFeatures,
  picks: ReadonlyArray<SetupPickKey>,
  tickedAtStart: ReadonlyArray<SetupPickKey>,
  straightIn = false,
) {
  return {
    introsSeen: straightIn
      ? introsSeenWith(profile, "tour", "setup")
      : introsSeenWith(profile, "tour"),
    ...setupPicksUpdate(profile, features, picks, tickedAtStart),
  };
}

/**
 * The pages and switches set-up's Finish saves (web's `pagesToSaveOnFinish`): those the answers
 * point to (`inferModules`), the picks made at the start of set-up, and less what the last step
 * switched off (`setupPagesToSave`). `picked` is the picks as they stood when set-up opened, so a
 * Finish that saves part of the way and is tried again still knows them.
 */
export function pagesToSaveOnFinish(
  values: OnboardingValues,
  saved: (IntroProfile & { readonly hasRentalIncome?: boolean | null }) | null | undefined,
  switches: SettingsSwitchChoices = {},
  picked: ReadonlyArray<SettingsSwitchKey> = pickedAtSetup(saved),
): Array<EnabledKey> {
  const fromAnswers = inferModules(values, {
    hasRentalIncome: saved?.hasRentalIncome ?? false,
    country: saved?.country,
  });
  return setupPagesToSave(fromAnswers, picked, switches);
}
