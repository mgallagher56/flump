/**
 * A monthly check-in kept on the phone while offline (11 December 2026), as one waiting edit per
 * month (`outbox.ts`). Each account's balance for the month is one field, named by the account's
 * id and held as Flump stores it (a debt as minus what is owed), so it is compared with the saved
 * month field by field: an account changed only here goes through, one changed only elsewhere
 * keeps that value, and only an account changed both ways to different figures asks the person.
 *
 * The other fields are not compared: how each figure was given (`source:<id>`), and the check-in
 * flags (`checkIn`, `complete`), which only ever turn on, so later saves of the month fold in.
 *
 * Its version is the `If-Match` list `PUT /snapshots/:month` takes (BE-16): the ETag of every row
 * of the month this phone had read, so the server refuses (412) a row changed since.
 */
import {
  etagFor,
  parseEtagList,
  SnapshotWriteSource,
  UpsertSnapshotRequest,
  Uuid,
} from "@flump/api-contract";
import type { UpsertSnapshotResponse } from "@flump/api-contract";
import { getUkCalendarDate, isDebtAccountType } from "@flump/finance-engine/check-in";
import type { CheckInStep, SnapshotPayload } from "@flump/finance-engine/check-in";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type {
  AppAccountDetailList,
  AppAccountList,
  AppCheckIns,
  SnapshotCondition,
} from "./checkIn";
import { rowValueName } from "./outbox";
import type { EditFields, FieldValue, QueuedEdit, WrittenValue } from "./outbox";
import { queryKeys } from "./queryKeys";

type Details = ReturnType<typeof AppAccountDetailList.parse>;
type Accounts = ReturnType<typeof AppAccountList.parse>;
type CheckIns = ReturnType<typeof AppCheckIns.parse>;

const detailsKey = queryKeys.accountDetails();
const accountsKey = queryKeys.accounts();
const checkInsKey = queryKeys.checkIns();

/** The cached reads a kept check-in shows in. */
export const CHECK_IN_KEYS: ReadonlyArray<QueryKey> = [detailsKey, accountsKey, checkInsKey];

/** What a kept check-in is to: its month, as no row has an id of its own. */
export const checkInTarget = (month: string) => `check-in-${month}`;

/** The month a kept check-in is to, or null when `target` is not one. */
export function checkInMonthOf(target: string): string | null {
  const match = /^check-in-(\d{4}-\d{2})$/.exec(target);
  return match?.[1] ?? null;
}

/** Whether a field of a kept check-in is an account's balance (named by the account's id). */
export const isAccountField = (field: string) => Uuid.safeParse(field).success;

const sourceField = (accountId: string) => `source:${accountId}`;

/** Whether a field says how a figure was given: no month row as read holds it. */
export const isSourceField = (field: string) => field.startsWith("source:");

/**
 * The figure as Flump stores it, by the server's own rule (`normalizeStoredBalance`): a debt type
 * (a student loan too, which the check-in asks for as a balance) as minus what is owed, any other
 * account as given. So a kept figure is compared with the saved one in the same sign.
 */
type StepSign = Pick<CheckInStep, "accountId" | "isLiability"> & Partial<Pick<CheckInStep, "type">>;

const asStored = (step: StepSign | undefined, value: number) =>
  (step?.isLiability === true || isDebtAccountType(step?.type)) && value !== 0
    ? -Math.abs(value)
    : value;

function splitMonth(month: string) {
  const [year = 0, monthNumber = 0] = month.split("-").map(Number);
  return { year, month: monthNumber };
}

const inMonth = (month: string) => {
  const target = splitMonth(month);
  return (row: { year: number | string; month: number | string }) =>
    Number(row.year) === target.year && Number(row.month) === target.month;
};

/** The `If-Match` list for the month's rows held in `rows`, or null when none has a version. */
export function monthVersion(rows: Details | undefined, month: string): string | null {
  const etags = new Set<string>();
  for (const row of (rows ?? []).filter(inMonth(month))) {
    const version = row.updatedAt;
    if (typeof version === "string" && !Number.isNaN(Date.parse(version))) {
      etags.add(etagFor(version));
    }
  }
  return etags.size > 0 ? [...etags].join(", ") : null;
}

