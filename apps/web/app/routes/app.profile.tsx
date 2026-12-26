import { UserProfileResponse } from "@flump/api-contract";
import type { ReactElement } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, redirect, useLoaderData } from "react-router";
import { ProfilePage } from "~/features/settings/components/ProfilePage/ProfilePage";
import type { ProfilePageProps } from "~/features/settings/components/ProfilePage/ProfilePage";
import { emailChangeClientAction } from "~/features/settings/emailChange";
import { emailChangeAction } from "~/features/settings/emailChange.server";
import { settingsRedirectForProfileUrl } from "~/features/settings/settings-tabs";
import type { UserProfile } from "~/hooks/useUserProfile";
import { readAccountEmail } from "~/services/account-email.server";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Profile | Flump" }];

const text = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

/**
 * The names the page falls back on when the profile has none: the sign-in user's own, or those in
 * its metadata. The session's user is untyped, so each field is checked here.
 */
const signInNames = (user: unknown): ProfilePageProps["user"] => {
  if (typeof user !== "object" || user === null) {
    return null;
  }
  const meta: unknown = "user_metadata" in user ? user.user_metadata : undefined;
  const hasMeta = typeof meta === "object" && meta !== null;
  return {
    firstName:
      ("firstName" in user ? text(user.firstName) : undefined) ??
      (hasMeta && "first_name" in meta ? text(meta.first_name) : undefined),
    lastName:
      ("lastName" in user ? text(user.lastName) : undefined) ??
      (hasMeta && "last_name" in meta ? text(meta.last_name) : undefined),
  };
};

/** The email in the session's untyped user, or null when it has none. */
const sessionEmail = (user: unknown): string | null =>
  (typeof user === "object" && user !== null && "email" in user
    ? text(user.email)?.trim()
    : undefined) || null;

/**
 * The Profile page: facts about you (your details, age and pay and tax basis) and Security. The
 * settings tabs this page used to hold moved to `/app/settings`, so an old link such as
 * `/app/profile?tab=data` (bookmarks, emails, the phone app) is sent there with the tab's new
 * name and its other query parameters. `/app/profile#settings-age-and-pay`, the salary links' and
 * the phone app's deep link, carries no tab and stays here.
 */
export const loader = async (args: LoaderFunctionArgs) => {
  const session = await getAuthSession(args, { ensureSignedIn: true });
  // Once signed in: signing in comes back to this address, and would lose the target's `#`.
  const target = settingsRedirectForProfileUrl(args.url);
  if (target) {
    throw redirect(target, 301);
  }
  const { accessToken } = session;
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/user-profile"));
  }
  try {
    const [userProfile, email] = await Promise.all([
      backendFetch("/user-profile", {
        accessToken,
        signal: args.request.signal,
        schema: UserProfileResponse,
      }) as Promise<UserProfile>,
      // The session keeps the old address for a while after a change made or answered elsewhere.
      readAccountEmail(accessToken, args.request.signal),
    ]);
    return data({
      userProfile,
      email: email ?? sessionEmail(session.user),
      user: signInNames(session.user),
    });
  } catch (error) {
    throwRouteError(error);
  }
};

export const action = emailChangeAction;
export const clientAction = emailChangeClientAction;

const ProfileRoute = (): ReactElement => {
  const { userProfile, email, user } = useLoaderData<typeof loader>();
  return <ProfilePage email={email} initialProfile={userProfile} user={user} />;
};

export default ProfileRoute;

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
