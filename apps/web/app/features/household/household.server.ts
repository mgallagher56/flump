import { callBackend } from "@flump/api-client";
import {
  AccountOwnership,
  CreateHouseholdInvitationResponse,
  HouseholdBudgetResponse,
  HouseholdChildBenefitChargeResponse,
  HouseholdDoneResponse,
  HouseholdResponse,
  HouseholdRetirementResponse,
  HouseholdViewResponse,
  StoredAccountType,
  UpdateHouseholdIncomeComparisonSharingResponse,
  UpdateHouseholdRetirementSharingResponse,
  UpdateHouseholdRetirementTargetRequest,
  UpdateHouseholdRetirementTargetResponse,
  UpdateHouseholdSharedAccountPastResponse,
  UpdateHouseholdSharedAccountResponse,
  UpdateHouseholdSharedBudgetLineResponse,
} from "@flump/api-contract";
import { data } from "react-router";
import { apiConfig } from "~/config.server";
import { RECENT_LOGIN_MESSAGE } from "~/features/settings/account";
import { expectedOrigin } from "~/security/csrf.server";
import { withRequestIdHeader } from "~/security/request-id.server";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { withClientIpHeaders } from "~/services/client-ip.server";
import { actionErrorResponse } from "~/services/route-error.server";
import { ALREADY_IN_HOUSEHOLD_MESSAGE, HOUSEHOLD_INTENT } from "./household";
import type {
  HouseholdActionData,
  HouseholdBudgetViewData,
  HouseholdIntent,
  HouseholdPageViewData,
  HouseholdRetirementViewData,
  HouseholdSettingsData,
  HouseholdShareableAccount,
} from "./household";

export const isBackendStatus = (error: unknown, status: number, code?: string): boolean =>
  error instanceof BackendError &&
  error.status === status &&
  (code === undefined || error.code === code);

export const isAlreadyInHousehold = (error: unknown): boolean =>
  isBackendStatus(error, 409, "already_in_household");

/** The last sign-in is too old to start sharing. No other 403 carries this code. */
export const isRecentLoginRequired = (error: unknown): boolean =>
  isBackendStatus(error, 403, "recent_login_required");

/** Household figures refused: an amount needs converting and there is no recent rate. */
const isRatesUnavailable = (error: unknown): boolean =>
  isBackendStatus(error, 503, "household_rates_unavailable");

/** The web's ordinary unknown-route answer, the same as the catch-all route (`$.tsx`). */
export const householdNotFound = () =>
  new Response("Not Found", { status: 404, statusText: "Not Found" });

const SWITCH_PROBE_TIMEOUT_MS = 3000;

/**
 * Whether the household switch is on, asked without a session: the backend's gate runs before
 * its sign-in check, so an anonymous `GET /household` answers 404 when the switch is off and 401
 * when it is on. Anything other than 401 or 200 (an error, a timeout, an unexpected status)
 * counts as off, so the household pages fail closed.
 */
export async function householdSwitchOn(signal?: AbortSignal): Promise<boolean> {
  try {
    const { status } = await callBackend(
      {
        baseUrl: apiConfig.apiBaseUrl,
        fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
        headers: () => withClientIpHeaders(withRequestIdHeader({})),
      },
      "/household",
      { schema: null, allowEmpty: true, signal, timeoutMs: SWITCH_PROBE_TIMEOUT_MS },
    );
    return status === 200;
  } catch (error) {
    return isBackendStatus(error, 401);
  }
}

export interface OwnAccountRow {
  id: string;
  name: string;
  type: string;
  ownership?: string | null;
  balance?: number | string | null;
  currency?: string | null;
}