/** Each account's figure for the month as `rows` hold it. */
export function monthFigures(
  rows: ReadonlyArray<Pick<Details[number], "accountId" | "year" | "month" | "value">> | undefined,
  month: string,
): EditFields {
  const figures: Record<string, FieldValue> = {};
  for (const row of (rows ?? []).filter(inMonth(month))) {
    const value = Number(row.value);
    if (Number.isFinite(value)) {
      figures[row.accountId] = value;
    }
  }
  return figures;
}

/** The London month, "YYYY-MM", at `at` on the phone's clock: Flump's month for a balance update. */
export const londonMonth = (at: number) => getUkCalendarDate(new Date(at)).slice(0, 7);

/** The shared name of an account's figure for one month (`WrittenValue`). */
export const monthValueName = (accountId: string, month: string) => `month:${accountId}:${month}`;

/**
 * What a check-in set once it landed at `landedAt`: each account's figure for its month, its other
 * fields as its own, and, when that month is the London month it landed in, each account's balance,
 * which follows that figure.
 */
export function checkInWrites(edit: QueuedEdit, landedAt: number): ReadonlyArray<WrittenValue> {
  const month = checkInMonthOf(edit.target);
  const thisMonth = month !== null && month === londonMonth(landedAt);
  return Object.entries(edit.body).flatMap(([field, value]): Array<WrittenValue> => {
    if (month === null || !isAccountField(field)) {
      return [{ name: rowValueName(edit.kind, edit.target, field), field, value }];
    }
    const figure = { name: monthValueName(field, month), field, value };
    return thisMonth
      ? [figure, { name: rowValueName("account.update", field, "balance"), from: field, value }]
      : [figure];
  });
}

/**
 * A check-in save as a change to keep: each answer's figure as Flump stores it, how it was given,
 * the flags, the figures it replaced and the version of the month this phone had read.
 */
export function checkInEdit(
  queryClient: QueryClient,
  month: string,
  payload: SnapshotPayload,
  steps: ReadonlyArray<StepSign>,
  rows: Details | undefined = queryClient.getQueryData<Details>(detailsKey),
): Omit<QueuedEdit, "queuedAt" | "id"> {
  const saved = monthFigures(rows, month);
  const body: Record<string, FieldValue> = {};
  const base: Record<string, FieldValue> = {};
  for (const value of payload.values) {
    const step = steps.find((candidate) => candidate.accountId === value.accountId);
    body[value.accountId] = asStored(step, value.value);
    if (value.source) {
      body[sourceField(value.accountId)] = value.source;
    }
    base[value.accountId] = saved[value.accountId] ?? null;
  }
  if (payload.checkIn === true) {
    body.checkIn = true;
  }
  if (payload.complete === true) {
    body.complete = true;
  }
  return {
    kind: "checkIn.save",
    target: checkInTarget(month),
    body,
    base,
    version: monthVersion(rows, month),
  };
}

/** The `PUT /snapshots/:month` body a kept check-in sends, checked by the contract. */
export function snapshotRequest(body: EditFields) {
  const values: Array<{ accountId: string; value: number; source?: SnapshotWriteSource }> = [];
  for (const [field, value] of Object.entries(body)) {
    if (!isAccountField(field) || typeof value !== "number") {
      continue;
    }
    const source = SnapshotWriteSource.safeParse(body[sourceField(field)]);
    values.push(
      source.success
        ? { accountId: field, value, source: source.data }
        : { accountId: field, value },
    );
  }
  return UpsertSnapshotRequest.parse({
    values,
    ...(body.checkIn === true && { checkIn: true }),
    ...(body.complete === true && { complete: true }),
  });
}

/**
 * The `If-Match` to send for a kept version, or none when it is not a list of Flump's ETags (too
 * long, say). A kept check-in with none is read against the saved month before it goes
 * (`sentVersion`, `firstSaveUnchecked` in `outbox.ts`), never sent blind.
 */
export function snapshotIfMatch(version: string | null | undefined): string | undefined {
  return typeof version === "string" && parseEtagList(version) ? version : undefined;
}

