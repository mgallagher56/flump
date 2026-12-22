import { PlusInvitationToken } from "@flump/api-contract";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { redirect } from "react-router";
import { plusInviteCookie } from "~/features/plus/plus-invite-cookie.server";
import { PLUS_JOIN_PATH } from "~/features/plus/plusCopy";
import { isPlusForTwoOpen } from "~/features/plus/plusForTwoOpen.server";
import { getAuthSession } from "~/utils/auth.server";

// The token is in this URL: the title stays generic and nothing here renders.
export const meta: MetaFunction = () => [{ title: "Flump" }];

/**
 * A link to somebody's plan for two, `/plus/join/<token>`. The token moves into a short-lived
 * HttpOnly cookie and the browser goes on to `/plus/join` at once, so the token leaves the address
 * bar and is never in a Referer, the history entry or any page the app renders. While the plan for
 * two is closed no cookie is set. Otherwise only the shape is checked here; `/plus/join` asks the
 * backend whether the link can be used.
 */
export const loader = async (args: LoaderFunctionArgs) => {
  const { request, params } = args;
  const session = await getAuthSession(args, { ensureSignedIn: false });
  const open = await isPlusForTwoOpen(session.accessToken, request.signal);
  const token = PlusInvitationToken.safeParse(params.token);
  const cookie =
    open && token.success
      ? plusInviteCookie.set(token.data, request)
      : plusInviteCookie.clear(request);
  return redirect(PLUS_JOIN_PATH, {
    headers: { "Set-Cookie": cookie, "Cache-Control": "no-store" },
  });
};

export default function PlusJoinTokenRoute() {
  return null;
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
