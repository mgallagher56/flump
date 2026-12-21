import { PageHeader } from "@repo/ui";
import {
  DebtSnowballCalculator,
  MarginalRateExplorerStandalone,
  MortgageVsIsaCalculator,
  OverdraftCostCalculator,
  Section24Calculator,
  StudentLoanCalculator,
  TaxTrapCalculator,
  ZeroPercentCliffCalculator,
} from "@repo/ui/calculators";
import { getToolEntry, getToolGuide, resolveToolSlug } from "@repo/ui/tools";
import type { ToolSlug } from "@repo/ui/tools";
import { ToolBreadcrumbs } from "@repo/ui/tools/breadcrumbs";
import type { ToolBreadcrumbsRenderLink } from "@repo/ui/tools/breadcrumbs";
import { ToolGuide } from "@repo/ui/tools/guide";
import type { ComponentType, FC } from "react";
import { Link as RouterLink, redirect, useLoaderData } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { SignedOutPage } from "~/features/signed-out/components/SignedOutPage/SignedOutPage";

const renderCrumbLink: ToolBreadcrumbsRenderLink = (href, className, children) => (
  <RouterLink className={className} to={href}>
    {children}
  </RouterLink>
);

/** What every calculator takes on a tool page: no own title, and Join the waitlist as its button. */
interface ToolCalculatorProps {
  embedded: boolean;
  ctaText: string;
  onSaveAndContinue: () => void;
  persistSeed: boolean;
}

/** Which calculator each slug renders. Titles, descriptions and guides come from `@repo/ui/tools`. */
const TOOL_COMPONENTS: Record<ToolSlug, ComponentType<ToolCalculatorProps>> = {
  "uk-debt-snowball-vs-avalanche-calculator": DebtSnowballCalculator,
  "0-percent-balance-transfer-payoff-calculator": ZeroPercentCliffCalculator,
  "overdraft-cost-and-payoff-calculator": OverdraftCostCalculator,
  "mortgage-overpayment-vs-isa-calculator": MortgageVsIsaCalculator,
  "uk-student-loan-overpay-or-invest-calculator": StudentLoanCalculator,
  "uk-pay-rise-take-home-calculator": MarginalRateExplorerStandalone,
  "section-24-landlord-tax-calculator": Section24Calculator,
  "uk-100k-tax-trap-calculator": TaxTrapCalculator,
};

/**
 * The marketing site's one call to action, "Join the waitlist" (owner, 20 Dec 2026: the interactive
 * preview page was dropped). The waitlist is on this app's sign-in page, as the marketing site's
 * button goes.
 */
const TOOL_CTA_TEXT = "Join the waitlist";
const WAITLIST_PATH = "/login";

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => {
  if (!loaderData?.tool) {
    return [{ title: "Calculator not found | Flump" }];
  }
  return [
    { title: `${loaderData.tool.metaTitle} | Flump` },
    { name: "description", content: loaderData.tool.description },
  ];
};

export const loader = async ({ params, url }: LoaderFunctionArgs) => {
  const slug = params.slug || "";
  // Slugs match case-insensitively; a mixed-case link redirects to the lowercase canonical one.
  const canonical = resolveToolSlug(slug.toLowerCase());

  if (!canonical) {
    throw new Response("We cannot find that calculator.", { status: 404 });
  }
  // Older web and marketing slugs move permanently to the shared canonical slug, keeping the
  // query string (campaign and referral parameters).
  if (canonical !== slug) {
    throw redirect(`/tools/${canonical}${url.search}`, 301);
  }

  return { tool: getToolEntry(canonical) };
};

/**
 * One public calculator: breadcrumb, h1, one line, then the tool (embedded, so it does not repeat the
 * title; it carries the page's one notice), then the collapsed guide and FAQ (E16 PR 11). Nothing else sits above the tool.
 */
export const ToolDetailPage: FC = () => {
  const { tool } = useLoaderData<typeof loader>();

  if (!tool) {
    return null;
  }
  const Calculator = TOOL_COMPONENTS[tool.slug];
  const guide = getToolGuide(tool.slug);

  return (
    <SignedOutPage>
      <ToolBreadcrumbs renderLink={renderCrumbLink} title={tool.title} />
      <PageHeader description={tool.description} title={tool.title} />

      <section aria-label="Calculator" data-tool-calculator="">
        <Calculator
          ctaText={TOOL_CTA_TEXT}
          embedded
          persistSeed={false}
          onSaveAndContinue={() => {
            window.location.href = WAITLIST_PATH;
          }}
        />
      </section>

      <ToolGuide faqs={guide.faqs} guideSections={guide.guideSections} />
    </SignedOutPage>
  );
};

export default ToolDetailPage;
