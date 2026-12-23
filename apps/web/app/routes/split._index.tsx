import { SPLIT_COSTS_PAGE } from "@flump/copy/splitCosts";
import type { ReactElement } from "react";
import type { MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { SignedOutPage } from "~/features/signed-out/components/SignedOutPage/SignedOutPage";
import { SharedGroupGone } from "~/features/split-costs/components/SharedGroupView/SharedGroupGone";
import { SharedGroupView } from "~/features/split-costs/components/SharedGroupView/SharedGroupView";
import { loadSharedGroup } from "~/features/split-costs/split-link.server";

// The group's name stays out of the title: chat apps read it to draw a preview of the link.
export const meta: MetaFunction = () => [
  { title: `${SPLIT_COSTS_PAGE.title} | Flump` },
  { name: "robots", content: "noindex" },
];

export const loader = loadSharedGroup;

/** The page a share link opens. Public, with the site's menu and footer, and it only reads. */
export default function SharedGroupRoute(): ReactElement {
  const { shared } = useLoaderData<typeof loader>();
  return (
    <SignedOutPage storeBadges={shared !== null} width="wide">
      {shared ? <SharedGroupView {...shared} /> : <SharedGroupGone />}
    </SignedOutPage>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
