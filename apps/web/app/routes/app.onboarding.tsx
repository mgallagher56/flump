import {
  DEFAULT_ENABLED_PAGES,
  UpdateProfileResponse,
  UserProfileResponse,
} from "@flump/api-contract";
import { data, redirect, useActionData, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { setupRouteFor, WELCOME_ROUTE } from "~/features/intro/introRoutes";
import { OnboardingFlow } from "~/features/onboarding/components/OnboardingFlow/OnboardingFlow";
import { FOCUSED_SHELL_HANDLE } from "~/features/onboarding/focusedShell";
import type { UserProfile } from "~/hooks/useUserProfile";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { ifMatchFromForm, PROFILE_VERSION_FIELD } from "~/services/conflict";
import { actionErrorResponse, throwRouteError } from "~/services/route-error.server";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";
import { isDashboardWidgetKey, stripRetiredKeys } from "~/utils/pageConfig";
import type { AppPageKey, DashboardWidgetKey } from "~/utils/pageConfig";

/** Setup is a focused flow: no app navigation (UX N9). The app shell reads this. */
export const handle = FOCUSED_SHELL_HANDLE;

export const meta: MetaFunction = () => [{ title: "Set up | Flump" }];

export const loader = async (args: LoaderFunctionArgs) => {
  const { user, accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/user-profile"));
  }
  let userProfile: UserProfile;
  try {
    userProfile = await backendFetch("/user-profile", {
      schema: UserProfileResponse,
      accessToken,
      signal: args.request.signal,
    });
  } catch (error) {
    throwRouteError(error);
  }
  // Setup is done once. Someone who has finished it (an old tab, a bookmark, the back button)
  // goes to their dashboard rather than a blank setup that would save over their details.
  if (userProfile.onboardingCompleted) {
    return redirect("/");
  }
  // The intro's tour comes first, once (skipped or finished, it is saved in `introsSeen`).
  if (setupRouteFor(userProfile) === WELCOME_ROUTE) {
    return redirect(WELCOME_ROUTE);
  }
  // The access token stays on the server: browser calls go through the same-origin /api proxy.
  return data({ userProfile, user });
};

export const action = async (args: ActionFunctionArgs) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  const token = requireAccessToken({ accessToken });
  const formData = await args.request.formData();
  const rawEnabledPages = formData.get("enabledPages");
  const enabledPages: Array<AppPageKey> = rawEnabledPages
    ? stripRetiredKeys<AppPageKey>(JSON.parse(rawEnabledPages as string))
    : [...DEFAULT_ENABLED_PAGES];

  const dashboardWidgets: Array<DashboardWidgetKey> = enabledPages.filter(isDashboardWidgetKey);
  // No dashboardWidgetOrder: the section order is the user's own, set on the dashboard.

  try {
    await backendFetch("/user-profile", {
      schema: UpdateProfileResponse,
      accessToken: token,
      method: "PATCH",
      ifMatch: ifMatchFromForm(formData, PROFILE_VERSION_FIELD),
      body: {
        enabledPages,
        dashboardWidgets,
        onboardingCompleted: true,
      },
    });
  } catch (error) {
    // Redirecting home after a failed save would bounce straight back here: surface the error.
    return actionErrorResponse(error);
  }

  return redirect("/");
};

export default function OnboardingRoute() {
  const actionData = useActionData<typeof action>();
  const loaderData = useLoaderData<typeof loader>();
  const actionError =
    actionData && "success" in actionData && actionData.success === false ? actionData.error : null;
  return (
    <OnboardingFlow actionError={actionError} savedProfile={loaderData?.userProfile ?? null} />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
