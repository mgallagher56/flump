import type { ContractSchema } from "@flump/api-client";
import {
  BankConnectionCapabilityResponse,
  ConnectBankResponse,
  CreateMortgageWithPropertyResponse,
  DeleteAccountResponse,
  DeleteBankConnectionResponse,
  SyncBankConnectionResponse,
  UpdateAccountResponse,
} from "@flump/api-contract";
import { ACCOUNT_FORM } from "@flump/copy/accountForms";
import { accountRequestFrom, selectNetWorthTrend, withClosedAccounts } from "@flump/finance-engine";
import type { ReactElement } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data } from "react-router";
import AccountsContainer from "~/containers/accounts/accountsContainer/AccountsContainer";
import type { HouseholdPageViewData } from "~/features/household/household";
import { loadHouseholdPageView } from "~/features/household/household.server";
import { plusPromptResponse } from "~/features/plus/plus.server";
import { isPlusRefusal } from "~/features/plus/plusPrompt";
import { buildSnapshotHistory, londonMonth } from "~/features/snapshot/snapshotModel";
import { backendFetch, loadWorkspacePicture } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { ifMatchFromForm, revalidateOnConflict } from "~/services/conflict";
import { isHomeIntent, sendHomeIntent } from "~/services/home-pair.server";
import { addAccount } from "~/services/new-account.server";
import { actionErrorResponse } from "~/services/route-error.server";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";

/**
 * The form field carrying the mortgage's version when a property is added for it, so linking the
 * new property does not overwrite a change made to the mortgage elsewhere.
 */
export const LINK_MORTGAGE_VERSION_FIELD = "linkMortgageVersion";

/** Shown when a property saved but linking it to the mortgage it was added for did not. */
export const MORTGAGE_NOT_LINKED_NOTICE = ACCOUNT_FORM.mortgageNotLinked;

export const action = async (args: ActionFunctionArgs) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  const token = requireAccessToken({ accessToken });
  const formData = await args.request.formData();
  const intent = formData.get("intent");
  const accountId = formData.get("accountId");
  const connectionId = formData.get("connectionId");
  const type = formData.get("type");
  // The posted values as text, read the same way by every account route (the engine's rule).
  const get = (key: string): string | null => {
    const value = formData.get(key);
    return value === null ? null : String(value);
  };

  // Literal methods, so the conditional-writes law can see every write this action makes.
  const post = <T,>(endpoint: string, schema: ContractSchema<T>, body?: unknown) =>
    backendFetch(endpoint, { accessToken: token, method: "POST", body, schema });
  const remove = <T,>(endpoint: string, schema: ContractSchema<T>) =>
    backendFetch(endpoint, { accessToken: token, method: "DELETE", schema });

  try {
    if (isHomeIntent(intent)) {
      // The combined home form: a home and its mortgage saved or deleted together.
      const result = await sendHomeIntent({ intent, formData, token });
      return result && "notSaved" in result
        ? data(result.notSaved, { status: result.status })
        : data({ success: true });
    }
    if (intent === "create") {
      // One id per opening of the add dialog. Each POST is keyed from it, so a retry after a
      // timeout that did save replays the first answer instead of adding a second copy.
      const requestId = formData.get("requestId");
      const keyFor = (part: string): string | undefined =>
        typeof requestId === "string" && requestId !== "" ? `${requestId}:${part}` : undefined;
      // A mortgage added with its property's value and no property to link to: the backend adds
      // both in one transaction, linked, the property at the mortgage's ownership and share
      // (decision 14 B) and of its kind (a rental for buy to let, else the home).
      const request = accountRequestFrom({
        editing: false,
        get,
        homeValue: Number(formData.get("homeValue")),
      });
      if (request.kind === "createWithProperty") {
        await backendFetch("/accounts/mortgage-with-property", {
          accessToken: token,
          method: "POST",
          schema: CreateMortgageWithPropertyResponse,
          body: request.body,
          idempotencyKey: keyFor("mortgage"),
        });
        return data({ success: true });
      }
      const createBody = request.kind === "create" ? request.body : {};
      const result = await addAccount({
        formData,
        token,
        body: createBody,
        key: keyFor(type === "Mortgage" ? "mortgage" : "account"),
      });
      if ("notSaved" in result) {
        return data(result.notSaved, { status: result.status });
      }
      const created = result.added;
      // A property added for a mortgage ("Add an estimate"): link the mortgage to it, at the
      // mortgage's version. The property is kept either way; a failed link says so.
      const linkMortgageId = formData.get("linkMortgageId");
      if (
        type === "Property" &&
        typeof linkMortgageId === "string" &&
        linkMortgageId !== "" &&
        created?.id
      ) {
        try {
          await backendFetch(`/accounts/${encodeURIComponent(linkMortgageId)}`, {
            accessToken: token,
            method: "PATCH",
            schema: UpdateAccountResponse,
            ifMatch: ifMatchFromForm(formData, LINK_MORTGAGE_VERSION_FIELD),
            body: { linkedAccountId: created.id },
          });
        } catch {
          return data({ success: true, notice: MORTGAGE_NOT_LINKED_NOTICE });
        }
      }
    } else if (intent === "update") {
      // An edit sends only the fields the user changed: a name or type left out stays as saved.
      const request = accountRequestFrom({ editing: true, get, homeValue: null });
      await backendFetch(`/accounts/${encodeURIComponent(String(accountId ?? ""))}`, {
        accessToken: token,
        method: "PATCH",
        schema: UpdateAccountResponse,
        ifMatch: ifMatchFromForm(formData),
        body: request.kind === "update" ? request.body : {},
      });
    } else if (intent === "delete") {
      await remove(
        `/accounts/${encodeURIComponent(String(accountId ?? ""))}`,
        DeleteAccountResponse,
      );
    } else if (intent === "syncConnection") {
      await post(
        `/bank-connections/${encodeURIComponent(String(connectionId ?? ""))}/refresh`,
        SyncBankConnectionResponse,
      );
    } else if (intent === "disconnectConnection") {
      await remove(
        `/bank-connections/${encodeURIComponent(String(connectionId ?? ""))}`,
        DeleteBankConnectionResponse,
      );
    } else if (intent === "connectBank") {
      const institutionId = String(formData.get("institutionId") || "");
      const bankToken = formData.get("token");
      const authType = formData.get("authType");
      const isOAuth = authType === "oauth" || (!bankToken && authType !== "token");

      let backendData: ConnectBankResponse | null = null;
      try {
        backendData = await post("/bank-connections", ConnectBankResponse, {
          institutionId,
          token: bankToken ? String(bankToken) : undefined,
        });
      } catch (error) {
        // OAuth connections may be completed through the provider redirect even if this call fails,
        // but a refusal for Flump Plus is final: it gets its note below.
        if (!isOAuth || !(error instanceof BackendError) || isPlusRefusal(error)) {
          throw error;
        }
      }

      if (isOAuth) {
        if (backendData && "oauth" in backendData && backendData.oauth && backendData.redirectUrl) {
          return data({ success: true, oauth: true, redirectUrl: backendData.redirectUrl });
        }

        // Bank OAuth is cut (E16): the /auth/callback route no longer exists.
        return data(
          { success: false, error: "Connecting a bank is not available at the moment." },
          { status: 501 },
        );
      }
      return data(backendData || { success: true });
    }
    return data({ success: true });
  } catch (error) {
    // Connecting or refreshing a bank is part of Flump Plus: a note, not an error.
    // No web UI submits connectBank or syncConnection yet (bank connection is owner-only, E19
    // D3-B). Bank UI that posts them reads `plusPromptOf(fetcher.data)` and renders
    // `<PlusPrompt kind="bankSync" refused />` (features/plus/components/PlusPrompt) on this answer.
    if (isPlusRefusal(error)) {
      return plusPromptResponse("bankSync");
    }
    return actionErrorResponse(error);
  }
};

