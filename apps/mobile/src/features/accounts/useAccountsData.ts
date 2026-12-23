/**
 * The accounts list, an account's page and net worth history (E12 S6, plan 9.9), each as one
 * state: loading, not set up, an error with the reason and a way to try again, or ready. All three
 * read the check-in's four queries (`useCheckInData`), shared with Home by query key, so they make
 * no request of their own and a move between them never shows loading again.
 */
import { useMemo } from "react";
import { useCheckInQueries } from "../../data/checkIn";
import { useCheckInData } from "../check-in/useCheckInData";
import type { CheckInDataState } from "../check-in/useCheckInData";
import {
  buildAccountDetail,
  buildAccountsList,
  buildClosedRows,
  buildNetWorthHistory,
} from "./accountsModel";
import type {
  AccountDetail,
  AccountsList,
  AppAccount,
  AppAccountMonth,
  ClosedAccountRow,
  NetWorthHistory,
} from "./accountsModel";
import { buildYourYear } from "./yourYearModel";
import type { YourYearView } from "./yourYearModel";

type DataState<T> =
  | { status: "loading" }
  | { status: "notSetUp" }
  | Extract<CheckInDataState, { status: "error" }>
  | ({ status: "ready" } & T);

/**
 * The list; `list` is null with no open account (the empty state, never £0). `closed` are the ones
 * the person closed, shown under it.
 */
export type AccountsListState = DataState<{
  list: AccountsList | null;
  closed: ReadonlyArray<ClosedAccountRow>;
}>;
/** One account; `detail` is null when no account has that id. */
export type AccountDetailState = DataState<{ detail: AccountDetail | null }>;
export type NetWorthHistoryState = DataState<{ history: NetWorthHistory }>;

/** "Your year"; `view` is null with no month recorded yet. */
export type YourYearState = DataState<{
  view: YourYearView | null;
  hidden: ReadonlyArray<string> | null;
}>;

type Ready = Extract<CheckInDataState, { status: "ready" }>["inputs"];

/**
 * The profile's own home estimate, read loosely: the profile read keeps fields it does not name,
 * and an older backend may not send it. Only a positive number counts; nothing is worked out.
 */
function homeValueOf(profile: unknown): number | null {
  const value =
    typeof profile === "object" && profile !== null && "homeValue" in profile
      ? profile.homeValue
      : undefined;
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

/** The ready inputs, the raw rows and the pull-to-refresh read, for one screen's state. */
function useReadyRows(now: () => Date) {
  const checkIn = useCheckInData(now);
  const { accounts, closedAccounts, details, profile, refreshAll } = useCheckInQueries();
  const ready: Ready | null = checkIn.status === "ready" ? checkIn.inputs : null;
  return {
    checkIn,
    ready,
    accounts: accounts.data as ReadonlyArray<AppAccount> | undefined,
    closed: closedAccounts as ReadonlyArray<AppAccount>,
    details: details.data as ReadonlyArray<AppAccountMonth> | undefined,
    homeValue: homeValueOf(profile.data),
    yourYearHidden: profile.data?.yourYearHidden ?? null,
    refresh: refreshAll,
  };
}

function notReady(checkIn: CheckInDataState) {
  return checkIn.status === "ready" ? null : checkIn;
}

/** A read's state and its pull to refresh. */
type WithRefresh<State> = { state: State; refresh: () => Promise<void> };

export function useAccountsList(
  now: () => Date = () => new Date(),
): WithRefresh<AccountsListState> {
  const { checkIn, ready, accounts, closed, details, homeValue, refresh } = useReadyRows(now);
  const list = useMemo(
    () =>
      ready && accounts && details
        ? buildAccountsList(accounts, details, ready.basis, ready.month, homeValue, closed)
        : null,
    [ready, accounts, closed, details, homeValue],
  );
  const closedRows = useMemo(() => buildClosedRows(closed), [closed]);
  return { state: notReady(checkIn) ?? { status: "ready", list, closed: closedRows }, refresh };
}

export function useAccountDetail(
  id: string,
  now: () => Date = () => new Date(),
): WithRefresh<AccountDetailState> {
  const { checkIn, ready, accounts, closed, details, refresh } = useReadyRows(now);
  const detail = useMemo(
    () =>
      ready && accounts && details
        ? buildAccountDetail(id, [...accounts, ...closed], details, ready.basis, ready.month)
        : null,
    [id, ready, accounts, closed, details],
  );
  return { state: notReady(checkIn) ?? { status: "ready", detail }, refresh };
}

export function useNetWorthHistory(
  now: () => Date = () => new Date(),
): WithRefresh<NetWorthHistoryState> {
  const { checkIn, ready, accounts, closed, details, refresh } = useReadyRows(now);
  const history = useMemo(
    () =>
      ready && accounts && details
        ? buildNetWorthHistory({
            accounts: [...accounts, ...closed],
            details,
            basis: ready.basis,
            currentMonth: ready.month,
            today: ready.today,
            checkInDay: ready.checkInDay,
            latestCompletedMonth: ready.latestCompletedMonth,
          })
        : null,
    [ready, accounts, closed, details],
  );
  const waiting = notReady(checkIn);
  if (waiting) {
    return { state: waiting, refresh };
  }
  return history
    ? { state: { status: "ready", history }, refresh }
    : { state: { status: "loading" }, refresh };
}

/** One calendar year (the latest recorded for null) and the parts of the page the person hid. */
export function useYourYear(
  year: number | null,
  now: () => Date = () => new Date(),
): WithRefresh<YourYearState> {
  const { checkIn, ready, accounts, closed, details, yourYearHidden, refresh } = useReadyRows(now);
  const view = useMemo(
    () =>
      ready && accounts && details
        ? buildYourYear({
            accounts: [...accounts, ...closed],
            details,
            basis: ready.basis,
            currentMonth: ready.month,
            year,
          })
        : null,
    [ready, accounts, closed, details, year],
  );
  return {
    state: notReady(checkIn) ?? { status: "ready", view, hidden: yourYearHidden },
    refresh,
  };
}
