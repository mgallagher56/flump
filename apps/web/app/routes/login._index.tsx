import { configure, getSignInUrl } from "@workos-inc/authkit-react-router";
import type { LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";
import { signInEndFrom } from "~/features/auto-sign-out/signInLimits";
import { isAllowedReturnPath } from "~/features/sign-in/returnPaths";
import { isOwnSignInOn, toSignIn } from "~/features/sign-in/signInSwitch.server";
import { isSplitReturnPath } from "~/features/split-costs/splitCosts";
import { devSessionSetCookie, isDevSessionEnabled } from "~/utils/devSession.server";

export const loader = async ({ request, url: reqUrl }: LoaderFunctionArgs) => {
  // Only the settings "Sign in again" paths and a shared group's are honoured (never an open redirect).
  const requested = reqUrl.searchParams.get("returnTo");
  const returnTo =
    isAllowedReturnPath(requested) || isSplitReturnPath(requested) ? requested : "/app";
  if (isDevSessionEnabled(process.env)) {
    // Test-only: no WorkOS round trip, just the dev session cookie.
    return redirect(returnTo, { headers: { "Set-Cookie": devSessionSetCookie } });
  }
  // Flump's own page, which links back here with `with=workos` for WorkOS's page.
  if (isOwnSignInOn(process.env) && reqUrl.searchParams.get("with") !== "workos") {
    return toSignIn(requested ?? "/app", signInEndFrom(reqUrl.searchParams.get("ended")));
  }
  if (
    process.env.NODE_ENV === "development" &&
    (reqUrl.hostname === "localhost" || reqUrl.hostname === "127.0.0.1")
  ) {
    configure((key: string) => {
      if (key === "WORKOS_REDIRECT_URI") {
        return `${reqUrl.origin}/callback`;
      }
      return process.env[key];
    });
  }
  const { url, headers } = await getSignInUrl(returnTo, request);
  return redirect(url, { headers });
};

export default function LoginIndex() {
  return null;
}