export function snapshotCondition(
  version: string | null | undefined,
  noneRead: boolean,
): SnapshotCondition {
  const ifMatch = snapshotIfMatch(version);
  if (ifMatch) {
    return { ifMatch };
  }
  return noneRead ? { ifNoneMatch: "*" } : {};
}

export function monthAsRead(
  rows: Details | undefined,
  month: string,
  accountIds: ReadonlySet<string>,
) {
  const own = (rows ?? []).filter((row) => accountIds.has(row.accountId) && inMonth(month)(row));
  return {
    figures: monthFigures(own, month),
    unversioned: own.some((row) => !row.updatedAt),
    condition: snapshotCondition(
      monthVersion(own, month),
      rows !== undefined && own.length === 0 && accountIds.size > 0,
    ),
  };
}

export function changedUnseen(
  edit: Pick<QueuedEdit, "body">,
  read: EditFields,
  shown: (accountId: string) => FieldValue | undefined,
): boolean {
  return Object.keys(edit.body)
    .filter(isAccountField)
    .some((id) => {
      const figure = read[id] ?? null;
      return figure !== (shown(id) ?? null) && figure !== edit.body[id];
    });
}

export function replacesNone(edit: Pick<QueuedEdit, "body" | "base">): boolean {
  const accounts = Object.keys(edit.body).filter(isAccountField);
  return accounts.length > 0 && accounts.every((id) => edit.base?.[id] === null);
}

/**
 * The check-in flags as Flump has them for `month`: started or finished only when the latest
 * started or finished month is this one (an older month's own state is not read).
 */
export function monthFlags(checkIns: CheckIns, month: string): EditFields {
  const complete = checkIns.latestCompletedMonth === month;
  const started = complete || checkIns.latestStartedMonth === month;
  return { ...(started && { checkIn: true }), ...(complete && { complete: true }) };
}

/**
 * A kept check-in without the accounts not in `accounts` (deleted elsewhere): their figures, how
 * each was given and the figures they replaced go. Null when nothing is left to send: no figure,
 * and no finish.
 */
export function withoutDeleted(edit: QueuedEdit, accounts: Accounts): QueuedEdit | null {
  const known = new Set(accounts.map((account) => String(account.id).toLowerCase()));
  const gone = (field: string) => {
    const id = isSourceField(field) ? field.slice("source:".length) : field;
    return isAccountField(id) && !known.has(id.toLowerCase());
  };
  const keep = (fields: EditFields | undefined) =>
    Object.fromEntries(Object.entries(fields ?? {}).filter(([field]) => !gone(field)));
  const body = keep(edit.body);
  if (!Object.keys(body).some(isAccountField) && body.complete !== true) {
    return null;
  }
  return { ...edit, body, ...(edit.base && { base: keep(edit.base) }) };
}

/** Rewrites one cached read when it is there, keeping its own time when asked. */
function rewrite<T>(
  queryClient: QueryClient,
  key: QueryKey,
  change: (data: T) => T,
  keepTime: boolean,
) {
  const data = queryClient.getQueryData<T>(key);
  if (data === undefined) {
    return;
  }
  const updatedAt = keepTime ? queryClient.getQueryState(key)?.dataUpdatedAt : undefined;
  queryClient.setQueryData<T>(key, change(data), updatedAt ? { updatedAt } : undefined);
}

const monthIndex = (row: { year: number | string; month: number | string }) =>
  Number(row.year) * 12 + Number(row.month);

/**
 * Each account's balance follows its newest recorded month, as Flump keeps it: a figure for the
 * newest month moves it, one for an older month under a newer one leaves it.
 */
function balancesFromMonths(
  queryClient: QueryClient,
  accountIds: ReadonlyArray<string>,
  keepTime: boolean,
) {
  const rows = queryClient.getQueryData<Details>(detailsKey) ?? [];
  const newest = new Map<string, number>();
  for (const id of accountIds) {
    const own = rows.filter((row) => row.accountId === id);
    const latest = own.reduce<(typeof own)[number] | null>(
      (best, row) => (best === null || monthIndex(row) > monthIndex(best) ? row : best),
      null,
    );
    const value = Number(latest?.value);
    if (latest && Number.isFinite(value)) {
      newest.set(id, value);
    }
  }
  if (newest.size === 0) {
    return;
  }
  rewrite<Accounts>(
    queryClient,
    accountsKey,
    (accounts) =>
      accounts.map((account) => {
        const balance = newest.get(account.id);
        return balance === undefined ? account : { ...account, balance };
      }),
    keepTime,
  );
}

