import { PageHeader } from "@repo/ui";
import { getLearnGuide, isLearnSlug } from "@repo/ui/learn";
import type { LearnGuideEntry } from "@repo/ui/learn";
import { LearnGuide } from "@repo/ui/learn/guide";
import type { LearnGuideRenderLink } from "@repo/ui/learn/guide";
import { ToolBreadcrumbs } from "@repo/ui/tools/breadcrumbs";
import type { ToolBreadcrumbsRenderLink } from "@repo/ui/tools/breadcrumbs";
import { useEffect } from "react";
import type { FC } from "react";
import { Link as RouterLink, redirect, useLoaderData } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { SignedOutPage } from "~/features/signed-out/components/SignedOutPage/SignedOutPage";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { trackAppEvent } from "~/services/analytics";
import { isFeatureOn } from "~/utils/rollout";

const renderLink: ToolBreadcrumbsRenderLink & LearnGuideRenderLink = (
  href,
  className,
  children,
) => (
  <RouterLink className={className} to={href}>
    {children}
  </RouterLink>
);

/** The page's title and description, or the not-found title when there is no guide. */
export const guideMeta = (guide: LearnGuideEntry | undefined) =>
  guide
    ? [{ title: `${guide.title} | Flump` }, { name: "description", content: guide.description }]
    : [{ title: "Guide not found | Flump" }];

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => guideMeta(loaderData?.guide);

export const loader = ({ params, url }: LoaderFunctionArgs) => {
  const slug = params.slug || "";
  const lower = slug.toLowerCase();
  if (!isLearnSlug(lower)) {
    throw new Response("We cannot find that guide.", { status: 404 });
  }
  // A mixed-case link moves permanently to the lowercase one, keeping the query string.
  if (lower !== slug) {
    throw redirect(`/learn/${lower}${url.search}`, 301);
  }
  return { guide: getLearnGuide(lower) };
};

/** One money guide: back to all guides, h1 and one line, then the guide itself. */
export const LearnGuidePage: FC = () => {
  const { guide } = useLoaderData<typeof loader>();
  // Counting visits: which guide was opened (its fixed slug only).
  useEffect(() => {
    trackAppEvent({ name: "learn-open", data: { guide: guide.slug } });
  }, [guide.slug]);
  // A calculator link would land on "Coming soon" while that area is not open to this person.
  const showCalculators = isFeatureOn(useRolloutFeatures(), "calculators");
  return (
    <SignedOutPage width="reading">
      <ToolBreadcrumbs
        backLabel="All guides"
        href="/learn"
        renderLink={renderLink}
        title={guide.title}
      />
      <PageHeader description={guide.description} title={guide.title} />
      <LearnGuide guide={guide} renderLink={renderLink} showCalculators={showCalculators} />
    </SignedOutPage>
  );
};

export default LearnGuidePage;
