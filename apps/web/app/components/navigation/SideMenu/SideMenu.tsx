import { Icon, VisuallyHidden } from "@repo/ui";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useExample } from "~/hooks/useExample";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useSpaces } from "~/hooks/useSpaces";
import { useUserProfile } from "~/hooks/useUserProfile";
import { AppMenu } from "../AppMenu/AppMenu";
import { appMenuEntries } from "../AppMenu/appMenuEntries";
import { navLabel } from "../buildNavManifest";
import { RailTooltip } from "../RailTooltip/RailTooltip";
import { sideMenuToggle, sideMenuWhenOpen, sideMenuWhenRail } from "./SideMenu.styles";
import { toggleSideMenuRail } from "./sideMenuRail";
import { sideMenuPanel } from "./SideMenuSlot.styles";

/**
 * The menu tablets keep open beside the page (owner, 23 December 2026), as the iPad app does, so a
 * move between pages takes one press where it took three. It collapses to a narrow strip of icons,
 * each named on hover and focus and to screen readers, remembered on the device. Both states are one set of markup and
 * the styles choose, so the server's page is right before any script runs. Phones have the bottom
 * bar and wide screens the top bar's links, so it shows at neither.
 */
export const SideMenu: FC = () => {
  const { t } = useTranslation();
  const { profile } = useUserProfile();
  const features = useRolloutFeatures();
  const isExample = useExample() !== null;
  const { canSwitch, inBusiness } = useSpaces();
  return (
    <nav aria-label="Main menu" className={sideMenuPanel()} data-side-menu="">
      <RailTooltip label={navLabel(t, "expandMenu")}>
        <button className={sideMenuToggle()} type="button" onClick={toggleSideMenuRail}>
          <span className={sideMenuWhenOpen()}>
            <Icon icon={ChevronLeft} size="sm" />
            {navLabel(t, "collapseMenu")}
          </span>
          <span className={sideMenuWhenRail()}>
            <Icon icon={ChevronRight} size="sm" />
            <VisuallyHidden>{navLabel(t, "expandMenu")}</VisuallyHidden>
          </span>
        </button>
      </RailTooltip>
      <AppMenu
        isExample={isExample}
        entries={appMenuEntries({
          enabledPages: profile.enabledPages || [],
          features,
          country: profile.country,
          isExample,
          business: inBusiness,
          hasBusiness: canSwitch,
        })}
      />
    </nav>
  );
};
