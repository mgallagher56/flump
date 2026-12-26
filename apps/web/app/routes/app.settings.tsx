import {
  AccountListResponse,
  BetaAdminStatusResponse,
  UserProfileResponse,
} from "@flump/api-contract";
import { netWorthChoicesAvailable, splitClosedAccounts } from "@flump/finance-engine";
import type { NetWorthChoicesAvailable } from "@flump/finance-engine";
import type { ReactElement } from "react";
import type {
  ActionFunctionArgs,
  LoaderFunctionArgs,
  MetaFunction,
  ShouldRevalidateFunction,
} from "react-router";
import { data, useLoaderData } from "react-router";
import { apiConfig } from "~/config.server";
import { isHouseholdIntent } from "~/features/household/household";
import { householdAction, loadHouseholdSettings } from "~/features/household/household.server";
import { ADMIN_PLUS_INTENT } from "~/features/plus/adminPlus";
import { adminPlusAction, readAdminPlusEnabled } from "~/features/plus/adminPlus.server";
import { readEntitlements } from "~/features/plus/plus.server";
import { isPlusSharingIntent } from "~/features/plus/plusSharing";
import { plusSharingAction, readPlusSharing } from "~/features/plus/plusSharing.server";
import { DELETE_ACCOUNT_INTENT } from "~/features/settings/account";
import { deleteAccountAction } from "~/features/settings/account.server";
import { CHECK_IN_REMINDERS_INTENT } from "~/features/settings/checkInReminders";
import {
  checkInRemindersAction,
  readCheckInReminders,
} from "~/features/settings/checkInReminders.server";
import { SettingsPage } from "~/features/settings/components/SettingsPage/SettingsPage";
import { LEGAL_NOTICES_INTENT } from "~/features/settings/legalNotices";
import { legalNoticesAction } from "~/features/settings/legalNotices.server";
import { NEWS_EMAILS_INTENT } from "~/features/settings/newsEmails";
import { newsEmailsAction, readNewsEmails } from "~/features/settings/newsEmails.server";
import { parseSettingsTab } from "~/features/settings/settings-tabs";
import { SIGN_UP_ADVERT_INTENT } from "~/features/settings/signUpAdvert";
import {
  readAdvertReport,
  readSignUpAdvert,
  signUpAdvertAction,
} from "~/features/settings/signUpAdvert.server";
import { VIEW_ACCESS_INTENT } from "~/features/view-access/viewAccess";
import { readViewAccessState, stopAction } from "~/features/view-access/viewAccess.server";
import type { UserProfile } from "~/hooks/useUserProfile";
import { readAccountEmail } from "~/services/account-email.server";
import { backendFetch, backendFetchAll } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { loadRootFeatures } from "~/services/root-features.server";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";
import { getMarketingUrl } from "~/utils/marketingUrl";
import { isFeatureOn } from "~/utils/rollout";

export const meta: MetaFunction = () => [{ title: "Settings | Flump" }];

