import type { ReactElement } from "react";
import { data, useLoaderData, useSearchParams } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { apiConfig } from "~/config.server";
import { AiSetUpFlow } from "~/features/ai-set-up/components/AiSetUpFlow/AiSetUpFlow";
import { factsOf, loadAiSetUpProgress, openAiSetUp } from "~/features/ai-set-up/loadAiSetUp.server";
import { FOCUSED_SHELL_HANDLE } from "~/features/onboarding/focusedShell";

export const handle = FOCUSED_SHELL_HANDLE;

export const meta: MetaFunction = () => [{ title: "Set up | Flump" }];

export const loader = async (args: LoaderFunctionArgs) => {
  const opened = await openAiSetUp(args, { allowsFinished: true });
  if (opened instanceof Response) {
    return opened;
  }
  return data({
    address: `${apiConfig.publicApiBaseUrl}/mcp`,
    facts: factsOf(opened.profile),
    progress: await loadAiSetUpProgress(args, opened.accessToken),
  });
};

export default function AiSetUpRoute(): ReactElement {
  const { address, facts, progress } = useLoaderData<typeof loader>();
  const [search] = useSearchParams();
  return (
    <AiSetUpFlow address={address} asked={search.get("step")} facts={facts} progress={progress} />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
