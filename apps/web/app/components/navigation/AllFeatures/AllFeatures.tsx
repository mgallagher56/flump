import { shortCompanyLine } from "@flump/business-details";
import { WAITING_IMPORTS } from "@flump/copy/importsWaiting";
import { EXAMPLE_LEAVE } from "@flump/copy/menuWords";
import { getUkCalendarDateNumbers } from "@flump/format";
import { Inbox } from "@flump/icons/web";
import { Card, Dialog, FlumpLogo, IconTile, OrbImage, SiteFooter, StatusBadge } from "@repo/ui";
import type { OrbTone, SiteFooterLink, SiteFooterRenderLink } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { Suspense, useState } from "react";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router";
import { LeaveExample } from "~/features/example/components/LeaveExample/LeaveExample";
import { PlusTag } from "~/features/example/components/PlusTag/PlusTag";
import { EXAMPLE_PATH } from "~/features/example/examplePaths";
import { LazySendFeedbackDialog } from "~/features/send-feedback/lazySendFeedbackDialog";
import { useExample } from "~/hooks/useExample";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useSpaces } from "~/hooks/useSpaces";
import { useSavedProfile } from "~/hooks/useUserProfile";
import { useWaitingImports } from "~/hooks/useWaitingImports";
import { isCurrentMenuItem } from "../AppMenu/appMenuEntries";
import { navLabel } from "../buildNavManifest";
import ComingSoonTag from "../ComingSoonTag/ComingSoonTag";
import { IMPORTS_ROUTE } from "../navConfig";
import type { NavRouteItem } from "../navConfig";
import { navPillTile } from "../navPill.styles";
import {
  featureBubbles,
  featureFooter,
  featureFooterBrand,
  featureFooterButton,
  featureGroupCard,
  featureGroupHeading,
  featureGroupList,
  featureLead,
  featurePage,
  featureTile,
  featureTiles,
} from "./AllFeatures.styles";
import { ALL_FEATURES_ID } from "./allFeaturesId";
import { tileTone } from "./areaLook";
import { featureGroups } from "./featureGroups";

/** In an example, whose settings and feedback are closed: the way out of it. */
const EXAMPLE_FOOTER_LINKS: Array<SiteFooterLink> = [
  { key: "leave", label: EXAMPLE_LEAVE, href: EXAMPLE_PATH },
];
/** The foot of the grid: what no tile opens. Phones have room for the first two. */
const FOOTER_LINKS: Array<SiteFooterLink> = [
  { key: "security", label: "Security", href: "/app/settings?tab=security" },
  { key: "feedback", label: "Send feedback", href: "#send-feedback" },
  { key: "data", label: "Data and export", href: "/app/settings?tab=data", show: "fromMd" },
];

/** One of each, in the order of their places (`featureBubbles`). */
const BUBBLE_TONES: ReadonlyArray<OrbTone> = ["sky", "violet", "teal", "rose"];

export interface AllFeaturesProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where focus goes on close when the grid opened before it could note its opener. */
  returnFocusTo?: () => HTMLElement | null;
}

/**
 * Every page the person can open, as tiles in their areas (owner, 23 December 2026), so any of them
 * is one page load from any other: the top bar's button opens it on wide screens, More on phones.
 * It fills the screen, and is a window of its own on a very large one. Each area is a card
 * over background bubbles, and a footer closes the grid (owner, 24 December 2026). The tiles are
 * links, with the current page marked. Focus starts on the current page's tile, as a menu's does on
 * the chosen item, so the pages beside it are the nearest with the keyboard.
 */
