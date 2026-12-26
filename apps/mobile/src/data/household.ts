/**
 * The household on the phone (E34 C7, E33 S9): the reads and writes the Retirement and Budget
 * screens' Me / Household switches use, and the pay rise calculator's Child Benefit answer (E34
 * C6), the same `/v1` routes web's Retirement and Budget pages, calculator and Settings use.
 *
 * - `GET /household`: the person's own membership, or null. Any failure reads as none (fail closed,
 *   as web's `loadHouseholdRetirement`), except on Settings, Household, which says so: with the backend's household switch off every route here is a
 *   404, and the screen then shows no switch at all. Not asked when the rollout flags are known and
 *   leave out "household".
 * - `GET /household/retirement`: each sharing member's figures, the combined figure and the target.
 * - `POST /household/income-comparison-sharing`: the person's own comparison switch, sent whole.
 * - `POST /household/retirement-sharing` and `POST /household/retirement-target`: single values sent
 *   whole, so no `If-Match` (as the contract says). Each write reads the household retirement again.
 * - `POST /household/leave`: the person leaves at once, alone.
 * - `POST /household/shared-accounts`: one of the person's own accounts stops being shared. Starting
 *   to share one stays on the website.
 * - `GET /household/child-benefit-charge`: whose saved income is higher, one of three words or null.
 *   Any failure is null too, and the calculator is then as it is for one person.
 * - `GET /household/budget`: the shared costs, shared breathing room and the person's own lines (E34
 *   C5). `POST /household/shared-budget-lines`: one of those lines shared or not.
 * - `GET /household/check-in`: the joint accounts the other member shares, for the monthly check-in
 *   (E34 C5). `POST /household/account-matches`: the person's own match to one of them.
 *
 * Online only. None of these is in the sealed offline cache (`offlineCache.ts` keeps an allow-list):
 * the other member's figures must not sit on the phone. Offline the switch does not show and no
 * request is sent; a write is never held for later.
 */
import { BackendError } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import {
  HouseholdBudgetResponse,
  HouseholdCheckInResponse,
  HouseholdChildBenefitChargeResponse,
  HouseholdDoneResponse,
  HouseholdResponse,
  HouseholdRetirementResponse,
  UpdateHouseholdAccountMatchRequest,
  UpdateHouseholdAccountMatchResponse,
  UpdateHouseholdIncomeComparisonSharingRequest,
  UpdateHouseholdIncomeComparisonSharingResponse,
  UpdateHouseholdRetirementSharingRequest,
  UpdateHouseholdRetirementSharingResponse,
  UpdateHouseholdRetirementTargetRequest,
  UpdateHouseholdRetirementTargetResponse,
  UpdateHouseholdSharedAccountRequest,
  UpdateHouseholdSharedAccountResponse,
  UpdateHouseholdSharedBudgetLineRequest,
  UpdateHouseholdSharedBudgetLineResponse,
} from "@flump/api-contract";
import type { HouseholdMembershipDto } from "@flump/api-contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useApi } from "./ApiProvider";
import { isFeatureOn, useFeaturesRead } from "./features";
import type { RolloutFeatures } from "./features";
import { queryKeys } from "./queryKeys";
import { writeAnswer } from "./writeAnswer";

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

/**
 * `GET /household`: the person's own membership, or null when they are in none or the backend's
 * switch is off (404). Any other failure throws: nobody can say then whether there is a household.
 */
