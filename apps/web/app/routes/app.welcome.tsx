import { openSetupPicks, startingPicks, UserProfileResponse } from "@flump/api-contract";
import { data, redirect } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { IntroTour } from "~/features/intro/components/IntroTour/IntroTour";
import { hasSeenIntro, setupRouteFor } from "~/features/intro/introRoutes";
import { useFinishTour } from "~/features/intro/useFinishTour";
import { FOCUSED_SHELL_HANDLE } from "~/features/onboarding/focusedShell";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import type { UserProfile } from "~/hooks/useUserProfile";
import { useUserProfile } from "~/hooks/useUserProfile";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { loadRootFeatures } from "~/services/root-features.server";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";

/** The tour is a focused flow like set-up: no app navigation (UX N9). */
export const handle = FOCUSED_SHELL_HANDLE;

export const meta: MetaFunction = () => [{ title: "Welcome | Flump" }];

/**
 * The tour shows once, before set-up (Marc, 16 Dec 2026). Someone who has finished set-up goes to
 * their dashboard; someone who has seen the tour (skipped or finished) goes on to set-up.
 */
export const loader = async (args: LoaderFunctionArgs) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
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
  if (userProfile.onboardingCompleted) {
    return redirect("/");
  }
  if (hasSeenIntro(userProfile, "tour")) {
    const features = await loadRootFeatures(accessToken, args.request.signal);
    return redirect(setupRouteFor(userProfile, features));
  }
  // Nothing the page needs comes from here: it reads the saved profile from the root loader.
  return data({ ok: true });
};

export default function WelcomeRoute() {
  const features = useRolloutFeatures();
  const { profile } = useUserProfile();
  const { finish, goStraightTo, saving, error } = useFinishTour();
  const offered = openSetupPicks(features, profile?.country);
  return (
    <IntroTour
      error={error}
      features={features}
      initialPicks={startingPicks(profile, offered)}
      offered={offered}
      onFinish={finish}
      onGoStraightTo={goStraightTo}
      saving={saving}
    />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
