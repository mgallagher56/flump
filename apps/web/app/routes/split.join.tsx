import { SPLIT_JOIN } from "@flump/copy/splitCosts";
import type { ReactElement } from "react";
import type { MetaFunction } from "react-router";
import { useActionData, useLoaderData, useNavigation } from "react-router";
import { FOCUSED_SHELL_HANDLE } from "~/features/onboarding/focusedShell";
import { JoinGroupCard } from "~/features/split-costs/components/JoinGroupCard/JoinGroupCard";
import { joinGroupAction, loadJoinGroup } from "~/features/split-costs/split-link.server";

export const handle = FOCUSED_SHELL_HANDLE;

export const meta: MetaFunction = () => [
  { title: `${SPLIT_JOIN.pageTitle} | Flump` },
  { name: "robots", content: "noindex" },
];

export const loader = loadJoinGroup;
export const action = joinGroupAction;

export default function JoinGroupRoute(): ReactElement {
  const { group, name } = useLoaderData<typeof loader>();
  const answer = useActionData<typeof action>();
  const navigation = useNavigation();
  return (
    <JoinGroupCard
      error={answer?.error ?? null}
      group={group}
      name={name}
      pending={navigation.state !== "idle"}
    />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
