import { WAITING_IMPORTS } from "@flump/copy/importsWaiting";
import { Inbox } from "@flump/icons/web";
import { Dialog, IconTile, StatusBadge } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useSavedProfile } from "~/hooks/useUserProfile";
import { useWaitingImports } from "~/hooks/useWaitingImports";
import { isCurrentMenuItem } from "../AppMenu/appMenuEntries";
import { navLabel } from "../buildNavManifest";
import ComingSoonTag from "../ComingSoonTag/ComingSoonTag";
import { IMPORTS_ROUTE } from "../navConfig";
import type { NavRouteItem } from "../navConfig";
import { navPillTile } from "../navPill.styles";
import {
  featureGroupHeading,
  featureGroupList,
  featureTile,
  featureTiles,
} from "./AllFeatures.styles";
import { ALL_FEATURES_ID } from "./allFeaturesId";
import { featureGroups } from "./featureGroups";

export interface AllFeaturesProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where focus goes on close when the grid opened before it could note its opener. */
  returnFocusTo?: () => HTMLElement | null;
}

/**
 * Every page the person can open, as tiles in their areas (owner, 23 December 2026), so any of them
 * is one page load from any other: the top bar's button opens it on wide screens, More on phones. It fills the screen, and is a window of its own on a very large
 * one. The tiles are links, with the current page marked. Focus starts on the current page's tile, as
 * a menu's does on the chosen item, so the pages beside it are the nearest with the keyboard.
 */
export const AllFeatures: FC<AllFeaturesProps> = ({ open, onOpenChange, returnFocusTo }) => {
  const { t } = useTranslation();
  const profile = useSavedProfile();
  const features = useRolloutFeatures();
  const { pathname } = useLocation();
  const waitingImports = useWaitingImports();
  const groups = featureGroups(profile.enabledPages ?? [], { features, country: profile.country });
  const tile = (page: NavRouteItem, name: string, tag: ReactNode) => {
    const current = isCurrentMenuItem(page, pathname);
    return (
      <li key={page.key}>
        <Link
          aria-current={current ? "page" : undefined}
          className={cx(featureTile(), navPillTile({ current }))}
          to={page.route ?? "/"}
          onClick={() => onOpenChange(false)}
        >
          {page.icon && <IconTile icon={page.icon} size={40} tone="teal" />}
          {name}
          {tag}
        </Link>
      </li>
    );
  };
  return (
    <Dialog
      id={ALL_FEATURES_ID}
      initialFocus={() => document.querySelector<HTMLElement>("#all-features [aria-current]")}
      open={open}
      returnFocusTo={returnFocusTo}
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
              {group.pages.map((page) =>
                tile(
                  page,
                  navLabel(t, page.label ?? page.key),
                  page.comingSoon && <ComingSoonTag />,
                ),
              )}
              {/* Listed only while one waits, as in the account menu. */}
              {group.key === "yourAccount" && waitingImports > 0
                ? tile(
                    { key: "imports", route: IMPORTS_ROUTE, icon: Inbox },
                    WAITING_IMPORTS.menu,
                    <StatusBadge size="sm" variant="info">
                      {WAITING_IMPORTS.badge(waitingImports)}
                    </StatusBadge>,
                  )
                : null}
            </ul>
          </div>
        ))}
      </div>
    </Dialog>
  );
};
