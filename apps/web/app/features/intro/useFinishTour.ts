import { setupPicksUpdate } from "@flump/api-contract";
import type { FeatureKey, SettingsSwitchKey, SetupPickKey } from "@flump/api-contract";
import { SAVE } from "@flump/copy/settings";
import { useState } from "react";
import { useNavigate } from "react-router";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUserProfile } from "~/hooks/useUserProfile";
import type { UserProfileUpdate } from "~/hooks/useUserProfile";
import { introsSeenWith, setupStartRoute } from "./introRoutes";
import type { IntroProfile } from "./introRoutes";

/** Where each area someone can go straight to opens. */
const STRAIGHT_IN_ROUTE: Partial<Readonly<Record<SettingsSwitchKey, string>>> = {
  splitCosts: "/app/split-costs",
};

/**
 * The one profile save that ends the tour: the tour as seen, and every switch as the question left
 * it. Skip saves the same way, with whatever is picked by then. So after the tour the saved
 * switches are always the person's choice, never the defaults a new profile is made with. Going
 * straight to an area leaves set-up as "Save and exit" does (`setup`), so switching that area off
 * later never sends them back.
 */
export function tourProfileUpdate(
  profile: (IntroProfile & Parameters<typeof setupPicksUpdate>[0]) | null | undefined,
  features: ReadonlyArray<FeatureKey> | null,
  picks: ReadonlyArray<SetupPickKey>,
  tickedAtStart: ReadonlyArray<SetupPickKey>,
  straightIn = false,
): UserProfileUpdate {
  const introsSeen = introsSeenWith(profile, "tour");
  return {
    introsSeen: straightIn ? introsSeenWith({ introsSeen }, "setup") : introsSeen,
    ...setupPicksUpdate(profile, features, picks, tickedAtStart),
  };
}

/** The tour's one save, with the profile's version (If-Match), then set-up or the area picked. */
export function useFinishTour() {
  const { profile, updateProfile } = useUserProfile();
  const features = useRolloutFeatures();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (
    picks: ReadonlyArray<SetupPickKey>,
    tickedAtStart: ReadonlyArray<SetupPickKey>,
    straightInRoute?: string,
  ) => {
    if (saving) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      // No reload: the page it opens reads the saved profile on arrival.
      const straightIn = straightInRoute !== undefined;
      await updateProfile(tourProfileUpdate(profile, features, picks, tickedAtStart, straightIn), {
        reload: false,
      });
    } catch {
      setError(SAVE.failed);
      setSaving(false);
      return;
    }
    void navigate(straightInRoute ?? setupStartRoute(features));
  };

  return {
    saving,
    error,
    finish: (picks: ReadonlyArray<SetupPickKey>, tickedAtStart: ReadonlyArray<SetupPickKey>) =>
      void save(picks, tickedAtStart),
    goStraightTo: (
      area: SettingsSwitchKey,
      picks: ReadonlyArray<SetupPickKey>,
      tickedAtStart: ReadonlyArray<SetupPickKey>,
    ) => void save(picks, tickedAtStart, STRAIGHT_IN_ROUTE[area]),
  };
}