const later = (a: string | null | undefined, b: string) =>
  typeof a === "string" && a.localeCompare(b) >= 0 ? a : b;

/** An account's figure for the month (null: no row) and how it was given. */
interface Figure {
  value: number | null;
  source?: SnapshotWriteSource;
}

/** Writes each account's figure into the month's cached rows. */
function writeFigures(
  queryClient: QueryClient,
  month: string,
  figures: ReadonlyMap<string, Figure>,
  keepTime: boolean,
) {
  const { year, month: monthNumber } = splitMonth(month);
  const isMonth = inMonth(month);
  rewrite<Details>(
    queryClient,
    detailsKey,
    (rows) => {
      const next: Details = [];
      const written = new Set<string>();
      for (const row of rows) {
        const figure = isMonth(row) ? figures.get(row.accountId) : undefined;
        if (!figure) {
          next.push(row);
          continue;
        }
        written.add(row.accountId);
        if (figure.value !== null) {
          next.push({
            ...row,
            value: figure.value,
            updatedAt: undefined,
            ...(figure.source && { source: figure.source }),
          });
        }
      }
      for (const [accountId, figure] of figures) {
        if (!written.has(accountId) && figure.value !== null) {
          next.push({
            accountId,
            year,
            month: monthNumber,
            value: figure.value,
            ...(figure.source && { source: figure.source }),
          });
        }
      }
      return next;
    },
    keepTime,
  );
  balancesFromMonths(queryClient, [...figures.keys()], keepTime);
}

type DetailRow = Details[number];

/**
 * Kept on a month row a waiting balance update shows: which edit, which month, and the row as it
 * was before (null: the update added the row), so a dropped update puts back exactly what it wrote
 * over, offline too, where the row cannot be read again.
 */
interface ShownBalance {
  edit: string;
  month: string;
  saved: DetailRow | null;
}

const SHOWN_BALANCE = "shownBalance";

function shownBalanceOf(row: DetailRow): ShownBalance | null {
  const shown: unknown = row[SHOWN_BALANCE];
  if (typeof shown !== "object" || shown === null) {
    return null;
  }
  const { edit, month, saved } = shown as Partial<ShownBalance>;
  return typeof edit === "string" && typeof month === "string" && saved !== undefined
    ? { edit, month, saved }
    : null;
}

/** The rows with `editId`'s shown figure (in a month other than `keepMonth`) put back as they were. */
function unshowBalance(
  rows: Details,
  accountId: string,
  editId: string,
  keepMonth: string | null,
): Details {
  const next: Details = [];
  for (const row of rows) {
    const shown = row.accountId === accountId ? shownBalanceOf(row) : null;
    const own = shown?.edit === editId && shown.month !== keepMonth && inMonth(shown.month)(row);
    if (!own) {
      next.push(row);
    } else if (shown.saved !== null) {
      next.push(shown.saved);
    }
  }
  return next;
}

/**
 * Shows a kept balance update as Flump records it when it lands (`upsertCurrentMonthHistory`): the
 * account's figure for the London month at `at`, dated that London day, given by hand, no longer
 * an import's, saved at `at`. So the account's date line and the check-in read the new figure as
 * this month's, as they do online. The row as it was is kept on it for `hideBalanceMonth`.
 */
