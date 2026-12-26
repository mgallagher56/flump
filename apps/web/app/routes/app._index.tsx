import { UserProfileResponse } from "@flump/api-contract";
import type { LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";
import { homeRedirectFor } from "~/features/intro/introRoutes";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { loadRootFeatures } from "~/services/root-features.server";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";

export const loader = async (args: LoaderFunctionArgs) => {
  const { user, accessToken, ended } = await getAuthSession(args, { ensureSignedIn: false });
  if (!user) {
    return redirect(ended?.why ? `/login?ended=${ended.why}` : "/login");
  }
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/user-profile"));
  }

  try {
    const profile = await backendFetch("/user-profile", {
      accessToken,
      signal: args.request.signal,
      schema: UserProfileResponse,
    });
    // Set-up is due (not finished, nor left with "Save and exit"): the tour until it is seen, then set-up.
    const setupRoute = await homeRedirectFor(profile, () =>
      loadRootFeatures(accessToken, args.request.signal),
    );
    if (setupRoute) {
      return redirect(setupRoute);
    }
  } catch (error) {
    throwRouteError(error);
  }

  return redirect("/");
};

export default function AppRoute() {
  return null;
}
