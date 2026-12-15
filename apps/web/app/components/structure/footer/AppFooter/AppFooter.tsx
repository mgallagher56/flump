import { shortCompanyLine } from "@flump/business-details";
import { HomeLogo, SiteFooter } from "@repo/ui";
import type { SiteFooterLink, SiteFooterRenderLink } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { Suspense, useRef, useState } from "react";
import type { FC } from "react";
import { Link as RouterLink } from "react-router";
import { renderFooterLogoLink } from "~/components/navigation/renderHomeLogoLink";
import { LazySendFeedbackDialog } from "~/features/send-feedback/lazySendFeedbackDialog";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { legalHref, useMarketingOrigin } from "~/utils/legalLinks";
import { isFeatureOn } from "~/utils/rollout";
import type { RolloutFeatures } from "~/utils/rollout";
import { appFooterFeedbackButton, appFooterSpacing } from "./AppFooter.styles";

/** "© 2026 Flump Finance Ltd": on the line from 1024px, where it fits after the links. */
export const appFooterLine = shortCompanyLine;

/** The footer entry that opens the "Send feedback" dialog rather than going anywhere. */
const FEEDBACK_LINK_KEY = "feedback";

/**
 * The footer's links, as many as fit on one line at each width (owner ruling: the links stay on
 * the logo's line, never a second line). On phones: Settings, Calculators, Send feedback; Security
 * and Data and export are tabs on Settings. From 768px: all five, as the old footer had them.
 * Privacy and Terms join from 1024px and open the marketing site, the one home of the legal pages;
 * all four legal pages are linked from Settings, "Data and export", at every width.
 */
export const APP_FOOTER_LINKS: Array<SiteFooterLink> = [
  { key: "settings", label: "Settings", href: "/app/settings" },
  { key: "security", label: "Security", href: "/app/settings?tab=security", show: "fromMd" },
  { key: "data", label: "Data and export", href: "/app/settings?tab=data", show: "fromMd" },
  { key: "tools-short", label: "Calculators", href: "/tools", show: "belowMd" },
  { key: "tools", label: "All calculators", href: "/tools", show: "fromMd" },
  // Drawn as a button by the footer below: it opens the "Send feedback" dialog.
  { key: FEEDBACK_LINK_KEY, label: "Send feedback", href: "#send-feedback" },
];

/** The calculator links' keys: left out while the calculators area is not open (rollout flags). */
const CALCULATOR_LINK_KEYS = new Set(["tools-short", "tools"]);

/** The footer links for the areas open to this person. */
export const appFooterLinks = (features: RolloutFeatures): Array<SiteFooterLink> =>
  isFeatureOn(features, "calculators")
    ? APP_FOOTER_LINKS
    : APP_FOOTER_LINKS.filter((link) => !CALCULATOR_LINK_KEYS.has(link.key));

/** Privacy and Terms, on the marketing site, from 1024px (seven links do not fit at 768px). */
export const appFooterLegalLinks = (marketingOrigin: string): Array<SiteFooterLink> => [
  {
    key: "privacy",
    label: "Privacy",
    href: legalHref("privacy", marketingOrigin),
    external: true,
    show: "fromLg",
  },
  {
    key: "terms",
    label: "Terms",
    href: legalHref("terms", marketingOrigin),
    external: true,
    show: "fromLg",
  },
];

/**
 * Signed-in web app footer: one line that marks the bottom of the page, at every width: the logo,
 * the links that fit, and the company name where it fits. The full company line (number and
 * registered office) is in the marketing site's footer and the signed-out pages' footer.
 */
export const AppFooter: FC = () => {
  const marketingOrigin = useMarketingOrigin();
  const features = useRolloutFeatures();
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const feedbackButton = useRef<HTMLButtonElement | null>(null);
  const renderLink: SiteFooterRenderLink = (link, className, children) =>
    link.key === FEEDBACK_LINK_KEY ? (
      <button
        aria-haspopup="dialog"
        className={cx(className, appFooterFeedbackButton())}
        ref={feedbackButton}
        type="button"
        onClick={() => setFeedbackOpen(true)}
      >
        {children}
      </button>
    ) : (
      <RouterLink className={className} to={link.href}>
        {children}
      </RouterLink>
    );
  return (
    <>
      <SiteFooter
        bottom={appFooterLine(new Date().getFullYear())}
        bottomFrom="lg"
        className={appFooterSpacing()}
        links={[...appFooterLinks(features), ...appFooterLegalLinks(marketingOrigin)]}
        linksLabel="Footer"
        logo={<HomeLogo renderLink={renderFooterLogoLink} />}
        renderLink={renderLink}
        variant="compact"
      />
      {feedbackOpen ? (
        <Suspense fallback={null}>
          <LazySendFeedbackDialog
            open
            returnFocusTo={() => feedbackButton.current}
            onClose={() => setFeedbackOpen(false)}
          />
        </Suspense>
      ) : null}
    </>
  );
};
