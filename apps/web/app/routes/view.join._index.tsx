import { createHash } from "node:crypto";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { isBackendStatus } from "~/features/household/household.server";
import { ViewJoin } from "~/features/view-access/components/ViewJoin/ViewJoin";
import { viewInviteCookie } from "~/features/view-access/view-invite-cookie.server";
import { VIEW_JOIN_MARK_FIELD, viewedPath } from "~/features/view-access/viewAccess";
import type { ViewJoinOutcome } from "~/features/view-access/viewAccess";
import { openViewAccess, viewAccessToken } from "~/features/view-access/viewAccess.server";
import { readAccountEmail } from "~/services/account-email.server";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";
import { legalHref, useMarketingOrigin } from "~/utils/legalLinks";
import { SUPPORT_EMAIL } from "~/utils/support";

/** Generic on purpose: the page never says whose link it is. */
export const meta: MetaFunction = () => [{ title: "View only | Flump" }];

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Says which link the page is about, without the token. The form sends it back, so a link opened in
 * another tab meanwhile (which replaces the cookie) is never the one opened.
 */
const markOf = (token: string) => createHash("sha256").update(`view-join:${token}`).digest("hex");

/** Why a link did not open, or a thrown response for anything the page has no words for. */
function outcomeFor(error: unknown): Exclude<ViewJoinOutcome, "ready"> {
  if (isBackendStatus(error, 410, "invite_unusable")) {
    return "unusable";
  }
  if (isBackendStatus(error, 403, "wrong_email")) {
    return "wrongEmail";
  }
  if (isBackendStatus(error, 429)) {
    return "busy";
  }
  if (isBackendStatus(error, 503)) {
    return "unavailable";
  }
  throwRouteError(error);
}

/**
 * Where a view-only link lands once its token is in the cookie (`view.join.$token.tsx`). It opens
 * nothing and asks nobody: whether the link still works is known only once somebody signed in
 * presses the button. Signed out it is shown too, because it says what Flump holds about whoever
 * the link was made for.
 */
export const loader = async (args: LoaderFunctionArgs) => {
  const { request } = args;
  const { user, accessToken } = await getAuthSession(args, { ensureSignedIn: false });
  const token = viewInviteCookie.read(request);
  const signedIn = Boolean(accessToken);
  if (!token) {
    return data(
      { outcome: "unusable" as const, signedIn, email: null, linkMark: "" },
      { headers: NO_STORE },
    );
  }
  const email = accessToken
    ? user?.email || (await readAccountEmail(accessToken, request.signal))
    : null;
  return data(
    { outcome: "ready" as const, signedIn, email, linkMark: markOf(token) },
    { headers: NO_STORE },
  );
};

/** Opening: the link works once, for somebody signed in with the address it was made for. */
export const action = async (args: ActionFunctionArgs) => {
  const { request } = args;
  const accessToken = await viewAccessToken(args);
  const token = viewInviteCookie.read(request);
  const form = await request.formData();
  let id: string;
  if (!token || form.get(VIEW_JOIN_MARK_FIELD) !== markOf(token)) {
    return data({ outcome: "unusable" as const }, { headers: NO_STORE });
  }
  try {
    ({ id } = await openViewAccess(accessToken, token));
  } catch (error) {
    const outcome = outcomeFor(error);
    // Kept for every other outcome: another address, or another try, may still open it.
    const clear = outcome === "unusable" && { "Set-Cookie": viewInviteCookie.clear(request) };
    return data({ outcome }, { headers: { ...NO_STORE, ...clear } });
  }
  return redirect(viewedPath(id), {
    headers: { ...NO_STORE, "Set-Cookie": viewInviteCookie.clear(request) },
  });
};

export default function ViewJoinRoute() {
  const loaded = useLoaderData<typeof loader>();
  const acted = useActionData<typeof action>();
  return (
    <ViewJoin
      {...loaded}
      opening={useNavigation().state !== "idle"}
      outcome={acted?.outcome ?? loaded.outcome}
      privacyHref={legalHref("privacy", useMarketingOrigin())}
      supportEmail={SUPPORT_EMAIL}
    />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