export function showBalanceMonth(
  queryClient: QueryClient,
  editId: string,
  accountId: string,
  value: number,
  at: number,
  keepTime: boolean,
) {
  const asOfDate = getUkCalendarDate(new Date(at));
  const month = asOfDate.slice(0, 7);
  const { year, month: monthNumber } = splitMonth(month);
  const isMonth = inMonth(month);
  const shown = {
    value,
    asOfDate,
    source: "manual" as const,
    importBatchId: null,
    updatedAt: new Date(at).toISOString(),
  };
  // One shown before the London month turned is put back: Flump writes only this month's.
  rewrite<Details>(
    queryClient,
    detailsKey,
    (all) => {
      const rows = unshowBalance(all, accountId, editId, month);
      const mark = (saved: DetailRow | null) => ({
        [SHOWN_BALANCE]: { edit: editId, month, saved } satisfies ShownBalance,
      });
      return rows.some((row) => row.accountId === accountId && isMonth(row))
        ? rows.map((row) =>
            row.accountId === accountId && isMonth(row)
              ? // Shown again (or over another waiting update), the row as Flump saved it is kept.
                { ...row, ...shown, ...mark(shownBalanceOf(row)?.saved ?? row) }
              : row,
          )
        : [...rows, { accountId, year, month: monthNumber, ...shown, ...mark(null) }];
    },
    keepTime,
  );
}

/**
 * Takes a dropped balance update's month figure back out: the row it showed in its month put back
 * as it was (one it added goes), so the screens drop it at once, offline too.
 */
export function hideBalanceMonth(queryClient: QueryClient, editId: string, accountId: string) {
  rewrite<Details>(
    queryClient,
    detailsKey,
    (rows) => unshowBalance(rows, accountId, editId, null),
    false,
  );
}

/** The figures a kept check-in holds, by account. */
function keptFigures(body: EditFields) {
  const figures = new Map<string, Figure>();
  for (const [field, value] of Object.entries(body)) {
    if (isAccountField(field) && typeof value === "number") {
      const source = SnapshotWriteSource.safeParse(body[sourceField(field)]);
      figures.set(field, source.success ? { value, source: source.data } : { value });
    }
  }
  return figures;
}

/**
 * Shows a kept check-in in the cached reads: its figures in the month's rows and the balances, and
 * the month as started (and finished, once it is), so the check-in, Home and Accounts follow.
 */
export function showCheckIn(queryClient: QueryClient, edit: QueuedEdit, keepTime: boolean) {
  const month = checkInMonthOf(edit.target);
  if (!month) {
    return;
  }
  const figures = keptFigures(edit.body);
  writeFigures(queryClient, month, figures, keepTime);
  const started = edit.body.checkIn === true && figures.size > 0;
  const complete = edit.body.complete === true;
  if (!started && !complete) {
    return;
  }
  rewrite<CheckIns>(
    queryClient,
    checkInsKey,
    (months) => ({
      ...months,
      latestStartedMonth: later(months.latestStartedMonth, month),
      ...(complete && { latestCompletedMonth: later(months.latestCompletedMonth, month) }),
    }),
    keepTime,
  );
}

/**
 * Takes a kept check-in back out: each figure back to the one it replaced (a row it added goes).
 * The check-in months are read again by the caller, as which month was started is not kept here.
 */
export function hideCheckIn(queryClient: QueryClient, edit: QueuedEdit) {
  const month = checkInMonthOf(edit.target);
  if (!month) {
    return;
  }
  const figures = new Map<string, Figure>();
  for (const field of Object.keys(edit.body).filter(isAccountField)) {
    const replaced = edit.base?.[field];
    figures.set(field, { value: typeof replaced === "number" ? replaced : null });
  }
  writeFigures(queryClient, month, figures, false);
}

/**
 * Writes Flump's answer to a check-in saved online into the month's cached rows, so a change kept
 * on this phone later in the same check-in replaces these figures, not the ones read before. The
 * answer carries no row versions, so those rows lose theirs: a later send is checked again (412)
 * and merged, never written over a figure saved since.
 */
export function landSnapshot(queryClient: QueryClient, saved: UpsertSnapshotResponse) {
  const isMonth = inMonth(saved.month);
  const written = new Set(saved.values.map((value) => value.accountId));
  rewrite<Details>(
    queryClient,
    detailsKey,
    (rows) => rows.filter((row) => !(isMonth(row) && written.has(row.accountId))),
    true,
  );
  const figures = new Map<string, Figure>(
    saved.values.map((value) => [
      value.accountId,
      { value: Number(value.value), source: value.source },
    ]),
  );
  writeFigures(queryClient, saved.month, figures, true);
}
