import { PageHeader } from "@repo/ui";
import {
  ChildBenefitCalculator,
  ChildcareCostCalculator,
  DebtSnowballCalculator,
  MarginalRateExplorerStandalone,
  MortgageVsIsaCalculator,
  OverdraftCostCalculator,
  Section24Calculator,
  SplitBillCalculator,
  StudentLoanCalculator,
  StudentLoanPensionCalculator,
  TaxTrapCalculator,
  ZeroPercentCliffCalculator,
} from "@repo/ui/calculators";
import { getToolEntry, getToolGuide, resolveToolSlug } from "@repo/ui/tools";
import type { ToolSlug } from "@repo/ui/tools";
import { ToolBreadcrumbs } from "@repo/ui/tools/breadcrumbs";
import type { ToolBreadcrumbsRenderLink } from "@repo/ui/tools/breadcrumbs";
import { ToolGuide } from "@repo/ui/tools/guide";
import type { ComponentType, FC } from "react";
import { Link as RouterLink, redirect, useLoaderData, useNavigate } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { isQuickActionAvailable } from "~/components/navigation/quickActions";
import { openBudgetWithChildcare } from "~/features/budget/childcareHandOver";
import { loadHouseholdHigherIncome } from "~/features/household/household.server";
import { SignedOutPage } from "~/features/signed-out/components/SignedOutPage/SignedOutPage";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useRootUser } from "~/hooks/useRootUser";
import { useUkRules } from "~/hooks/useUkRules";
import { useSavedProfile } from "~/hooks/useUserProfile";
import { getAuthSession } from "~/utils/auth.server";

const renderCrumbLink: ToolBreadcrumbsRenderLink = (href, className, children) => (
  <RouterLink className={className} to={href}>
    {children}
  </RouterLink>
);

/**
 * What every calculator takes on a tool page: no own title, and Join the waitlist as its button.
 * Someone signed in is past the waitlist, so they get no button (`null`).
 */
interface ToolCalculatorProps {
  embedded: boolean;
  ctaText: string | null;
  onSaveAndContinue: () => void;
  persistSeed: boolean;
  /** The pay rise calculator only, signed in: the household's Child Benefit answer (E34 C6). */
  householdHigherIncome?: "you" | "other" | "equal";
  /** The childcare calculator only, signed in with Budget open: fills in a budget entry to save. */
  onAddToBudget?: (monthly: number) => void;
}

/** The one tool that reads the signed-in household's Child Benefit answer (E34 C6). */
const PAY_RISE_SLUG: ToolSlug = "uk-pay-rise-take-home-calculator";

/** The one tool whose figure can go in the budget. */
const CHILDCARE_SLUG: ToolSlug = "childcare-cost-calculator";

/** Which calculator each slug renders. Titles, descriptions and guides come from `@repo/ui/tools`. */
const TOOL_COMPONENTS: Record<ToolSlug, ComponentType<ToolCalculatorProps>> = {
  "uk-debt-snowball-vs-avalanche-calculator": DebtSnowballCalculator,
  "0-percent-balance-transfer-payoff-calculator": ZeroPercentCliffCalculator,
  "overdraft-cost-and-payoff-calculator": OverdraftCostCalculator,
  "split-a-bill-calculator": SplitBillCalculator,
  "childcare-cost-calculator": ChildcareCostCalculator,
  "child-benefit-calculator": ChildBenefitCalculator,
  "mortgage-overpayment-vs-isa-calculator": MortgageVsIsaCalculator,
  "uk-student-loan-overpay-or-invest-calculator": StudentLoanCalculator,
  "student-loan-or-pension-calculator": StudentLoanPensionCalculator,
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

export const loader = async (args: LoaderFunctionArgs) => {
  const { params, url } = args;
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

  const tool = getToolEntry(canonical);
  if (canonical !== PAY_RISE_SLUG) {
    return { tool };
  }
  // Signed in, the pay rise calculator can say whose income the Child Benefit charge falls on.
  // The session is read without redirecting (the same single-flight read as the root loader), and
  // the household is asked only with a token. No answer leaves the data exactly as signed out.
  // Every response here is already `no-store` (`applyCachePolicy` in `security/headers.server.ts`),
  // so a personal render is never cached.
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: false });
  const householdHigherIncome = accessToken
    ? await loadHouseholdHigherIncome(accessToken, args.request.signal)
    : null;
  return householdHigherIncome === null ? { tool } : { tool, householdHigherIncome };
};

/**
 * One public calculator: breadcrumb, h1, one line, then the tool (embedded, so it does not repeat the
 * title; it carries the page's one notice), then the collapsed guide and FAQ (E16 PR 11). Nothing else sits above the tool.
 */
export const ToolDetailPage: FC = () => {
  const loaderData = useLoaderData<typeof loader>();
  const { tool } = loaderData;
  const navigate = useNavigate();
  const signedIn = Boolean(useRootUser());
  // Budget is open to this person and not switched off, as for the "Add an expense" quick action.
  const { enabledPages } = useSavedProfile();
  const features = useRolloutFeatures();
  const canAddExpense = isQuickActionAvailable(enabledPages, "addExpense", { features });
  // The rules and the pounds are the UK's, so a budget kept in another country is not offered it.
  const ukRules = useUkRules();

  if (!tool) {
    return null;
  }
  const Calculator = TOOL_COMPONENTS[tool.slug];
  const guide = getToolGuide(tool.slug);
  const household =
    "householdHigherIncome" in loaderData
      ? { householdHigherIncome: loaderData.householdHigherIncome }
      : {};
  const budget =
    tool.slug === CHILDCARE_SLUG && signedIn && canAddExpense && ukRules
      ? { onAddToBudget: (monthly: number) => openBudgetWithChildcare(navigate, monthly) }
      : {};

  return (
    <SignedOutPage>
      <ToolBreadcrumbs renderLink={renderCrumbLink} title={tool.title} />
      <PageHeader description={tool.description} title={tool.title} />

      <section aria-label="Calculator" data-tool-calculator="">
        <Calculator
          ctaText={signedIn ? null : TOOL_CTA_TEXT}
          embedded
          persistSeed={false}
          {...household}
          {...budget}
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
