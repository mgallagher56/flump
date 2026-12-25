import { BusinessInvitationToken } from "@flump/api-contract";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { redirect } from "react-router";
import { BUSINESS_JOIN_PATH } from "~/features/business/business";
import { businessInviteCookie } from "~/features/business/business-invite-cookie.server";
import { isAreaOpen } from "~/services/area-open.server";
import { getAuthSession } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Flump" }];

export const loader = async (args: LoaderFunctionArgs) => {
  const { request, params } = args;
  const session = await getAuthSession(args, { ensureSignedIn: false });
  const open = await isAreaOpen("business", session.accessToken, request.signal);
  const token = BusinessInvitationToken.safeParse(params.token);
  const cookie =
    open && token.success
      ? businessInviteCookie.set(token.data, request)
      : businessInviteCookie.clear(request);
  return redirect(BUSINESS_JOIN_PATH, {
    headers: { "Set-Cookie": cookie, "Cache-Control": "no-store" },
  });
};

export default function BusinessJoinTokenRoute() {
  return null;
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
