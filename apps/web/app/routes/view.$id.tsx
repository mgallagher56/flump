import { getUkCalendarDate } from "@flump/format";
import type { ReactElement } from "react";
import type {
  ActionFunctionArgs,
  LoaderFunctionArgs,
  MetaFunction,
  ShouldRevalidateFunction,
} from "react-router";
import { data, useLoaderData, useNavigate } from "react-router";
import { PLAIN_SHELL_HANDLE } from "~/features/onboarding/focusedShell";
import { ViewedGone } from "~/features/view-access/components/ViewedGone/ViewedGone";
import { ViewedPage } from "~/features/view-access/components/ViewedPage/ViewedPage";
import { useLeaveViewed } from "~/features/view-access/useLeaveViewed";
import { VIEW_LIST_PATH } from "~/features/view-access/viewAccess";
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
    { viewed, figuresOn: getUkCalendarDate(new Date()) },
    { status: viewed === null ? 404 : 200, headers: { "Cache-Control": "no-store" } },
  );
};

export const action = async (args: ActionFunctionArgs) =>
  leaveAction(await viewAccessToken(args), args.params.id);

/** Leaving goes on to the list. Read again first, this page would say it can no longer be seen. */
export const shouldRevalidate: ShouldRevalidateFunction = ({
  formMethod,
  defaultShouldRevalidate,
}) => (formMethod === undefined ? defaultShouldRevalidate : false);

export default function ViewedRoute(): ReactElement {
  const { viewed, figuresOn } = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const leave = useLeaveViewed(() => void navigate(VIEW_LIST_PATH, { replace: true }));
  if (viewed === null) {
    return <ViewedGone />;
  }
  const { access, currency, figures } = viewed;
  return (
    <ViewedPage
      currency={currency}
      endsOn={access.endsOn}
      figures={figures}
      figuresOn={figuresOn}
      leaveError={leave.error}
      leaving={leave.pending}
      name={access.name}
      onLeave={() => leave.leave(access)}
      onPrint={() => window.print()}
    />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
