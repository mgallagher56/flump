import type { AppNavItem } from "@repo/ui";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useRootUser } from "~/hooks/useRootUser";
import { useSpaces } from "~/hooks/useSpaces";
import { useUserProfile } from "~/hooks/useUserProfile";
import { buildNavManifest } from "./buildNavManifest";

export function useNavItems(): Array<AppNavItem> {
  const { t } = useTranslation();
  const signedIn = Boolean(useRootUser());
  const { profile } = useUserProfile();
  const features = useRolloutFeatures();
  const { canSwitch, inBusiness } = useSpaces();
  return useMemo(
    () =>
      buildNavManifest({
        signedIn,
        enabledPages: profile.enabledPages || [],
        features,
        country: profile.country,
        business: inBusiness,
        hasBusiness: canSwitch,
        t,
      }),
    [signedIn, profile.enabledPages, profile.country, features, canSwitch, inBusiness, t],
  );
}
