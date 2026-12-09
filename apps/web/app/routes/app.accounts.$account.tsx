import {
  AccountGoalResponse,
  AccountListResponse,
  AccountResponse,
  DeleteAccountGoalResponse,
  DeleteAccountResponse,
  UpdateAccountResponse,
  UserProfileResponse,
} from "@flump/api-contract";
import { accountRequestFrom, netWorthBasisFromProfile } from "@flump/finance-engine";
import type { ReactElement } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, redirect } from "react-router";
import AccountDetailContainer from "~/containers/accounts/accountDetailContainer/AccountDetailContainer";
import { backendFetch, backendFetchAll } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { ifMatchFromForm, revalidateOnConflict } from "~/services/conflict";
import { actionErrorResponse, throwRouteError } from "~/services/route-error.server";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";

export const shouldRevalidate = revalidateOnConflict;

export const action = async (args: ActionFunctionArgs) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  const token = requireAccessToken({ accessToken });
  const formData = await args.request.formData();
  const intent = formData.get("intent");
  const accountId = encodeURIComponent(
    String(formData.get("accountId") || args.params.account || ""),
  );

  try {
    if (intent === "update") {
      const request = accountRequestFrom({
        editing: true,
        get: (key) => {
          const value = formData.get(key);
          return value === null ? null : String(value);
        },
        homeValue: null,
      });
      await backendFetch(`/accounts/${accountId}`, {
        accessToken: token,
        method: "PATCH",
        schema: UpdateAccountResponse,
        ifMatch: ifMatchFromForm(formData),
        // An edit sends only the fields the user changed: a name or type left out stays as saved.
        body: request.kind === "update" ? request.body : {},
      });
      return data({ success: true });
    }
    if (intent === "delete") {
      await backendFetch(`/accounts/${accountId}`, {
        accessToken: token,
        method: "DELETE",
        schema: DeleteAccountResponse,
      });
      return redirect("/app/accounts");
    }
    if (intent === "upsert-goal") {
      const rawAmount = formData.get("targetAmount");
      const rawDate = formData.get("targetDate");
      const rawLabel = formData.get("label");
      const targetAmount =
        typeof rawAmount === "string" && rawAmount.trim() !== "" ? Number(rawAmount) : null;
      const targetDate =
        typeof rawDate === "string" && rawDate.trim() !== "" ? rawDate.trim() : null;
      const label = typeof rawLabel === "string" && rawLabel.trim() !== "" ? rawLabel.trim() : null;
      await backendFetch(`/accounts/${accountId}/goal`, {
        accessToken: token,
        method: "PUT",
        schema: AccountGoalResponse,
        ifMatch: ifMatchFromForm(formData),
        body: { targetAmount, targetDate, label },
      });
      return data({ success: true });
    }
    if (intent === "delete-goal") {
      await backendFetch(`/accounts/${accountId}/goal`, {
        accessToken: token,
        method: "DELETE",
        schema: DeleteAccountGoalResponse,
      });
      return data({ success: true });
    }
    return data({ success: false, error: "Unsupported action." }, { status: 400 });
  } catch (error) {
    return actionErrorResponse(error);
  }
};

/** Generic on purpose: an account name in the tab would also land in browser history. */
export const meta: MetaFunction = () => [{ title: "Account details | Flump" }];

export const loader = async (args: LoaderFunctionArgs) => {
  const { user, accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  const accountId = encodeURIComponent(args.params.account ?? "");
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", `/accounts/${accountId}`));
  }

  try {
    const [account, userProfile, goalResponse] = await Promise.all([
      backendFetch(`/accounts/${accountId}`, {
        accessToken,
        signal: args.request.signal,
        schema: AccountResponse,
      }),
      // The net worth choices only: a failure here never blocks the account page. It leaves the
      // basis unknown (null), so the page says nothing about net worth rather than guess.
      backendFetch("/user-profile", {
        accessToken,
        signal: args.request.signal,
        schema: UserProfileResponse,
      }).catch((): null => null),
      backendFetch(`/accounts/${accountId}/goal`, {
        accessToken,
        signal: args.request.signal,
        schema: AccountGoalResponse,
      }).catch((): null => null),
    ]);
    if (!account) {
      throw new BackendError("not-found", `/accounts/${accountId}`);
    }
    const accountDetails = account.details || [];
    // A mortgage's edit form lists the properties it can be on, so it needs the user's accounts.
    // A failure leaves the list empty: the form then offers no link, and the saved one stays.
    const accounts =
      account.type === "Mortgage"
        ? await backendFetchAll("/accounts", {
            accessToken,
            signal: args.request.signal,
            schema: AccountListResponse,
          }).catch((): AccountListResponse => [])
        : [];
    // Whether this account counts toward net worth follows the user's choices (net worth choices).
    // A profile that loaded but has no choices gets the defaults; a failed fetch stays unknown.
    const basis = userProfile === null ? null : netWorthBasisFromProfile(userProfile);
    const goal = goalResponse?.goal ?? null;
    return data({ account, accountDetails, accounts, basis, goal, user });
  } catch (error) {
    // The backend refuses an id it cannot read with a 400: to the reader that account does not
    // exist, so it gets the not-found page with "Back to accounts", not "Try again" (P18). Other
    // 4xx answers (a 429 or a 409, say) pass through unchanged: the account may well exist.
    if (error instanceof BackendError && error.status === 400) {
      throwRouteError(new BackendError("not-found", `/accounts/${accountId}`, 404));
    }
    throwRouteError(error);
  }
};

const AccountDetailComponent = (): ReactElement<ReactElement> => {
  return <AccountDetailContainer />;
};

export default AccountDetailComponent;

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
