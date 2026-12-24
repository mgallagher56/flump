/**
 * The monthly check-in's reads and its one write (plan 9.6), the same `/v1` routes web uses:
 * `GET /accounts`, `GET /account-details`, `GET /user-profile` (the net worth choices and the
 * check-in day), `GET /snapshots/check-ins`, and `PUT /snapshots/:month`. Every answer is parsed
 * with its contract schema by `@flump/api-client`; the request body is parsed with the contract's
 * request schema before it is sent, so a body the backend would refuse never leaves the phone.
 */
import { BackendError } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import {
  AccountDetailDto,
  AccountWithDetailsDto,
  SnapshotCheckInsResponse,
  UpsertSnapshotRequest,
  UpsertSnapshotResponse,
} from "@flump/api-contract";
import { splitClosedAccounts } from "@flump/finance-engine/check-in";
import type { SnapshotPayload } from "@flump/finance-engine/check-in";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { useApi } from "./ApiProvider";
import { fetchProfile } from "./profile";
import type { AppProfile } from "./profile";
import { queryKeys } from "./queryKeys";

/**
 * The account fields Home and the check-in read (plan 9.8, older and newer backends): the
 * contract's own definitions, unknown fields ignored, and every field the screens can live without
 * allowed to be absent. Only a missing `id`, `type` or `balance` is out of step. The history comes
 * from /account-details, so `details` is not read here.
 */
const AppAccount = AccountWithDetailsDto.omit({ details: true })
  .partial()
  .required({ id: true, type: true, balance: true })
  .loose();
export const AppAccountList = AppAccount.array();
/** A monthly row: which account, which month and its value are needed; the rest may be absent. */
const AppAccountDetail = AccountDetailDto.partial()
  .required({ accountId: true, year: true, month: true, value: true })
  .loose();
export const AppAccountDetailList = AppAccountDetail.array();
/** The check-in months, unknown fields ignored. */
export const AppCheckIns = SnapshotCheckInsResponse.loose();

export type Accounts = ReturnType<typeof AppAccountList.parse>;
export type AccountDetails = ReturnType<typeof AppAccountDetailList.parse>;
/** The profile, from the one profile query (`profile.ts`, E12 S9). Loose, so Home's cards parses
 * its own facts from the same cached answer (`parseStripProfile` in `budget.ts`). */
type UserProfile = AppProfile;
type CheckIns = ReturnType<typeof AppCheckIns.parse>;

/** Thrown when there is no API client (a misconfigured build): reads as any load failure. */
class NoApiClientError extends Error {
  constructor() {
    super("No API client");
    this.name = "NoApiClientError";
  }
}

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new NoApiClientError();
  }
  return api;
}

export interface CheckInQueries {
  /** The open accounts: what every page of today's figures reads. */
  accounts: { data?: Accounts; error: unknown; isFetching: boolean };
  /**
   * The accounts the person closed, for the pages that look back: £0 today, their months kept.
   * Empty with none, and until the accounts are read.
   */
  closedAccounts: Accounts;
  details: { data?: AccountDetails; error: unknown; isFetching: boolean };
  /** Null: the backend answered with no profile (a person who has not set up yet). */
  profile: { data?: UserProfile | null; error: unknown; isFetching: boolean };
  checkIns: { data?: CheckIns; error: unknown; isFetching: boolean };
  /** Fetches whatever failed again. */
  refetch: () => void;
  /**
   * Pull to refresh: every read is fetched again. What is on screen stays while it runs, and a
   * failed refresh keeps it (a read with data never shows as failed). Never rejects.
   */
  refreshAll: () => Promise<void>;
}

/** `GET /accounts`, cached under one key for the check-in, Home and Settings. */
const accountsQuery = (api: ApiClient | null) => ({
  queryKey: queryKeys.accounts(),
  // The history comes from /account-details, so the account list carries none.
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    need(api).request("/accounts", {
      schema: AppAccountList,
      query: { details: "none" },
      signal,
    }),
});

const accountDetailsQuery = (api: ApiClient | null) => ({
  queryKey: queryKeys.accountDetails(),
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    need(api).request("/account-details", { schema: AppAccountDetailList, signal }),
});

const openAccounts = (rows: Accounts): Accounts => splitClosedAccounts(rows).open;