export const AllFeatures: FC<AllFeaturesProps> = ({ open, onOpenChange, returnFocusTo }) => {
  const { t } = useTranslation();
  const profile = useSavedProfile();
  const features = useRolloutFeatures();
  const isExample = useExample() !== null;
  const { pathname } = useLocation();
  const waitingImports = useWaitingImports();
  const [companyLine] = useState(() => shortCompanyLine(getUkCalendarDateNumbers(new Date())[0]));
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const { canSwitch, inBusiness } = useSpaces();
  const groups = featureGroups(profile.enabledPages ?? [], {
    features,
    country: profile.country,
    business: inBusiness,
    hasBusiness: canSwitch,
    isExample,
  });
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
          {page.icon && <IconTile icon={page.icon} size={40} tone={tileTone(page)} />}
          {name}
          {tag}
        </Link>
      </li>
    );
  };
  const footerLink: SiteFooterRenderLink = (link, className, children) =>
    isExample ? (
      <LeaveExample>
        <button className={cx(className, featureFooterButton())} type="submit">
          {children}
        </button>
      </LeaveExample>
    ) : link.key === "feedback" ? (
      <button
        aria-haspopup="dialog"
        className={cx(className, featureFooterButton())}
        type="button"
        onClick={() => {
          onOpenChange(false);
          setFeedbackOpen(true);
        }}
      >
        {children}
      </button>
    ) : (
      <Link className={className} to={link.href} onClick={() => onOpenChange(false)}>
        {children}
      </Link>
    );
  return (
    <>
      <Dialog
        readOnly
        id={ALL_FEATURES_ID}
        initialFocus={() => document.querySelector<HTMLElement>("#all-features [aria-current]")}
        open={open}
        returnFocusTo={returnFocusTo}
        size="screen"
        title={navLabel(t, "allFeatures")}
        onOpenChange={onOpenChange}
      >
        <div className={featurePage()}>
          <div aria-hidden="true" className={featureBubbles()}>
            {BUBBLE_TONES.map((tone) => (
              <OrbImage emphasis="quiet" key={tone} tone={tone} />
            ))}
          </div>
          <p className={featureLead()}>{navLabel(t, "allFeaturesLead")}</p>
          <div className={featureGroupList()}>
            {groups.map((group) => {
              // Listed only while one waits.
              const withImports = group.key === "yourAccount" && waitingImports > 0;
              const wide = group.pages.length + (withImports ? 1 : 0) > 3;
              return (
                <Card
                  className={featureGroupCard({ wide })}
                  grain="none"
                  key={group.key}
                  padding="md"
                >
                  <h3 className={featureGroupHeading()} id={`all-features-${group.key}`}>
                    {navLabel(t, group.key)}
                  </h3>
                  <ul aria-labelledby={`all-features-${group.key}`} className={featureTiles()}>
                    {group.pages.map((page) =>
                      tile(
                        page,
                        navLabel(t, page.label ?? page.key),
                        page.comingSoon ? <ComingSoonTag /> : page.plusTag ? <PlusTag /> : null,
                      ),
                    )}
                    {withImports
                      ? tile(
                          { key: "imports", route: IMPORTS_ROUTE, icon: Inbox },
                          WAITING_IMPORTS.menu,
                          <StatusBadge size="sm" variant="info">
                            {WAITING_IMPORTS.badge(waitingImports)}
                          </StatusBadge>,
                        )
                      : null}
                  </ul>
                </Card>
              );
            })}
          </div>
          <SiteFooter
            bottom={companyLine}
            bottomFrom="xl"
            className={featureFooter()}
            links={isExample ? EXAMPLE_FOOTER_LINKS : FOOTER_LINKS}
            linksLabel="More links"
            logo={
              <span className={featureFooterBrand()}>
                <FlumpLogo size="sm" />
                Flump
              </span>
            }
            renderLink={footerLink}
            variant="compact"
          />
        </div>
      </Dialog>
      {feedbackOpen ? (
        <Suspense fallback={null}>
          <LazySendFeedbackDialog
            open
            returnFocusTo={returnFocusTo}
            onClose={() => setFeedbackOpen(false)}
          />
        </Suspense>
      ) : null}
    </>
  );
};
