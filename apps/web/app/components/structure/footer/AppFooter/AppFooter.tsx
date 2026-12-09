import { shortCompanyLine } from "@flump/business-details";
import { HomeLogo, SiteFooter } from "@repo/ui";
import type { SiteFooterLink, SiteFooterRenderLink } from "@repo/ui";
import type { FC } from "react";
import { Link as RouterLink } from "react-router";
import { renderFooterLogoLink } from "~/components/navigation/renderHomeLogoLink";
import { legalHref, useMarketingOrigin } from "~/utils/legalLinks";
import { APP_VERSION, feedbackMailto } from "~/utils/support";
import { appFooterSpacing } from "./AppFooter.styles";

/** "© 2026 Flump Finance Ltd": on the line from 1024px, where it fits after the links. */
export const appFooterLine = shortCompanyLine;

const renderLink: SiteFooterRenderLink = (link, className, children) => (
  <RouterLink className={className} to={link.href}>
    {children}
  </RouterLink>
);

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
  {
    key: "feedback",
    label: "Send feedback",
    href: feedbackMailto("app", APP_VERSION),
    external: true,
  },
];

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
  return (
    <SiteFooter
      bottom={appFooterLine(new Date().getFullYear())}
      bottomFrom="lg"
      className={appFooterSpacing()}
      links={[...APP_FOOTER_LINKS, ...appFooterLegalLinks(marketingOrigin)]}
      linksLabel="Footer"
      logo={<HomeLogo renderLink={renderFooterLogoLink} />}
      renderLink={renderLink}
      variant="compact"
    />
  );
};