const toShareableAccounts = (
  ownAccounts: ReadonlyArray<OwnAccountRow>,
  sharedIds: ReadonlySet<string>,
  pastIds: ReadonlySet<string>,
): Array<HouseholdShareableAccount> =>
  ownAccounts
    .map((account) => {
      const parsedType = StoredAccountType.safeParse(account.type);
      const parsedOwnership = AccountOwnership.safeParse(account.ownership ?? "sole");
      return {
        id: account.id,
        name: account.name,
        type: parsedType.success ? parsedType.data : "Current",
        ownership: parsedOwnership.success ? parsedOwnership.data : "sole",
        balance: Number(account.balance ?? 0),
        currency: account.currency ?? null,
        shared: sharedIds.has(account.id),
        includesPast: pastIds.has(account.id),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "en-GB"));

/**
 * The settings loader's household probe. Null for a 404 (the switch is off) and for any other
 * failure too, so the tab never appears unless the backend answered (fail closed). The per-account
 * and per-line share state are read only for someone in a household; if either fails the tab still
 * shows, without it.
 */
export async function loadHouseholdSettings(
  accessToken: string,
  signal?: AbortSignal,
  ownAccounts?: ReadonlyArray<OwnAccountRow> | null,
): Promise<HouseholdSettingsData | null> {
  let state: HouseholdResponse;
  try {
    state = await backendFetch("/household", { accessToken, signal, schema: HouseholdResponse });
  } catch {
    return null;
  }
  if (!state.household) {
    return { state, shareableAccounts: null, shareableBudgetLines: null };
  }
  const { sharedAccountIds, pastBalancesAccountIds } = state.household;
  const [sharedIds, shareableBudgetLines] = await Promise.all([
    // From the person's own state, so they can always stop sharing, even with no exchange rate to
    // work the household out with. A backend from before that field says it through the view.
    sharedAccountIds ?? ownSharedIdsFromView(accessToken, signal),
    readOwnBudgetLines(accessToken, signal),
  ]);
  return {
    state,
    shareableAccounts:
      sharedIds && ownAccounts
        ? toShareableAccounts(ownAccounts, new Set(sharedIds), new Set(pastBalancesAccountIds))
        : null,
    shareableBudgetLines,
  };
}

/** The person's own shared accounts as the household view lists them; null when unreadable. */
const ownSharedIdsFromView = (
  accessToken: string,
  signal?: AbortSignal,
): Promise<Array<string> | null> =>
  backendFetch("/household/view", { accessToken, signal, schema: HouseholdViewResponse }).then(
    (view) =>
      view.accounts.flatMap((a) =>
        a.addedBy === "you" && a.accountId !== null ? [a.accountId] : [],
      ),
    (): null => null,
  );

/** The person's own budget lines with their share switches; null when unreadable. */
const readOwnBudgetLines = (accessToken: string, signal?: AbortSignal) =>
  backendFetch("/household/budget", {
    accessToken,
    signal,
    schema: HouseholdBudgetResponse,
  }).then(
    (result) => result.yours,
    (): null => null,
  );

/**
 * Loads the household view for the Me / Household switch on Dashboard, Accounts and History (E34
 * C4). Null when the household switch is off (404), the user is not in a household, or the probe
 * fails (fail closed). When the person is in a household, reads GET /household/view only.
 */
export async function loadHouseholdPageView(
  accessToken: string,
  signal?: AbortSignal,
): Promise<HouseholdPageViewData | null> {
  let state: HouseholdResponse;
  try {
    state = await backendFetch("/household", { accessToken, signal, schema: HouseholdResponse });
  } catch {
    return null;
  }
  if (!state.household) {
    return null;
  }
  const { withName } = state.household;
  return backendFetch("/household/view", {
    accessToken,
    signal,
    schema: HouseholdViewResponse,
  }).then(
    (view): HouseholdPageViewData => ({ withName, view }),
    (error: unknown): HouseholdPageViewData =>
      isRatesUnavailable(error)
        ? { withName, view: null, ratesUnavailable: true }
        : { withName, view: null },
  );
}

/**
 * Loads the household retirement view for the Me / Household switch on Retirement (E34 C6). Null
 * when the household switch is off (404), the user is not in a household, or the probe fails (fail
 * closed). When the person is in a household, reads GET /household/retirement only.
 */
export async function loadHouseholdRetirement(
  accessToken: string,
  signal?: AbortSignal,
): Promise<HouseholdRetirementViewData | null> {
  let state: HouseholdResponse;
  try {
    state = await backendFetch("/household", { accessToken, signal, schema: HouseholdResponse });
  } catch {
    return null;
  }
  if (!state.household) {
    return null;
  }
  if (state.household.currenciesDiffer) {
    return { withName: state.household.withName, retirement: null, currenciesDiffer: true };
  }
  const retirement = await backendFetch("/household/retirement", {
    accessToken,
    signal,
    schema: HouseholdRetirementResponse,
  }).then(
    (result) => result,
    (): null => null,
  );
  return {
    withName: state.household.withName,
    retirement,
  };
}

/**
 * How long one read of an extra on a page the person came to for something else may take: the pay
 * rise page's household line and Budget's Household view. A slow backend drops the extra (fail
 * closed) rather than holding the page, so each read also has no retry, which would double the wait.
 */
const HOUSEHOLD_EXTRA_TIMEOUT_MS = 2000;

/**
 * Whether the person shares this account of theirs with their household, for the question before
 * closing it. False when the household switch is off (404), they are in no household, or the read
 * fails: the question then says nothing about a household.
 */
export async function loadAccountShared(
  accessToken: string,
  accountId: string,
  signal?: AbortSignal,
): Promise<boolean> {
  try {
    const { household } = await backendFetch("/household", {
      accessToken,
      signal,
      timeoutMs: HOUSEHOLD_EXTRA_TIMEOUT_MS,
      retries: 0,
      schema: HouseholdResponse,
    });
    return household?.sharedAccountIds?.includes(accountId) ?? false;
  } catch {
    return false;
  }
}

/**
 * Loads the household budget for the Me / Household switch on Budget (E34 C5). Null when the
 * household switch is off (404), the user is not in a household, or the probe fails (fail closed).
 * When the person is in a household, reads GET /household/budget only.
 */
export async function loadHouseholdBudget(
  accessToken: string,
  signal?: AbortSignal,
): Promise<HouseholdBudgetViewData | null> {
  let state: HouseholdResponse;
  try {
    state = await backendFetch("/household", {
      accessToken,
      signal,
      timeoutMs: HOUSEHOLD_EXTRA_TIMEOUT_MS,
      retries: 0,
      schema: HouseholdResponse,
    });
  } catch {
    return null;
  }
  if (!state.household) {
    return null;
  }
  const { withName } = state.household;
  const budget = await backendFetch("/household/budget", {
    accessToken,
    signal,
    timeoutMs: HOUSEHOLD_EXTRA_TIMEOUT_MS,
    retries: 0,
    schema: HouseholdBudgetResponse,
  }).catch((): null => null);
  return { withName, budget };
}

/**
 * Whose saved income is higher in the person's household, for the Child Benefit charge in the pay
 * rise calculator (E34 C6): `you`, `other` or `equal`, never an amount. Null when the household
 * switch is off (404), the user is not in a household, either read fails (fail closed), or the
 * backend has no answer (a member has not shared their income). Signed-in callers only.
 */
export async function loadHouseholdHigherIncome(
  accessToken: string,
  signal?: AbortSignal,
): Promise<HouseholdChildBenefitChargeResponse["higherIncome"]> {
  let state: HouseholdResponse;
  try {
    state = await backendFetch("/household", {
      accessToken,
      signal,
      timeoutMs: HOUSEHOLD_EXTRA_TIMEOUT_MS,
      retries: 0,
      schema: HouseholdResponse,
    });
  } catch {
    return null;
  }
  if (!state.household) {
    return null;
  }
  return backendFetch("/household/child-benefit-charge", {
    accessToken,
    signal,
    timeoutMs: HOUSEHOLD_EXTRA_TIMEOUT_MS,
    retries: 0,
    schema: HouseholdChildBenefitChargeResponse,
  }).then(
    (result) => result.higherIncome,
    (): null => null,
  );
}

/** The household intents of the settings route action. */
export async function householdAction(
  request: Request,
  accessToken: string,
  intent: HouseholdIntent,
  form: FormData,
) {
  try {
    if (intent === HOUSEHOLD_INTENT.createLink) {
      const created = await backendFetch("/household/invitations", {
        accessToken,
        method: "POST",
        body: {},
        idempotencyKey: false,
        schema: CreateHouseholdInvitationResponse,
      });
      // Built from the address the person is using, so the link opens the same app.
      const link = `${expectedOrigin(request)}/household/join/${created.token}`;
      return data<HouseholdActionData>(
        { intent, link, expiresAt: created.expiresAt },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    if (intent === HOUSEHOLD_INTENT.cancelLink) {
      await backendFetch("/household/invitations", {
        accessToken,
        method: "DELETE",
        schema: HouseholdDoneResponse,
      });
      return data<HouseholdActionData>({ intent, success: true });
    }
    if (intent === HOUSEHOLD_INTENT.leave) {
      await backendFetch("/household/leave", {
        accessToken,
        method: "POST",
        body: {},
        idempotencyKey: false,
        schema: HouseholdDoneResponse,
      });
      return data<HouseholdActionData>({ intent, success: true });
    }
    if (intent === HOUSEHOLD_INTENT.shareAccount) {
      const accountId = String(form.get("accountId") ?? "");
      const saved = await backendFetch("/household/shared-accounts", {
        accessToken,
        method: "POST",
        body: { accountId, shared: form.get("shared") === "true" },
        idempotencyKey: false,
        schema: UpdateHouseholdSharedAccountResponse,
      });
      return data<HouseholdActionData>({
        intent,
        accountId: saved.accountId,
        shared: saved.shared,
      });
    }
    if (intent === HOUSEHOLD_INTENT.includePastBalances) {
      const saved = await backendFetch("/household/shared-accounts/past-balances", {
        accessToken,
        method: "POST",
        body: {
          accountId: String(form.get("accountId") ?? ""),
          includesPast: form.get("includesPast") === "true",
        },
        idempotencyKey: false,
        schema: UpdateHouseholdSharedAccountPastResponse,
      });
      return data<HouseholdActionData>({
        intent,
        accountId: saved.accountId,
        includesPast: saved.includesPast,
      });
    }
    if (intent === HOUSEHOLD_INTENT.shareBudgetLine) {
      const saved = await backendFetch("/household/shared-budget-lines", {
        accessToken,
        method: "POST",
        body: { line: String(form.get("line") ?? ""), shared: form.get("shared") === "true" },
        idempotencyKey: false,
        schema: UpdateHouseholdSharedBudgetLineResponse,
      });
      return data<HouseholdActionData>({ intent, line: saved.line, shared: saved.shared });
    }
    if (intent === HOUSEHOLD_INTENT.retirementSharing) {
      const saved = await backendFetch("/household/retirement-sharing", {
        accessToken,
        method: "POST",
        body: { shares: form.get("shares") === "true" },
        idempotencyKey: false,
        schema: UpdateHouseholdRetirementSharingResponse,
      });
      return data<HouseholdActionData>({
        intent,
        sharesRetirementEstimate: saved.sharesRetirementEstimate,
      });
    }
    if (intent === HOUSEHOLD_INTENT.incomeComparisonSharing) {
      const saved = await backendFetch("/household/income-comparison-sharing", {
        accessToken,
        method: "POST",
        body: { shares: form.get("shares") === "true" },
        idempotencyKey: false,
        schema: UpdateHouseholdIncomeComparisonSharingResponse,
      });
      return data<HouseholdActionData>({
        intent,
        sharesIncomeComparison: saved.sharesIncomeComparison,
      });
    }
    if (intent === HOUSEHOLD_INTENT.retirementTarget) {
      const raw = form.get("yearlyGbp");
      const trimmed = typeof raw === "string" ? raw.trim() : "";
      const parsed = UpdateHouseholdRetirementTargetRequest.parse({
        yearlyGbp: trimmed === "" ? null : Number(trimmed),
      });
      const saved = await backendFetch("/household/retirement-target", {
        accessToken,
        method: "POST",
        body: parsed,
        idempotencyKey: false,
        schema: UpdateHouseholdRetirementTargetResponse,
      });
      return data<HouseholdActionData>({
        intent,
        yearlyGbp: saved.yearlyGbp,
      });
    }
    // Every intent has its own branch above: a new one without a branch fails the type check here.
    const unhandled: never = intent;
    throw new Error(`Unhandled household intent: ${String(unhandled)}`);
  } catch (error) {
    if (isAlreadyInHousehold(error)) {
      return data<HouseholdActionData>(
        { success: false, error: ALREADY_IN_HOUSEHOLD_MESSAGE },
        { status: 409 },
      );
    }
    if (isRecentLoginRequired(error)) {
      return data<HouseholdActionData>(
        { success: false, error: RECENT_LOGIN_MESSAGE, signInAgain: true },
        { status: 403 },
      );
    }
    return actionErrorResponse(error);
  }
}