export async function fetchHouseholdMembership(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<HouseholdMembershipDto | null> {
  try {
    const answer = await need(api).request("/household", { schema: HouseholdResponse, signal });
    return answer.household;
  } catch (error) {
    if (error instanceof BackendError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

/**
 * The household probe: the person's membership, or null. Sends nothing offline (`enabled: false`)
 * or when the rollout flags are known and leave out "household". A failed read gives null too, so a
 * screen can only fall back to the person's own view; `failed` is for the page that must say so.
 */
export function useHouseholdMembership({
  enabled,
  features,
}: {
  enabled: boolean;
  features: RolloutFeatures;
}) {
  const api = useApi();
  const on = enabled && isFeatureOn(features, "household");
  const query = useQuery({
    queryKey: queryKeys.household(),
    queryFn: ({ signal }) => fetchHouseholdMembership(api, signal),
    enabled: on,
    // One try, as before a failure was told apart: the household switch must not hold up a screen.
    retry: false,
  });
  return {
    /** Asked, and no answer yet. */
    waiting: on && query.isPending,
    /** The membership while the probe may be shown; null when not asked, not in one, or failed. */
    membership: on && !query.isError ? (query.data ?? null) : null,
    /** The last read failed, so whether there is a household is not known. */
    failed: on && query.isError,
    /**
     * In a household when last read, whatever a later failed read says; or never read, because the
     * read failed while the area is known to be open. Unread is not "in none": a member must still be
     * able to reach the page that says so and tries again.
     */
    mayBeInOne:
      on &&
      (query.data === undefined
        ? features !== null && query.errorUpdatedAt > 0
        : query.data !== null),
    refetch: () => (on ? query.refetch().then(() => undefined) : Promise.resolve()),
  };
}

/**
 * `GET /household/child-benefit-charge` (E34 C6): whose adjusted net income is higher, `you`,
 * `other` or `equal`, never an amount. Null when the backend has no answer (a member has not
 * switched the comparison on, or has no usable saved salary) or the read failed for any reason, as
 * web's `loadHouseholdHigherIncome`. Never throws.
 */
export async function fetchHouseholdHigherIncome(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<HouseholdChildBenefitChargeResponse["higherIncome"]> {
  try {
    const answer = await need(api).request("/household/child-benefit-charge", {
      schema: HouseholdChildBenefitChargeResponse,
      signal,
    });
    return answer.higherIncome;
  } catch {
    return null;
  }
}

/**
 * "failed": the server refused the change. "signInAgain": it refused because starting to share needs
 * a recent sign-in. "unconfirmed": it may still land, so nobody can say.
 */
export type SharingFailure = "failed" | "signInAgain" | "unconfirmed";
/** What went wrong with a step that never needs a recent sign-in: leaving, stopping, or a match. */
type StopFailure = Exclude<SharingFailure, "signInAgain">;

/** The server read the request and turned it down (a 4xx), so nothing was saved. */
const isRefusal = (error: unknown) =>
  error instanceof BackendError &&
  error.status !== undefined &&
  error.status >= 400 &&
  error.status < 500;

const stopFailure = (error: unknown): StopFailure => (isRefusal(error) ? "failed" : "unconfirmed");

export const isRecentLoginRequired = (error: unknown): boolean =>
  error instanceof BackendError && error.status === 403 && error.code === "recent_login_required";

const sharingFailure = (error: unknown): SharingFailure =>
  isRecentLoginRequired(error) ? "signInAgain" : stopFailure(error);

/**
 * Saves one of the person's own sharing switches and puts the answer in the probe's membership.
 *
 * A save with no reply may still have landed, and the person must never be told they are not sharing
 * when they are. So a failed save reads the membership again: the choice made means it was saved, and
 * no membership means the household has ended. The old choice proves nothing after a time-out, as the
 * save can still land after the read, so only a refusal says that nothing has changed. A failure goes
 * as soon as any later read shows the choice made, so "Try again" never undoes it.
 */
function useSharingChoice({
  field,
  current,
  send,
  onSaved,
  onSettled,
}: {
  field: "sharesIncomeComparison" | "sharesRetirementEstimate";
  /** The choice as last read. */
  current: boolean;
  /** Sends the choice and gives back the saved one. */
  send: (api: ApiClient, shares: boolean) => Promise<boolean>;
  /** The choice is saved, just before the membership says so. */
  onSaved?: () => void;
  onSettled?: () => Promise<void>;
}) {
  const api = useApi();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (shares: boolean) => {
      const client = need(api);
      try {
        const saved = await send(client, shares);
        onSaved?.();
        await writeAnswer<HouseholdMembershipDto | null>(
          queryClient,
          queryKeys.household(),
          (was) => (was ? { ...was, [field]: saved } : was),
        );
      } catch (error) {
        const now = await client
          .request("/household", { schema: HouseholdResponse })
          .catch(() => null);
        if (!now) {
          throw error;
        }
        const { household } = now;
        const landed = household?.[field] === shares;
        if (landed) {
          onSaved?.();
        }
        await writeAnswer<HouseholdMembershipDto | null>(
          queryClient,
          queryKeys.household(),
          // Only this switch: the other one may have been saved while this was read.
          (was) => (was && household ? { ...was, [field]: household[field] } : household),
        );
        if (!landed) {
          throw error;
        }
      }
    },
    onSettled,
  });
  let failure: SharingFailure | null = null;
  if (mutation.isError && mutation.variables !== current) {
    failure = sharingFailure(mutation.error);
  }
  return { change: mutation.mutate, pending: mutation.isPending, failure };
}

/** What the pay rise calculator and Income show of the household (E34 C6). */
export interface HouseholdChildBenefit {
  /** Whose saved income is higher, or null with no answer. */
  higherIncome: HouseholdChildBenefitChargeResponse["higherIncome"];
  /** The answer is still on its way. */
  waiting: boolean;
  /** The person's own comparison switch, or null when it is not theirs to set here. */
  sharing: {
    shares: boolean;
    onShareChange: (shares: boolean) => void;
    pending: boolean;
    failed: SharingFailure | null;
  } | null;
}

/**
 * The household answer for the pay rise calculator and Income, and the person's own comparison switch. It asks as
 * Retirement does: online only, once the rollout flags' first read is in. The switch is there for a
 * household member, and the charge is asked only while their own switch is on (off, the answer is
 * always null). `enabled: false` (another calculator, or offline) sends nothing and gives neither,
 * whatever was read before.
 */
export function useHouseholdChildBenefit({ enabled }: { enabled: boolean }): HouseholdChildBenefit {
  const api = useApi();
  const flags = useFeaturesRead({ enabled });
  const { membership, waiting } = useHouseholdMembership({
    enabled: enabled && !flags.waiting,
    features: flags.features,
  });
  // Two currencies: the comparison works from UK rules, so it is neither asked for nor offered. A
  // switch left on from before stays, so the person can always switch it off here.
  const shares = membership?.sharesIncomeComparison ?? false;
  const compared = shares && membership?.currenciesDiffer !== true;
  // Once turned off it stays until the screen closes, so it never goes from under a screen reader.
  const [wasOn, setWasOn] = useState(shares);
  if (shares && !wasOn) {
    setWasOn(true);
  }
  const member = membership?.currenciesDiffer && !shares && !wasOn ? null : membership;
  const query = useQuery({
    queryKey: queryKeys.householdHigherIncome(),
    queryFn: ({ signal }) => fetchHouseholdHigherIncome(api, signal),
    enabled: compared,
  });
  const sharing = useHouseholdIncomeComparisonSharing(shares);
  return {
    higherIncome: compared ? (query.data ?? null) : null,
    waiting: flags.waiting || waiting || (compared && query.isPending),
    sharing: member
      ? {
          shares,
          onShareChange: sharing.change,
          pending: sharing.pending,
          failed: sharing.failure,
        }
      : null,
  };
}

/**
 * The person's own "Compare my income for the Child Benefit charge" (POST, `{ shares }`). The answer
 * held from before is dropped once the choice is saved, so switching off and on asks again and never
 * shows an old one.
 */
function useHouseholdIncomeComparisonSharing(current: boolean) {
  const queryClient = useQueryClient();
  return useSharingChoice({
    field: "sharesIncomeComparison",
    current,
    send: async (api, shares) => {
      const answer = await api.request("/household/income-comparison-sharing", {
        method: "POST",
        body: UpdateHouseholdIncomeComparisonSharingRequest.parse({ shares }),
        schema: UpdateHouseholdIncomeComparisonSharingResponse,
      });
      return answer.sharesIncomeComparison;
    },
    onSaved: () => queryClient.removeQueries({ queryKey: queryKeys.householdHigherIncome() }),
  });
}

/** The person is in no household: that is their membership, and what was read about it is dropped. */
async function forgetHousehold(queryClient: QueryClient, type: "all" | "inactive" = "all") {
  await writeAnswer<HouseholdMembershipDto | null>(queryClient, queryKeys.household(), null);
  queryClient.removeQueries({ queryKey: queryKeys.householdRetirement(), type });
  queryClient.removeQueries({ queryKey: queryKeys.householdHigherIncome(), type });
  queryClient.removeQueries({ queryKey: queryKeys.householdBudget(), type });
}

/**
 * A read of the household's figures. Told that the person is in no household (the other person left,
 * or they left on another phone), it writes that down as the membership, so the page goes back to
 * their own view. Nothing says why: Flump does not tell one person that the other has left.
 */
async function inHousehold<T>(queryClient: QueryClient, read: Promise<T>): Promise<T> {
  try {
    return await read;
  } catch (error) {
    if (error instanceof BackendError && error.code === "household_not_found") {
      // Not this read, which is still running: its failure already hides what it held.
      await forgetHousehold(queryClient, "inactive");
    }
    throw error;
  }
}

/** `GET /household/retirement`. */
async function fetchHouseholdRetirement(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<HouseholdRetirementResponse> {
  return need(api).request("/household/retirement", {
    schema: HouseholdRetirementResponse,
    signal,
  });
}

/** The household retirement view. `enabled: false` (offline, the Me view) sends nothing. */
export function useHouseholdRetirement({ enabled }: { enabled: boolean }) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: queryKeys.householdRetirement(),
    queryFn: ({ signal }) => inHousehold(queryClient, fetchHouseholdRetirement(api, signal)),
    enabled,
  });
}

/**
 * The person's own "Share my retirement estimate" (POST, `{ shares }`). The answer goes into the
 * probe's membership, and the household retirement is read again, since the person's own figures
 * join or leave it.
 */
export function useHouseholdRetirementSharing(current: boolean) {
  const queryClient = useQueryClient();
  return useSharingChoice({
    field: "sharesRetirementEstimate",
    current,
    send: async (api, shares) => {
      const answer = await api.request("/household/retirement-sharing", {
        method: "POST",
        body: UpdateHouseholdRetirementSharingRequest.parse({ shares }),
        schema: UpdateHouseholdRetirementSharingResponse,
      });
      return answer.sharesRetirementEstimate;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.householdRetirement() }),
  });
}

