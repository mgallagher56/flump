import type { ReactElement } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { SetUpStart } from "~/features/ai-set-up/components/SetUpStart/SetUpStart";
import { openAiSetUp } from "~/features/ai-set-up/loadAiSetUp.server";
import { useLeaveSetUp } from "~/features/ai-set-up/useLeaveSetUp";
import { FOCUSED_SHELL_HANDLE } from "~/features/onboarding/focusedShell";

export const handle = FOCUSED_SHELL_HANDLE;

export const meta: MetaFunction = () => [{ title: "Set up | Flump" }];

export const loader = async (args: LoaderFunctionArgs) => {
  const opened = await openAiSetUp(args, { allowsFinished: false });
  return opened instanceof Response ? opened : null;
};

export default function StartRoute(): ReactElement {
  return <SetUpStart exit={useLeaveSetUp()} />;
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
