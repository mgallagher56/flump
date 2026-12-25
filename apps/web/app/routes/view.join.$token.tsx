import { ViewAccessToken } from "@flump/api-contract";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { redirect } from "react-router";
import { viewInviteCookie } from "~/features/view-access/view-invite-cookie.server";
import { VIEW_JOIN_PATH } from "~/features/view-access/viewAccess";
import { isAreaKnownOff } from "~/services/area-open.server";
import { getAuthSession } from "~/utils/auth.server";

// The token is in this URL: the title stays generic and nothing here renders.
export const meta: MetaFunction = () => [{ title: "Flump" }];

/**
 * A view-only link, `/view/join/<token>`. The token moves into a short-lived HttpOnly cookie and the
 * browser goes on to `/view/join` at once, so it leaves the address bar and is never in a Referer,
 * the history or any page. Nothing opens here: that takes a press on the page. While the area is
 * known to be off no cookie is set. When that is not known, as before the terms are agreed, the
 * token is kept, so the person can still open the link once they have agreed.
 */
export const loader = async (args: LoaderFunctionArgs) => {
  const { request, params } = args;
  const session = await getAuthSession(args, { ensureSignedIn: false });
  const off = await isAreaKnownOff("viewAccess", session.accessToken, request.signal);
  const token = ViewAccessToken.safeParse(params.token);
  const cookie =
    !off && token.success
      ? viewInviteCookie.set(token.data, request)
      : viewInviteCookie.clear(request);
  return redirect(VIEW_JOIN_PATH, {
    headers: { "Set-Cookie": cookie, "Cache-Control": "no-store" },
  });
};

export default function ViewJoinTokenRoute() {
  return null;
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