export const loader = async (args: LoaderFunctionArgs) => {
  const { user, accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/user-profile"));
  }
  const hasSessionEmail = typeof user?.email === "string" && user.email.trim().length > 0;
  try {
    // Admins (BETA_ADMIN_USER_IDS) get a link to the invites page; anyone else gets a 404.
    const isBetaAdminRead = backendFetch("/beta/admin", {
      accessToken,
      signal: args.request.signal,
      schema: BetaAdminStatusResponse,
    }).then(
      (): boolean => true,
      (): boolean => false,
    );
    // The root loader's flags, kept for 30 seconds. The phone app opens Security here marked
    // `app=1`, and then nothing about Plus is read or shown: its own store sells Plus, and both
    // stores refuse a link that leads to another way to pay.
    const fromPhoneApp = args.url.searchParams.get("app") === "1";
    const plusOnRead = fromPhoneApp
      ? Promise.resolve(false)
      : loadRootFeatures(accessToken, args.request.signal).then((features) =>
          isFeatureOn(features, "plus"),
        );
    // The accounts decide which net worth choices are offered and list the person's own accounts
    // in Settings -> Household -> "What I share". If they cannot be read the page still loads.
    const ownAccountsRead = backendFetchAll("/accounts", {
      accessToken,
      signal: args.request.signal,
      schema: AccountListResponse,
    }).then(
      (accounts) => splitClosedAccounts(accounts).open,
      (): null => null,
    );
    const [
      userProfile,
      accountEmail,
      netWorthChoices,
      isBetaAdmin,
      household,
      plan,
      adminPlus,
      checkInReminders,
      newsEmails,
      plusSharing,
      viewAccess,
      signUpAdvert,
      advertReport,
    ] = await Promise.all([
      backendFetch("/user-profile", {
        accessToken,
        signal: args.request.signal,
        schema: UserProfileResponse,
      }) as Promise<UserProfile>,
      // Resolves the sign-in email server-side from WorkOS only when the AuthKit session lacks one.
      // Any failure (including 404 from an older backend) gives null so Settings still renders.
      hasSessionEmail
        ? Promise.resolve<string | null>(null)
        : readAccountEmail(accessToken, args.request.signal),
      ownAccountsRead.then((accounts): NetWorthChoicesAvailable | null =>
        accounts ? netWorthChoicesAvailable(accounts) : null,
      ),
      isBetaAdminRead,
      // Households (E34 C3 and C4): the tab exists only when the backend answers. With its switch
      // off it answers 404, and any failure counts the same: null, no tab (fail closed).
      ownAccountsRead.then((accounts) =>
        loadHouseholdSettings(accessToken, args.request.signal, accounts),
      ),
      // Flump Plus (rollout area `plus`): the plan section's entitlement, read only while the area
      // is on. Undefined: no section. Null: the section says the plan could not be loaded.
      plusOnRead.then((plusOn) =>
        plusOn
          ? readEntitlements(accessToken, args.request.signal).catch((): null => null)
          : undefined,
      ),
      // The admin Plus switch state (whether the caller's own manual grant exists), read only for
      // an admin while the area is on. Null: no switch.
      Promise.all([isBetaAdminRead, plusOnRead]).then(([admin, plusOn]) =>
        admin && plusOn ? readAdminPlusEnabled(accessToken, args.request.signal) : null,
      ),
      // The reminder email switch: shown only while the server can send. Any failure: null, no
      // switch.
      readCheckInReminders(accessToken, args.request.signal),
      // News and offers by email: shown to someone who can join or already has. Any failure: null.
      readNewsEmails(accessToken, args.request.signal),
      // A plan for two, read whenever `plus` is on whatever `plusForTwo` says: somebody on one can
      // always see it and leave.
      plusOnRead.then((plusOn) =>
        plusOn
          ? readPlusSharing(accessToken, args.request.signal).catch((): null => null)
          : undefined,
      ),
      // Who can look at the person's finances, read whatever `viewAccess` says: somebody who gave
      // access can always see it and stop it.
      readViewAccessState(accessToken, args.request.signal),
      // The advert that brought them, for "Privacy choices". Any failure: null, nothing shows.
      readSignUpAdvert(accessToken, args.request.signal),
      // What each advert brought, for an admin. Undefined: no section. Null: could not be read.
      isBetaAdminRead.then((admin) =>
        admin ? readAdvertReport(accessToken, args.request.signal) : undefined,
      ),
    ]);
    // Chosen here so the first HTML already shows the tab `?tab=` names; unknown names, and a
    // Plan or Household tab that is not there, open General.
    const initialTab =
      parseSettingsTab(args.url.search, {
        householdAvailable: household !== null,
        planAvailable: plan !== undefined,
      }) ?? "general";
    return data({
      userProfile,
      accountEmail,
      initialTab,
      netWorthChoices,
      isBetaAdmin,
      household,
      plan,
      adminPlus,
      checkInReminders,
      newsEmails,
      plusSharing,
      viewAccess,
      signUpAdvert,
      advertReport,
      user,
      aiGuideUrl: `${getMarketingUrl(args.request.url)}/features/ai-connection#setup`,
      mcpServerUrl: `${apiConfig.publicApiBaseUrl}/mcp`,
    });
  } catch (error) {
    throwRouteError(error);
  }
};

