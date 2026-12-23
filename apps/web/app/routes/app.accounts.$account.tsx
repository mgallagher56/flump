import {
  AccountGoalListResponse,
  AccountListResponse,
  AccountResponse,
  DeleteAccountResponse,
  UpdateAccountResponse,
  UserProfileResponse,
} from "@flump/api-contract";
import {
  accountRequestFrom,
  isSavingsAccountType,
  netWorthBasisFromProfile,
  splitClosedAccounts,
} from "@flump/finance-engine";
import type { ReactElement } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, redirect } from "react-router";
import AccountDetailContainer from "~/containers/accounts/accountDetailContainer/AccountDetailContainer";
import { accountWayBack } from "~/features/accounts/accountWayBack";
import { loadAccountShared } from "~/features/household/household.server";
import { isGoalIntent, runGoalIntent } from "~/features/savings/goalActions.server";
import { backendFetch, backendFetchAll } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { ifMatchFromForm, revalidateOnConflict } from "~/services/conflict";
import { isHomeIntent, sendHomeIntent } from "~/services/home-pair.server";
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
    // The list the account was opened from, else Accounts: the same place its way back leads.
    const list = accountWayBack({ accountListPage: formData.get("accountListPage") }).to;
    if (isHomeIntent(intent)) {
      // The combined home form: a home and its mortgage saved or deleted together. Deleting the
      // row this page shows leaves for its list; deleting only its pair stays.
      const result = await sendHomeIntent({ intent, formData, token });
      if (result && "notSaved" in result) {
        return data(result.notSaved, { status: result.status });
      }
      const shown = args.params.account ?? "";
      const deleted = result && "deleted" in result ? result.deleted : [];
      return deleted.includes(shown) ? redirect(list) : data({ success: true });
    }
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
    if (intent === "close" || intent === "reopen") {
      await backendFetch(`/accounts/${accountId}`, {
        accessToken: token,
        method: "PATCH",
        schema: UpdateAccountResponse,
        ifMatch: ifMatchFromForm(formData),
        body: { closed: intent === "close" },
      });
      return data({ success: true });
    }
    if (intent === "delete") {
      await backendFetch(`/accounts/${accountId}`, {
        accessToken: token,
        method: "DELETE",
        schema: DeleteAccountResponse,
      });
      return redirect(list);
    }
    if (isGoalIntent(intent)) {
      // A new goal goes on this page's account, whatever the form posted.
      if (intent === "create-goal") {
        formData.set("accountId", String(args.params.account ?? ""));
      }
      await runGoalIntent(intent, formData, token);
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
    const [account, userProfile, goalsResponse, sharedWithHousehold] = await Promise.all([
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
      // A failure leaves the goals empty and never blocks the account page.
      backendFetch(`/accounts/${accountId}/goals`, {
        accessToken,
        signal: args.request.signal,
        schema: AccountGoalListResponse,
      }).catch((): null => null),
      loadAccountShared(accessToken, args.params.account ?? "", args.request.signal),
    ]);
    if (!account) {
      throw new BackendError("not-found", `/accounts/${accountId}`);
    }
    const accountDetails = account.details || [];
    // A property's or mortgage's edit form is the combined home form, which opens the pair, and a
    // savings account's goals spend from the savings total, so all of them need the user's
    // accounts. A failure leaves the list empty: the home form then opens the row alone and offers
    // no link, and the goals say nothing about the total.
    const accounts =
      account.type === "Mortgage" ||
      account.type === "Property" ||
      isSavingsAccountType(account.type)
        ? await backendFetchAll("/accounts", {
            accessToken,
            signal: args.request.signal,
            schema: AccountListResponse,
          }).then(
            // Never a closed one: it takes no link and holds no savings.
            (saved): AccountListResponse => splitClosedAccounts(saved).open,
            (): AccountListResponse => [],
          )
        : [];
    // Whether this account counts toward net worth follows the user's choices (net worth choices).
    // A profile that loaded but has no choices gets the defaults; a failed fetch stays unknown.
    const basis = userProfile === null ? null : netWorthBasisFromProfile(userProfile);
    const goals = goalsResponse?.goals ?? [];
    return data({
      account,
      accountDetails,
      accounts,
      basis,
      goals,
      sharedWithHousehold,
      user,
    });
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
