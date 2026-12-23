import { Dialog, IconTile } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useSavedProfile } from "~/hooks/useUserProfile";
import { ALL_FEATURES_BUTTON_ID } from "../AllFeaturesButton/allFeaturesButtonId";
import { isUnder, navLabel } from "../buildNavManifest";
import ComingSoonTag from "../ComingSoonTag/ComingSoonTag";
import { currentFooterRow } from "../currentFooterRow";
import { PROFILE_ROUTE } from "../navConfig";
import type { NavRouteItem } from "../navConfig";
import { navPillTile } from "../navPill.styles";
import {
  featureGroupHeading,
  featureGroupList,
  featureTile,
  featureTiles,
} from "./AllFeatures.styles";
import { featureGroups } from "./featureGroups";

export interface AllFeaturesProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Every page the person can open, as tiles in their areas (owner, 23 December 2026), so any of them
 * is one page load from any other. It fills the screen, and is a window of its own on a very large
 * one. The tiles are links, with the current page marked. Focus starts on the current page's tile, as
 * a menu's does on the chosen item, so the pages beside it are the nearest with the keyboard.
 */
export const AllFeatures: FC<AllFeaturesProps> = ({ open, onOpenChange }) => {
  const { t } = useTranslation();
  const profile = useSavedProfile();
  const features = useRolloutFeatures();
  const { pathname, search } = useLocation();
  const groups = featureGroups(profile.enabledPages ?? [], { features, country: profile.country });
  // Profile has a tile of its own here; in the menu it is reached through Settings, so it marks that.
  const currentRow = isUnder(pathname, PROFILE_ROUTE)
    ? "profile"
    : currentFooterRow(pathname, search);
  const isCurrent = ({ key, route = "" }: NavRouteItem) =>
    currentRow === undefined ? isUnder(pathname, route) : key === currentRow;
  return (
    <Dialog
      id="all-features"
      initialFocus={() => document.querySelector<HTMLElement>("#all-features [aria-current]")}
      open={open}
      returnFocusTo={() => document.getElementById(ALL_FEATURES_BUTTON_ID)}
      size="screen"
      title={navLabel(t, "allFeatures")}
      onOpenChange={onOpenChange}
    >
      <div className={featureGroupList()}>
        {groups.map((group) => (
          <div key={group.key}>
            <h3 className={featureGroupHeading()} id={`all-features-${group.key}`}>
              {navLabel(t, group.key)}
            </h3>
            <ul aria-labelledby={`all-features-${group.key}`} className={featureTiles()}>
              {group.pages.map((page) => (
                <li key={page.key}>
                  <Link
                    aria-current={isCurrent(page) ? "page" : undefined}
                    className={cx(featureTile(), navPillTile({ current: isCurrent(page) }))}
                    to={page.route ?? "/"}
                    onClick={() => onOpenChange(false)}
                  >
                    {page.icon && <IconTile icon={page.icon} size={40} tone="teal" />}
                    {navLabel(t, page.label ?? page.key)}
                    {page.comingSoon && <ComingSoonTag />}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Dialog>
  );
};
