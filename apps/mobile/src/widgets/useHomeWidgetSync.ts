import { useEffect } from "react";
import { useHomeWidgets, useSession } from "../auth/SessionProvider";
import { useFeatures } from "../data/features";
import { useProfile } from "../data/profile";
import { resolveMobileQuickActions } from "../navigation/quickActions";

/**
 * Keeps the Quick add widget showing the plus menu's own quick actions: after sign-in, and when the
 * pick, the pages in use or the rollout flags change. Unlike a page, a widget shows only once the
 * flags say its area is open: not known yet (null) leaves it as it was.
 */
export function useHomeWidgetSync(): void {
  const widgets = useHomeWidgets();
  const signedIn = useSession()?.state.status === "signedIn";
  const enabled = widgets !== undefined && signedIn;
  const profile = useProfile({ enabled }).data;
  const features = useFeatures({ enabled });

  useEffect(() => {
    if (!enabled || !profile || features === null) {
      return;
    }
    widgets.showQuickActions(
      features.includes("homeWidget") ? resolveMobileQuickActions(profile, features) : [],
    );
  }, [enabled, widgets, profile, features]);
}
