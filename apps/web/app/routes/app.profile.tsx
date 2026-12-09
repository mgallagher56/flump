import { UserProfileResponse } from "@flump/api-contract";
import type { ReactElement } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, redirect, useLoaderData } from "react-router";
import { ProfilePage } from "~/features/settings/components/ProfilePage/ProfilePage";
import type { ProfilePageProps } from "~/features/settings/components/ProfilePage/ProfilePage";
import { settingsRedirectForProfileUrl } from "~/features/settings/settings-tabs";
import type { UserProfile } from "~/hooks/useUserProfile";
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

/**
 * The Profile page: facts about you (your details, age and pay, tax basis and Partner mode). The
 * settings tabs this page used to hold moved to `/app/settings`, so an old link such as
 * `/app/profile?tab=security` (bookmarks, emails, the phone app) is sent there with the tab's new
 * name and its other query parameters. `/app/profile#settings-age-and-pay`, the salary links' and
 * the phone app's deep link, carries no tab and stays here.
 */
export const loader = async (args: LoaderFunctionArgs) => {
  const target = settingsRedirectForProfileUrl(new URL(args.request.url));
  if (target) {
    throw redirect(target, 301);
  }
  const session = await getAuthSession(args, { ensureSignedIn: true });
  const { accessToken } = session;
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/user-profile"));
  }
  try {
    const userProfile = (await backendFetch("/user-profile", {
      accessToken,
      signal: args.request.signal,
      schema: UserProfileResponse,
    })) as UserProfile;
    return data({ userProfile, user: signInNames(session.user) });
  } catch (error) {
    throwRouteError(error);
  }
};

const ProfileRoute = (): ReactElement => {
  const { userProfile, user } = useLoaderData<typeof loader>();
  return <ProfilePage initialProfile={userProfile} user={user} />;
};

export default ProfileRoute;

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
