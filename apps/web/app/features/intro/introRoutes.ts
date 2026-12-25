import { canUseBeforeSetup, isAiSetUpOpen, isSetUpDue } from "@flump/api-contract";
import type { FeatureKey, IntroKey } from "@flump/api-contract";
import {
  CLEAR_VIEW_ROUTE,
  choseClearView,
  showsClearView,
} from "~/features/clear-view/clearViewRoute";

/** The intro for new users: the tour shown once before set-up (Marc, 16 Dec 2026). */
export const WELCOME_ROUTE = "/app/welcome";
/** Set-up: the onboarding steps. */
export const ONBOARDING_ROUTE = "/app/onboarding";
export const START_ROUTE = "/app/start";
export const AI_SET_UP_ROUTE = "/app/start/ai";

/** The profile fields the intro reads. */
export interface IntroProfile {
  introsSeen?: ReadonlyArray<string> | null;
}

/** Loaders hold the profile loosely typed, so anything that is not a list of strings reads empty. */
function stringsIn(list: unknown): Array<string> {
  return Array.isArray(list) ? list.filter((key): key is string => typeof key === "string") : [];
}

/** The intros a profile has seen. */
function introsSeenOf(profile: unknown): Array<string> {
  return typeof profile === "object" && profile !== null && "introsSeen" in profile
    ? stringsIn(profile.introsSeen)
    : [];
}

/** Whether the person has seen this intro (saved on the profile, so web and phone agree). */
export function hasSeenIntro(profile: unknown, key: IntroKey): boolean {
  return introsSeenOf(profile).includes(key);
}

/** The intros seen with `key` added, each once, in the order they were seen. */
export function introsSeenWith(profile: unknown, key: IntroKey): Array<string> {
  const seen = introsSeenOf(profile);
  return seen.includes(key) ? seen : [...seen, key];
}

type OpenAreas = ReadonlyArray<FeatureKey> | null;

export const setupStartRoute = (features: OpenAreas): string =>
  isAiSetUpOpen(features) ? START_ROUTE : ONBOARDING_ROUTE;

export const canOfferFigures = (
  profile: unknown,
  features: OpenAreas,
  hasApprovedApp: boolean | null,
): boolean =>
  isAiSetUpOpen(features) &&
  typeof profile === "object" &&
  profile !== null &&
  "onboardingCompleted" in profile &&
  profile.onboardingCompleted === true &&
  !hasSeenIntro(profile, "aiSetUp") &&
  hasApprovedApp === false;

export function setupRouteFor(profile: unknown, features: OpenAreas): string {
  return hasSeenIntro(profile, "tour") ? setupStartRoute(features) : WELCOME_ROUTE;
}

/** Whether this profile's set-up was started and never finished. No profile is not unfinished. */
export function isSetupUnfinished(profile: unknown): profile is object {
  return (
    typeof profile === "object" &&
    profile !== null &&
    "onboardingCompleted" in profile &&
    profile.onboardingCompleted === false
  );
}

/**
 * Where Home sends someone whose set-up is due, or who chose Clear view (Marc, 25 Dec 2026), or
 * null to open it. Home opens once set-up is
 * finished or left with "Save and exit" (`isSetUpDue`), and for someone using an area that needs no
 * figures (Marc, 22 Dec 2026), with a way back to set-up on it.
 * `readFeatures` gives the areas open to them, and is asked only when the answer turns on it.
 */
export async function homeRedirectFor(
  profile: unknown,
  readFeatures: () => Promise<OpenAreas>,
): Promise<string | null> {
  if (!isSetupUnfinished(profile) || !isSetUpDue(profile)) {
    return choseClearView(profile) && showsClearView(profile, await readFeatures())
      ? CLEAR_VIEW_ROUTE
      : null;
  }
  if (!hasSeenIntro(profile, "tour")) {
    return WELCOME_ROUTE;
  }
  const enabledPages = "enabledPages" in profile ? stringsIn(profile.enabledPages) : [];
  const country =
    "country" in profile && typeof profile.country === "string" ? profile.country : null;
  const features = await readFeatures();
  return canUseBeforeSetup({ enabledPages, country }, features) ? null : setupStartRoute(features);
}