/**
 * The household's yearly target (POST, `{ yearlyGbp }`, null clears it). The household retirement
 * is read again afterwards, whatever the answer, since the differences per case follow the target.
 */
export function useHouseholdRetirementTarget() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (yearlyGbp: number | null) =>
      need(api).request("/household/retirement-target", {
        method: "POST",
        body: UpdateHouseholdRetirementTargetRequest.parse({ yearlyGbp }),
        schema: UpdateHouseholdRetirementTargetResponse,
      }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.householdRetirement() }),
  });
}

/**
 * Leaves the household (`POST /household/leave`): at once and alone, and the same answer when there
 * is nothing to leave. Once it is done, the membership is null and everything read about the
 * household is dropped from the phone.
 *
 * As with the sharing switches, a leave with no reply may still have landed, so the membership is
 * read again before anything is called a failure: none means the person has left.
 */
export function useLeaveHousehold() {
  const api = useApi();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async () => {
      const client = need(api);
      try {
        await client.request("/household/leave", { method: "POST", schema: HouseholdDoneResponse });
      } catch (error) {
        const now = await client
          .request("/household", { schema: HouseholdResponse })
          .catch(() => null);
        if (!now || now.household) {
          throw error;
        }
      }
      await forgetHousehold(queryClient);
    },
  });
  const failure = mutation.isError ? stopFailure(mutation.error) : null;
  return {
    leave: () => mutation.mutate(),
    pending: mutation.isPending,
    left: mutation.isSuccess,
    failure,
  };
}

