import { FEATURE_NAME } from "@flump/api-contract";
import { PageBody, PageHeader } from "@repo/ui";
import type { ReactElement } from "react";
import { redirect, useLoaderData } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { CONNECT_AI_ROUTE } from "~/components/navigation/navConfig";
import { apiConfig } from "~/config.server";
import { PlusTag } from "~/features/example/components/PlusTag/PlusTag";
import { exampleShown } from "~/features/example/exampleSession.server";
import { ConnectAiTab } from "~/features/settings/components/ConnectAiTab/ConnectAiTab";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { getAuthSession } from "~/utils/auth.server";
import { getMarketingUrl } from "~/utils/marketingUrl";

export const meta: MetaFunction = () => [{ title: `${FEATURE_NAME.connectAi} | Flump` }];

/** Connect AI on a page of its own for an example, where Settings is closed. */
export const loader = async (args: LoaderFunctionArgs) => {
  const { accessToken } = await getAuthSession(args);
  if (!(await exampleShown(accessToken))) {
    throw redirect(CONNECT_AI_ROUTE);
  }
  return {
    guideUrl: `${getMarketingUrl(args.request.url)}/features/ai-connection#setup`,
    serverUrl: `${apiConfig.publicApiBaseUrl}/mcp`,
  };
};

export default function ConnectAiRoute(): ReactElement {
  const isPlusOpen = useRolloutFeatures()?.includes("plus") === true;
  return (
    <PageBody>
      <PageHeader badge={isPlusOpen ? <PlusTag /> : undefined} title={FEATURE_NAME.connectAi} />
      <ConnectAiTab {...useLoaderData<typeof loader>()} />
    </PageBody>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
