import { SECTION_SWITCH_KEYS } from "@flump/api-contract";
import { useState } from "react";
import { useNavigate } from "react-router";
import { useUserProfile } from "~/hooks/useUserProfile";
import type { UserProfileUpdate } from "~/hooks/useUserProfile";
import { withSectionSwitches } from "~/utils/pageConfig";
import type { SwitchChoices } from "./components/IntroTour/IntroTour";
import { introsSeenWith, ONBOARDING_ROUTE } from "./introRoutes";
import type { IntroProfile } from "./introRoutes";

/** The house words for a refused save (as Settings says it). */
const TOUR_SAVE_FAILED = "We could not save that change. Nothing has changed. Try again.";

/**
 * The one profile save that ends the tour. Skip saves the tour as seen and nothing else. Start
 * also saves the switches: each offered one as chosen, each not offered off (they all start off),
 * and every other page as it was (an empty list reads as the defaults).
 */
export function tourProfileUpdate(
  profile: (IntroProfile & { enabledPages?: ReadonlyArray<string> | null }) | null | undefined,
  choices: SwitchChoices | null,
): UserProfileUpdate {
  const introsSeen = introsSeenWith(profile, "tour");
  if (!choices) {
    return { introsSeen };
  }
  const all = Object.fromEntries(SECTION_SWITCH_KEYS.map((key) => [key, choices[key] === true]));
  return { introsSeen, enabledPages: withSectionSwitches(profile?.enabledPages, all) };
}

/** Skip and Start for the tour: one save with the profile's version (If-Match), then set-up. */
export function useFinishTour() {
  const { profile, updateProfile } = useUserProfile();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finish = async (choices: SwitchChoices | null) => {
    if (saving) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      // No reload: set-up's own loader reads the saved profile on arrival.
      await updateProfile(tourProfileUpdate(profile, choices), { reload: false });
    } catch {
      setError(TOUR_SAVE_FAILED);
      setSaving(false);
      return;
    }
    void navigate(ONBOARDING_ROUTE);
  };

  return {
    saving,
    error,
    skip: () => void finish(null),
    start: (choices: SwitchChoices) => void finish(choices),
  };
}