/**
 * Stops sharing one of the person's own accounts (`POST /household/shared-accounts`, `shared:
 * false`). It takes effect at once and never asks them to sign in again.
 *
 * As `useSharingChoice`: a stop with no reply may still have landed, so the membership is read again
 * before anything is called a failure, and a failure stands only while the account reads as shared.
 */
export function useStopSharingAccount(sharedIds: ReadonlyArray<string>) {
  const api = useApi();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (accountId: string) => {
      const client = need(api);
      try {
        await client.request("/household/shared-accounts", {
          method: "POST",
          body: UpdateHouseholdSharedAccountRequest.parse({ accountId, shared: false }),
          schema: UpdateHouseholdSharedAccountResponse,
        });
        await writeAnswer<HouseholdMembershipDto | null>(
          queryClient,
          queryKeys.household(),
          (was) =>
            was?.sharedAccountIds
              ? { ...was, sharedAccountIds: was.sharedAccountIds.filter((id) => id !== accountId) }
              : was,
        );
      } catch (error) {
        const now = await client
          .request("/household", { schema: HouseholdResponse })
          .catch(() => null);
        if (!now) {
          throw error;
        }
        const { household } = now;
        await writeAnswer<HouseholdMembershipDto | null>(
          queryClient,
          queryKeys.household(),
          household,
        );
        // No household: nothing is shared any more. A list not sent proves nothing.
        if (household && household.sharedAccountIds?.includes(accountId) !== false) {
          throw error;
        }
      }
    },
    // Shared breathing room counts the shared accounts.
    onSuccess: () => queryClient.removeQueries({ queryKey: queryKeys.householdBudget() }),
  });
  const accountId = mutation.variables ?? null;
  return {
    stop: (id: string) => mutation.mutate(id),
    /** The account being stopped now. */
    stopping: mutation.isPending ? accountId : null,
    /** The account last stopped, unless it has been shared again since. */
    stopped:
      mutation.isSuccess && accountId !== null && !sharedIds.includes(accountId) ? accountId : null,
    failure:
      mutation.isError && accountId !== null && sharedIds.includes(accountId)
        ? { accountId, kind: stopFailure(mutation.error) }
        : null,
  };
}

/**
 * The shared budget (`GET /household/budget`, E34 C5): the costs each member shares, what they come
 * to, shared breathing room, and the person's own lines with their switches. `enabled: false`
 * (offline, the Me view) sends nothing.
 */