export const action = async (args: ActionFunctionArgs) => {
  const formData = await args.request.formData();
  const intent = formData.get("intent");
  if (intent === DELETE_ACCOUNT_INTENT) {
    return deleteAccountAction(args, formData);
  }
  if (isHouseholdIntent(intent)) {
    const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
    if (!accessToken) {
      throwRouteError(new BackendError("unauthorised", "/household"));
    }
    return householdAction(args.request, accessToken, intent, formData);
  }
  if (isPlusSharingIntent(intent)) {
    const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
    if (!accessToken) {
      throwRouteError(new BackendError("unauthorised", "/plus-sharing"));
    }
    return plusSharingAction(args.request, accessToken, intent);
  }
  if (intent === VIEW_ACCESS_INTENT.stop) {
    const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
    if (!accessToken) {
      throwRouteError(new BackendError("unauthorised", "/view-access"));
    }
    return stopAction(accessToken, formData.get("id"));
  }
  if (intent === ADMIN_PLUS_INTENT) {
    const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
    if (!accessToken) {
      throwRouteError(new BackendError("unauthorised", "/beta/admin/plus"));
    }
    return adminPlusAction(accessToken, formData);
  }
  if (intent === LEGAL_NOTICES_INTENT) {
    const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
    if (!accessToken) {
      throwRouteError(new BackendError("unauthorised", "/beta/admin/legal-notices"));
    }
    return legalNoticesAction(accessToken, formData);
  }
  if (intent === CHECK_IN_REMINDERS_INTENT) {
    const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
    if (!accessToken) {
      throwRouteError(new BackendError("unauthorised", "/check-in-reminders"));
    }
    return checkInRemindersAction(accessToken, formData);
  }
  if (intent === NEWS_EMAILS_INTENT) {
    const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
    if (!accessToken) {
      throwRouteError(new BackendError("unauthorised", "/news-emails"));
    }
    return newsEmailsAction(accessToken, formData);
  }
  if (intent === SIGN_UP_ADVERT_INTENT) {
    const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
    if (!accessToken) {
      throwRouteError(new BackendError("unauthorised", "/advert"));
    }
    return signUpAdvertAction(accessToken);
  }
  return data({ outcome: "failed" as const }, { status: 400 });
};

// After an account deletion attempt the profile may be gone: reloading it would swap the settings
// page for an error while the dialog is still reporting the outcome.
export const shouldRevalidate: ShouldRevalidateFunction = ({ formData, defaultShouldRevalidate }) =>
  formData?.get("intent") === DELETE_ACCOUNT_INTENT ? false : defaultShouldRevalidate;

const SettingsRoute = (): ReactElement => {
  const {
    userProfile,
    accountEmail,
    user,
    aiGuideUrl,
    mcpServerUrl,
    netWorthChoices,
    isBetaAdmin,
    household,
    initialTab,
    plan,
    adminPlus,
    checkInReminders,
    newsEmails,
    plusSharing,
    viewAccess,
    signUpAdvert,
    advertReport,
  } = useLoaderData<typeof loader>();

  return (
    <SettingsPage
      accountEmail={accountEmail}
      aiGuideUrl={aiGuideUrl}
      initialProfile={userProfile}
      mcpServerUrl={mcpServerUrl}
      household={household}
      initialTab={initialTab}
      plan={plan}
      plusSharing={plusSharing}
      adminPlusEnabled={adminPlus}
      isBetaAdmin={isBetaAdmin}
      netWorthChoices={netWorthChoices}
      checkInReminders={checkInReminders}
      newsEmails={newsEmails}
      viewAccess={viewAccess}
      signUpAdvert={signUpAdvert}
      {...(advertReport !== undefined && { advertReport })}
      user={user}
    />
  );
};

export default SettingsRoute;

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