/** The open accounts then the closed ones, each as `splitClosedAccounts` gives it. */
const openThenClosed = (rows: Accounts): Accounts => {
  const { open, closed } = splitClosedAccounts(rows);
  return [...open, ...closed];
};

/**
 * The open accounts on their own, for Settings' net worth choices (E12 S9): the same cached read
 * the check-in makes. `enabled: false` (restored offline) sends nothing.
 */
export function useAccounts({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ ...accountsQuery(useApi()), enabled, select: openAccounts });
}

/**
 * The closed accounts too, for the tax pages: a jointly owned rental sold and closed this year
 * still sets the person's share of its records.
 */
export function useAccountsWithClosed({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ ...accountsQuery(useApi()), enabled, select: openThenClosed });
}

export function useReadAccounts() {
  const queryClient = useQueryClient();
  return () => queryClient.getQueryData<Accounts>(queryKeys.accounts()) ?? NO_ACCOUNTS;
}

export function useAccountDetails({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ ...accountDetailsQuery(useApi()), enabled });
}

/** One empty list, so a page with none closed is not worked out again on every render. */
const NO_ACCOUNTS: Accounts = [];

/** The four reads the check-in and its row need, in parallel and cached under one key each. */
export function useCheckInQueries(): CheckInQueries {
  const api = useApi();
  const [accounts, details, profile, checkIns] = useQueries({
    queries: [
      accountsQuery(api),
      accountDetailsQuery(api),
      {
        queryKey: queryKeys.userProfile(),
        queryFn: ({ signal }: { signal: AbortSignal }) => fetchProfile(api, signal),
      },
      {
        queryKey: queryKeys.checkIns(),
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          need(api).request("/snapshots/check-ins", { schema: AppCheckIns, signal }),
      },
    ],
  });
  const rows = accounts.data;
  const split = useMemo(() => (rows ? splitClosedAccounts(rows) : null), [rows]);
  return {
    accounts: { data: split?.open, error: accounts.error, isFetching: accounts.isFetching },
    closedAccounts: split?.closed ?? NO_ACCOUNTS,
    details,
    profile,
    checkIns,
    refetch: () => {
      for (const q of [accounts, details, profile, checkIns]) {
        if (q.isError) {
          void q.refetch();
        }
      }
    },
    refreshAll: () =>
      Promise.all([accounts, details, profile, checkIns].map((q) => q.refetch())).then(
        () => undefined,
      ),
  };
}

export interface SnapshotCondition {
  ifMatch?: string;
  ifNoneMatch?: "*";
}

/**
 * `PUT /snapshots/:month` with an engine-built payload, under `condition` (`snapshotCondition`,
 * BE-16) when given: Flump then refuses (412) a figure changed, or recorded, since the month was
 * read. Throws a BackendError on failure.
 */
export async function putSnapshot(
  api: ApiClient | null,
  month: string,
  payload: SnapshotPayload,
  condition: SnapshotCondition = {},
) {
  const body = UpsertSnapshotRequest.parse(payload);
  return need(api).request(`/snapshots/${encodeURIComponent(month)}`, {
    method: "PUT",
    body,
    schema: UpsertSnapshotResponse,
    ...condition,
  });
}

export function invalidateBalances(queryClient: QueryClient): Promise<void> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.accounts() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.accountDetails() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.checkIns() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.householdRetirement() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.householdBudget() }),
  ]).then(() => undefined);
}

export const isMonthConflict = (error: unknown) =>
  error instanceof BackendError && error.status === 412;

export async function readMonthAgain(
  queryClient: QueryClient,
): Promise<{ accounts: Accounts; details: AccountDetails } | null> {
  await invalidateBalances(queryClient);
  const fresh = <T>(key: QueryKey) => {
    const state = queryClient.getQueryState<T>(key);
    return state?.status === "success" && !state.isInvalidated ? state.data : undefined;
  };
  const accounts = fresh<Accounts>(queryKeys.accounts());
  const details = fresh<AccountDetails>(queryKeys.accountDetails());
  return accounts && details ? { accounts: openThenClosed(accounts), details } : null;
}

/** Reads the check-in's data again when the screen using it closes (web's `takeDirty` refresh). */
export function useRefreshCheckInOnLeave(): void {
  const queryClient = useQueryClient();
  useEffect(() => () => void invalidateBalances(queryClient), [queryClient]);
}