export function useHouseholdBudget({ enabled }: { enabled: boolean }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.householdBudget(),
    queryFn: ({ signal }) =>
      inHousehold(
        queryClient,
        need(api).request("/household/budget", { schema: HouseholdBudgetResponse, signal }),
      ),
    enabled,
    // Built from both people's budgets and accounts, which change on other screens and other
    // phones, so it is read again each time the person comes to it.
    staleTime: 0,
  });
  return {
    data: query.data,
    isError: query.isError,
    /** Reads the household itself again too: when it has ended, the view closes. */
    retry: () => {
      queryClient
        .invalidateQueries({ queryKey: queryKeys.household(), exact: true })
        .catch(() => undefined);
      query.refetch().catch(() => undefined);
    },
  };
}

/** One budget line's switch, as the person has just set it. */
interface BudgetLineChoice {
  line: string;
  shared: boolean;
}

/**
 * Shares or stops sharing one of the person's own budget lines (POST, `{ line, shared }`). The
 * shared budget is read again whatever the answer, and the switches show only what that read says.
 *
 * As `useSharingChoice`: a save with no reply may still have landed, so a failure stands only while
 * the line reads as it did before, and only a refusal says that nothing has changed.
 */
export function useHouseholdBudgetLineSharing(yours: HouseholdBudgetResponse["yours"]) {
  const api = useApi();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ line, shared }: BudgetLineChoice) =>
      need(api).request("/household/shared-budget-lines", {
        method: "POST",
        body: UpdateHouseholdSharedBudgetLineRequest.parse({ line, shared }),
        schema: UpdateHouseholdSharedBudgetLineResponse,
      }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.householdBudget() }),
  });
  const choice = mutation.variables;
  let failure: SharingFailure | null = null;
  if (
    mutation.isError &&
    choice &&
    yours.find((own) => own.line === choice.line)?.shared !== choice.shared
  ) {
    failure = sharingFailure(mutation.error);
  }
  return {
    change: (line: string, shared: boolean) => mutation.mutate({ line, shared }),
    pending: mutation.isPending,
    failure,
  };
}

/** One match, as the person has just chosen it: null for not matched. */
interface AccountMatchChoice {
  accountId: string;
  ref: string | null;
}

const matchedRef = (data: HouseholdCheckInResponse | undefined, accountId: string) =>
  data?.matches.find((m) => m.accountId === accountId)?.ref ?? null;

/**
 * The household's part of the monthly check-in (E34 C5): the joint accounts the other member
 * shares, with this month's balance, and the person's own matches to them. `enabled: false`
 * (offline, no joint account) sends nothing, and so do rollout flags that leave out "household".
 * Null when the person is in no household, the switch is off or the read failed: the check-in is
 * then as it is for one person.
 *
 * A match is read again whatever the answer. As `useSharingChoice`: a save with no reply may still
 * have landed, so a failure stands only while the match reads as it did before, and only a refusal
 * says that nothing has changed.
 */
export function useHouseholdCheckIn({
  enabled,
  features,
}: {
  enabled: boolean;
  features: RolloutFeatures;
}) {
  const api = useApi();
  const queryClient = useQueryClient();
  const on = enabled && isFeatureOn(features, "household");
  const query = useQuery({
    queryKey: queryKeys.householdCheckIn(),
    queryFn: ({ signal }) =>
      need(api).request("/household/check-in", { schema: HouseholdCheckInResponse, signal }),
    enabled: on,
    // The other member's record changes on their own phone, so nothing is kept from an earlier
    // check-in: the account may no longer be shared.
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const mutation = useMutation({
    mutationFn: ({ accountId, ref }: AccountMatchChoice) =>
      need(api).request("/household/account-matches", {
        method: "POST",
        body: UpdateHouseholdAccountMatchRequest.parse({ accountId, ref }),
        schema: UpdateHouseholdAccountMatchResponse,
      }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.householdCheckIn() }),
  });
  const choice = mutation.variables;
  // A failed read shows nothing, even with an older answer held: that account may no longer be shared.
  const data = on && !query.isError ? query.data : undefined;
  let failure: { accountId: string; kind: StopFailure } | null = null;
  if (mutation.isError && choice && (!data || matchedRef(data, choice.accountId) !== choice.ref)) {
    failure = { accountId: choice.accountId, kind: stopFailure(mutation.error) };
  }
  return {
    data: data ?? null,
    match: (accountId: string, ref: string | null) => mutation.mutate({ accountId, ref }),
    /** The account whose match is being saved. */
    savingId: mutation.isPending ? (choice?.accountId ?? null) : null,
    failure,
  };
}
