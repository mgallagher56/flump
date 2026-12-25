import type { ReactElement } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, redirect, useLoaderData } from "react-router";
import { PLAIN_SHELL_HANDLE } from "~/features/onboarding/focusedShell";
import { ViewedGone } from "~/features/view-access/components/ViewedGone/ViewedGone";
import { ViewedPage } from "~/features/view-access/components/ViewedPage/ViewedPage";
import { useViewAccessWrite, viewAccessBody } from "~/features/view-access/useViewAccessWrite";
import { VIEW_ACCESS_INTENT, VIEW_LIST_PATH } from "~/features/view-access/viewAccess";
import { leaveAction, readViewed, viewAccessToken } from "~/features/view-access/viewAccess.server";

/** The page draws its own bar, on a plain background. */
export const handle = PLAIN_SHELL_HANDLE;

/** Never the person's name: a title is kept in the browser's history. */
export const meta: MetaFunction = () => [{ title: "View only | Flump" }];

/** One person's figures, or a page that says no more than that they can no longer be looked at. */
export const loader = async (args: LoaderFunctionArgs) => {
  const accessToken = await viewAccessToken(args);
  const viewed = await readViewed(accessToken, args.params.id ?? "", args.request.signal);
  return data(
    { viewed },
    { status: viewed === null ? 404 : 200, headers: { "Cache-Control": "no-store" } },
  );
};

/** Leaving goes back to the list, where the person is no longer named. */
export const action = async (args: ActionFunctionArgs) => {
  const accessToken = await viewAccessToken(args);
  const answered = await leaveAction(accessToken, args.params.id);
  return answered.data.ok ? redirect(VIEW_LIST_PATH) : answered;
};

export default function ViewedRoute(): ReactElement {
  const { viewed } = useLoaderData<typeof loader>();
  const leave = useViewAccessWrite();
  if (viewed === null) {
    return <ViewedGone />;
  }
  const { access, currency, figures } = viewed;
  return (
    <ViewedPage
      currency={currency}
      endsOn={access.endsOn}
      figures={figures}
      leaveError={leave.error}
      leaving={leave.pending}
      name={access.name}
      onLeave={() => leave.send(viewAccessBody(VIEW_ACCESS_INTENT.leave, {}))}
      onPrint={() => window.print()}
    />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
