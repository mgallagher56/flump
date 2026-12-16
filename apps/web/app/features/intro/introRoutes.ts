import type { IntroKey } from "@flump/api-contract";

/** The intro for new users: the tour shown once before set-up (Marc, 16 Dec 2026). */
export const WELCOME_ROUTE = "/app/welcome";
/** Set-up: the onboarding steps. */
export const ONBOARDING_ROUTE = "/app/onboarding";

/** The profile fields the intro reads. */
export interface IntroProfile {
  introsSeen?: ReadonlyArray<string> | null;
}

/**
 * The intros a profile has seen. Loaders hold the profile loosely typed, so anything that is not a
 * list of strings reads as none seen.
 */
function introsSeenOf(profile: unknown): Array<string> {
  if (typeof profile !== "object" || profile === null || !("introsSeen" in profile)) {
    return [];
  }
  const { introsSeen } = profile;
  return Array.isArray(introsSeen)
    ? introsSeen.filter((key): key is string => typeof key === "string")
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

/**
 * Where someone who has not finished set-up goes: the tour first, until they have seen it (skipped
 * or finished), then the set-up steps. The one rule for every loader that sends people to set-up.
 */
export function setupRouteFor(profile: unknown): string {
  return hasSeenIntro(profile, "tour") ? ONBOARDING_ROUTE : WELCOME_ROUTE;
}
