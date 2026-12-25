import { BUSINESS_DETAILS, companyLine, LEGAL_PAGE_LINKS } from "@flump/business-details";
import { STORE_TRADEMARKS } from "@flump/copy/appStores";
import { TAGLINE } from "@flump/copy/brand";
import { MONEY_HELP_TITLE } from "@flump/copy/moneyHelpTitle";
import { SiteFooter, siteFooterLink } from "@repo/ui";
import type { SiteFooterRenderLink } from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";
import { FEATURE_LINKS, FEATURES_INDEX_LINK, MOBILE_APP_LINK } from "../../utils/featureLinks";
import { FIGURES_PAGE } from "../../utils/figuresPage";
import { HELP_LINK } from "../../utils/helpLink";
import { isHelpOpen, isMailingListOpen } from "../../utils/openAreas";
import { mailto } from "../../utils/site";
import { openPages } from "../../utils/switchedPages";
import { getAppUrl } from "../../utils/url";
import {
  footerBottom,
  footerBottomRow,
  footerCompanyLine,
  footerSpacing,
  footerTrademarks,
} from "./Footer.styles";

const renderLink: SiteFooterRenderLink = (link, className, children) => (
  <Link className={className} to={link.href}>
    {children}
  </Link>
);

/** Marketing footer: the shared `SiteFooter` from `@repo/ui` with the marketing site's links. */
export const Footer: FC = () => {
  const appUrl = getAppUrl();
  const currentYear = new Date().getFullYear();

  return (
    <SiteFooter
      blurb={`${TAGLINE}. A UK planner for your monthly picture, housing costs, debts and pension.`}
      bottom={
        <div className={footerBottom()}>
          <div className={footerBottomRow()}>
            <span
              className={footerCompanyLine()}
              data-placeholder={BUSINESS_DETAILS.legalName.isPlaceholder || undefined}
            >
              {companyLine(currentYear)}
            </span>
            <a className={siteFooterLink()} href={mailto(BUSINESS_DETAILS.supportEmail.value)}>
              {BUSINESS_DETAILS.supportEmail.value}
            </a>
          </div>
          {/* The stores' trademark credit for the App Store and Google Play badges, in the small
              print of every page rather than under the badges (owner, 20 Dec 2026). */}
          <p className={footerTrademarks()}>{STORE_TRADEMARKS}</p>
        </div>
      }
      className={footerSpacing()}
      columns={[
        {
          heading: "Product",
          links: [
            ...FEATURE_LINKS.map((feature) => ({
              key: feature.key,
              label: feature.name,
              href: feature.path,
            })),
            ...openPages().map((page) => ({ key: page.path, label: page.name, href: page.path })),
            // After the areas, as in the Features menu (the approved features prototype).
            {
              key: "features",
              label: FEATURES_INDEX_LINK.menuLabel,
              href: FEATURES_INDEX_LINK.path,
            },
            { key: "mobile-app", label: MOBILE_APP_LINK.navLabel, href: MOBILE_APP_LINK.path },
            ...(isHelpOpen()
              ? [{ key: "help-centre", label: HELP_LINK.name, href: HELP_LINK.path }]
              : []),
            { key: "pricing", label: "Pricing", href: "/pricing" },
            // The money guides' one home is the web app, as the calculators' is (feature review, 9 Dec 2026).
            { key: "learn", label: "Money guides", href: `${appUrl}/learn`, external: true },
            { key: "help", label: MONEY_HELP_TITLE, href: `${appUrl}/learn/help`, external: true },
          ],
        },
        {
          heading: "Company",
          links: [
            { key: "security", label: "Security and privacy", href: "/security" },
            { key: "figures", label: FIGURES_PAGE.name, href: FIGURES_PAGE.path },
            { key: "contact", label: "Contact", href: "/contact" },
            ...(isMailingListOpen()
              ? [
                  {
                    key: "news",
                    label: "News by email",
                    href: `${appUrl}/email/news`,
                    external: true,
                  },
                ]
              : []),
            {
              key: "signin",
              label: "Sign in",
              href: `${appUrl}/login`,
              external: true,
            },
          ],
        },
        {
          heading: "Legal",
          links: LEGAL_PAGE_LINKS.map((page) => ({
            key: page.key,
            label: page.label,
            href: page.path,
          })),
        },
      ]}
      renderLink={renderLink}
    />
  );
};
