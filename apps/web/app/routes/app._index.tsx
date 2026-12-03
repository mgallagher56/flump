import { UserProfileResponse } from "@flump/api-contract";
import type { LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";
import { isDemoMode } from "~/utils/demoData";

export const loader = async (args: LoaderFunctionArgs) => {
  const { user, accessToken } = await getAuthSession(args, { ensureSignedIn: false });
  if (!user) {
    return redirect(isDemoMode(args.request.url) ? "/sandbox" : "/login");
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
    if (profile && profile.onboardingCompleted === false) {
      return redirect("/app/onboarding");
    }
  } catch (error) {
    throwRouteError(error);
  }

  return redirect("/");
};

export default function AppRoute() {
  return null;
}
