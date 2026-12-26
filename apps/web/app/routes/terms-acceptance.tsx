import {
  AcceptTermsResponse,
  PublicFeatureListResponse,
  TermsStatusResponse,
} from "@flump/api-contract";
import { ukDate } from "@flump/business-details";
import { termsScreenWords } from "@flump/copy/terms";
import type { TermsAcceptanceError } from "@flump/copy/terms";
import type { ReactElement } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { TermsAcceptanceScreen } from "~/features/legal/components/TermsAcceptanceScreen/TermsAcceptanceScreen";
import { safeNext } from "~/features/legal/terms";
import { FOCUSED_SHELL_HANDLE } from "~/features/onboarding/focusedShell";
import { offerDataDownload } from "~/features/settings/exportSummary.server";
import { joinNewsAtSignUp } from "~/features/settings/newsEmails.server";
import { saveAdvertAtSignUp } from "~/features/settings/signUpAdvert.server";
import { withoutAdvert } from "~/features/sign-in/advertReturn";
import { backendFetch } from "~/services/backend-client.server";
import { ACCOUNT_ERASED_PATH, BackendError, isAccountErased } from "~/services/backend-error";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";
import { getMarketingUrl } from "~/utils/marketingUrl";

// Terms acceptance: the page the terms gate sends a signed-in person to when the backend answers
// 403 `terms_not_accepted` (first visit after sign-up and the invite, and after a version change),
// and the page a coming change links to. The app navigation would lead only back here, so the
// shell is focused: no header nav, bottom bar or footer.
export const handle = FOCUSED_SHELL_HANDLE;

const NO_STORE = { "Cache-Control": "no-store" } as const;

/**
 * Whether a new person can be offered news by email. From the list of areas on for everyone, as
 * the person's own list needs the terms agreed first. Unread counts as off.
 */
const offersNews = (accessToken: string, signal: AbortSignal): Promise<boolean> =>
  backendFetch("/features/public", { accessToken, schema: PublicFeatureListResponse, signal }).then(
    ({ features }) => features.includes("mailingList"),
    () => false,
  );

export const loader = async (args: LoaderFunctionArgs) => {
  const token = requireAccessToken(await getAuthSession(args, { ensureSignedIn: true }));
  const next = safeNext(args.url.searchParams.get("next"));
  let status: TermsStatusResponse;
  // Read alongside: whether "Download your data" is offered (a brand-new account has nothing).
  const offerDownload = offerDataDownload(token, args.request.signal);
  try {
    status = await backendFetch("/user-profile/terms-acceptance", {
      accessToken: token,
      schema: TermsStatusResponse,
      signal: args.request.signal,
    });
  } catch (error) {
    if (isAccountErased(error)) {
      throw redirect(ACCOUNT_ERASED_PATH);
    }
    throwRouteError(error);
  }
  // Nothing to show: the newest versions are already recorded.
  if (status.agreed) {
    throw redirect(next, { headers: NO_STORE });
  }
  return data(
    {
      status,
      today: ukDate(new Date()),
      next,
      marketingUrl: getMarketingUrl(args.request.url),
      offerDownload: await offerDownload,
      offerNews: status.firstTime && (await offersNews(token, args.request.signal)),
    },
    { headers: NO_STORE },
  );
};

export const action = async (args: ActionFunctionArgs) => {
  const token = requireAccessToken(await getAuthSession(args, { ensureSignedIn: true }));
  const form = await args.request.formData();
  const next = safeNext(form.get("next"));
  const failed = (error: TermsAcceptanceError, status: number) =>
    data({ error }, { status, headers: NO_STORE });
  try {
    await backendFetch("/user-profile/terms-acceptance", {
      accessToken: token,
      method: "POST",
      schema: AcceptTermsResponse,
      body: {
        termsVersion: String(form.get("termsVersion") ?? ""),
        privacyNoticeVersion: String(form.get("privacyNoticeVersion") ?? ""),
      },
      signal: args.request.signal,
    });
  } catch (error) {
    if (isAccountErased(error)) {
      throw redirect(ACCOUNT_ERASED_PATH);
    }
    // The versions shown are no longer the ones to agree to: the loader reloads the current ones.
    if (error instanceof BackendError && error.status === 409) {
      return failed("changed", 409);
    }
    if (error instanceof BackendError) {
      return failed("failed", 502);
    }
    throw error;
  }
  if (form.get("news") === "yes") {
    await joinNewsAtSignUp(token, form.get("newsConsentVersion"), args.request.signal);
  }
  const endCookie = await saveAdvertAtSignUp(token, args.request, next);
  throw redirect(withoutAdvert(next), {
    headers: { ...NO_STORE, ...(endCookie && { "Set-Cookie": endCookie }) },
  });
};

export const meta: MetaFunction = () => [
  { title: "Terms of use | Flump" },
  { name: "robots", content: "noindex" },
];

const TermsAcceptanceRoute = (): ReactElement => {
  const { status, today, next, marketingUrl, offerDownload, offerNews } =
    useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  return (
    <TermsAcceptanceScreen
      status={status}
      words={termsScreenWords(status, today, actionData?.error)}
      marketingOrigin={marketingUrl}
      offerDownload={offerDownload}
      offerNews={offerNews}
      next={next}
      submitting={navigation.state !== "idle" && navigation.formMethod === "POST"}
    />
  );
};

export default TermsAcceptanceRoute;
