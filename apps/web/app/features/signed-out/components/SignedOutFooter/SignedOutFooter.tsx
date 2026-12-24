import { companyLine } from "@flump/business-details";
import { STORE_TRADEMARKS } from "@flump/copy/appStores";
import { MONEY_HELP_TITLE } from "@flump/copy/moneyHelpTitle";
import { SiteFooter } from "@repo/ui";
import type { SiteFooterRenderLink } from "@repo/ui";
import type { FC } from "react";
import { Link as RouterLink } from "react-router";
import { legalFooterLinks, useMarketingOrigin } from "~/utils/legalLinks";
import { APP_VERSION, feedbackMailto } from "~/utils/support";
import { footerBottom, footerTrademarks } from "./SignedOutFooter.styles";

const renderLink: SiteFooterRenderLink = (link, className, children) => (
  <RouterLink className={className} to={link.href}>
    {children}
  </RouterLink>
);

export interface SignedOutFooterProps {
  /** Puts the footer on the page's column. */
  className?: string;
  /** Adds the stores' trademark credit, for a page that shows their badges. */
  storeBadges?: boolean;
}

/**
 * Footer for the public calculator and money guide pages: the shared `SiteFooter` with the app's links. One "All
 * calculators" link and no per-tool links, the same rule as the marketing footer.
 */
export const SignedOutFooter: FC<SignedOutFooterProps> = ({ className, storeBadges = false }) => {
  const marketingOrigin = useMarketingOrigin();
  const company = companyLine(new Date().getFullYear());
  return (
    <SiteFooter
      blurb="Money guides and UK calculators for debt, mortgages, student loans and tax."
      bottom={
        storeBadges ? (
          <div className={footerBottom()}>
            <span>{company}</span>
            <p className={footerTrademarks()}>{STORE_TRADEMARKS}</p>
          </div>
        ) : (
          company
        )
      }
      className={className}
      columns={[
        {
          heading: "Calculators and guides",
          links: [
            { key: "all", label: "All calculators", href: "/tools" },
            { key: "learn", label: "Money guides", href: "/learn" },
            { key: "help", label: MONEY_HELP_TITLE, href: "/learn/help" },
          ],
        },
        {
          heading: "Account and support",
          links: [
            { key: "signup", label: "Sign up", href: "/signup" },
            { key: "signin", label: "Sign in", href: "/login" },
            {
              key: "feedback",
              label: "Send feedback",
              href: feedbackMailto("tools", APP_VERSION),
              external: true,
            },
          ],
        },
        { heading: "Legal", links: legalFooterLinks(marketingOrigin) },
      ]}
      renderLink={renderLink}
    />
  );
};