export const meta: MetaFunction = () => [{ title: "Accounts | Flump" }];

// A save refused with 412 reloads the saved data, so the form shows and sends the latest version.
export const shouldRevalidate = revalidateOnConflict;

export const loader = async (args: LoaderFunctionArgs) => {
  const {
    accounts,
    closedAccounts,
    accountDetails,
    bankConnections,
    user,
    accessToken,
    userProfile,
    picture,
    latestCheckInMonth,
  } = await loadWorkspacePicture(args, { includeConnections: true, includeCheckIns: true });
  // Bank connection is owner-only (E19 D3-B). Failing closed: any error hides the entry points.
  let bankConnectionsEnabled = false;
  let householdView: HouseholdPageViewData | null = null;
  if (accessToken) {
    try {
      const capability = await backendFetch("/bank-connections/capability", {
        accessToken,
        signal: args.request.signal,
        schema: BankConnectionCapabilityResponse,
      });
      bankConnectionsEnabled = capability?.enabled === true;
    } catch {
      bankConnectionsEnabled = false;
    }
    householdView = await loadHouseholdPageView(accessToken, args.request.signal);
  }
  // The header's trend bars, built as Home's are: the recorded months under the same net worth
  // choices as today's figure, then today's figure when this month has no check-in yet. Null with
  // no recorded month, so the header shows the figure alone.
  const netWorthTotals = picture?.netWorth ?? null;
  const currentMonth = londonMonth();
  const netWorthTrend = netWorthTotals
    ? selectNetWorthTrend(
        buildSnapshotHistory(
          // Closed accounts count in the months before they closed.
          withClosedAccounts({ accounts, closedAccounts }),
          Array.isArray(accountDetails) ? accountDetails : [],
          currentMonth,
          netWorthTotals.basis,
        ).series,
        { now: { month: currentMonth, netWorth: netWorthTotals.netWorth } },
      )
    : null;
  // The profile carries the user's own home estimate, which net worth counts (E16 D3).
  return data({
    accounts,
    closedAccounts,
    accountDetails,
    bankConnections,
    bankConnectionsEnabled,
    user,
    userProfile,
    // Net worth from the shared picture (audit slice 3); only this part leaves the server.
    netWorth: netWorthTotals,
    netWorthTrend,
    // The latest finished check-in, so the check-in sheet opens on its summary only then.
    latestCheckInMonth: latestCheckInMonth ?? null,
    householdView,
  });
};

const Accounts = (): ReactElement<ReactElement> => {
  return <AccountsContainer />;
};
export default Accounts;

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
