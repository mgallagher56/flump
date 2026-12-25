import { VIEWED } from "@flump/copy/viewAccess";
import type { ReactElement } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, useLoaderData } from "react-router";
import { PLAIN_SHELL_HANDLE } from "~/features/onboarding/focusedShell";
import { ViewedList } from "~/features/view-access/components/ViewedList/ViewedList";
import { useLeaveViewed } from "~/features/view-access/useLeaveViewed";
import {
  leaveAction,
  readViewedList,
  viewAccessToken,
} from "~/features/view-access/viewAccess.server";
import { isAreaOpen } from "~/services/area-open.server";
import { throwRouteError } from "~/services/route-error.server";

/** The page draws its own bar, on a plain background. */
export const handle = PLAIN_SHELL_HANDLE;

export const meta: MetaFunction = () => [{ title: `${VIEWED.everyone} | Flump` }];

/** Everyone who lets the signed-in person look. Read while the area is off too, so they can leave. */
export const loader = async (args: LoaderFunctionArgs) => {
  const accessToken = await viewAccessToken(args);
  try {
    const [{ items }, open] = await Promise.all([
      readViewedList(accessToken, args.request.signal),
      isAreaOpen("viewAccess", accessToken, args.request.signal),
    ]);
    return data({ items, open }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    throwRouteError(error);
  }
};

export const action = async (args: ActionFunctionArgs) => {
  const accessToken = await viewAccessToken(args);
  return leaveAction(accessToken, (await args.request.formData()).get("id"));
};

export default function ViewedListRoute(): ReactElement {
  const { items, open } = useLoaderData<typeof loader>();
  const leave = useLeaveViewed();
  return (
    <ViewedList
      items={items}
      leaveError={leave.error}
      leaving={leave.pending}
      onLeave={leave.leave}
      open={open}
    />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
