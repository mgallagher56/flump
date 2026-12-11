/**
 * How each kind of offline edit is sent and shown (`outbox.ts`). Every send goes through the same
 * request function the online save uses, so the body is parsed by the same strict contract schema
 * and nothing the backend would refuse leaves the phone. Each kind reads its body back through
 * that schema before it touches a cached read, so a row is only ever changed to values that fit.
 */
import {
  CreateBudgetEntryRequest,
  UpdateAccountRequest,
  UpdateBudgetEntryRequest,
} from "@flump/api-contract";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { patchAccount } from "./accountWrites";
import { AppBudgetEntryList, createBudgetEntry, updateBudgetEntry } from "./budget";
import type { AppBudgetEntry } from "./budget";
import { AppAccountList } from "./checkIn";
import { fieldValues } from "./outbox";
import type { EditKind, EditKindSpec, QueuedEdit, SavedRow, Sent } from "./outbox";
import { queryKeys } from "./queryKeys";
import { writeAnswer } from "./writeAnswer";

type BudgetRows = ReadonlyArray<AppBudgetEntry>;
type AccountRows = ReturnType<typeof AppAccountList.parse>;

const budgetKey = queryKeys.budgetEntries();
const accountsKey = queryKeys.accounts();

/** Rewrites one cached read when it is there, keeping its time when one is given. */
function rewrite<T>(
  queryClient: QueryClient,
  key: QueryKey,
  change: (data: T) => T,
  updatedAt?: number,
) {
  const data = queryClient.getQueryData<T>(key);
  if (data === undefined) {
    return;
  }
  queryClient.setQueryData<T>(
    key,
    change(data),
    updatedAt === undefined ? undefined : { updatedAt },
  );
}

/** The row's version, as sent back with `If-Match`. */
const versionOf = (row: { updatedAt?: string }) => row.updatedAt ?? null;

/** A budget row added offline: the add's body as a row, under its own id until Flump gives one. */
function addedRow(edit: QueuedEdit): AppBudgetEntry | null {
  const parsed = CreateBudgetEntryRequest.safeParse(edit.body);
  if (!parsed.success) {
    return null;
  }
  const { title, ...body } = parsed.data;
  return {
    ...body,
    name: body.name ?? title,
    id: edit.target,
    // The server's own defaults for an add that leaves them out.
    frequency: body.frequency ?? "monthly",
    isIncome: body.isIncome ?? false,
  };
}

/** Flump's answer to a budget save, written over the row it was for. */
function budgetSent(edit: QueuedEdit, saved: AppBudgetEntry): Sent {
  return {
    id: saved.id ?? null,
    version: versionOf(saved),
    land: (queryClient) =>
      writeAnswer<BudgetRows>(queryClient, budgetKey, (rows) =>
        (rows ?? []).map((row) => (row.id === edit.target ? saved : row)),
      ),
  };
}

const budgetAdd: EditKindSpec = {
  mode: "add",
  keys: [budgetKey],
  send: async (api, edit) =>
    budgetSent(
      edit,
      await createBudgetEntry(
        api,
        CreateBudgetEntryRequest.parse(edit.body),
        edit.idempotencyKey ?? edit.id,
      ),
    ),
  show(queryClient, edit, updatedAt) {
    const added = addedRow(edit);
    if (!added) {
      return;
    }
    rewrite<BudgetRows>(
      queryClient,
      budgetKey,
      (rows) =>
        rows.some((row) => row.id === edit.target)
          ? rows.map((row) => (row.id === edit.target ? added : row))
          : [...rows, added],
      updatedAt,
    );
  },
  hide(queryClient, edit) {
    rewrite<BudgetRows>(queryClient, budgetKey, (rows) =>
      rows.filter((row) => row.id !== edit.target),
    );
  },
};

/** The budget row with `fields` (a change, or the values it replaced) written over it. */
function budgetWith(
  queryClient: QueryClient,
  edit: QueuedEdit,
  fields: QueuedEdit["body"],
  updatedAt?: number,
) {
  const parsed = UpdateBudgetEntryRequest.safeParse(fields);
  if (!parsed.success) {
    return;
  }
  rewrite<BudgetRows>(
    queryClient,
    budgetKey,
    (rows) => rows.map((row) => (row.id === edit.target ? { ...row, ...parsed.data } : row)),
    updatedAt,
  );
}

const budgetUpdate: EditKindSpec = {
  mode: "update",
  keys: [budgetKey],
  send: async (api, edit) =>
    budgetSent(
      edit,
      await updateBudgetEntry(
        api,
        edit.target,
        UpdateBudgetEntryRequest.parse(edit.body),
        edit.version,
      ),
    ),
  show: (queryClient, edit, updatedAt) => budgetWith(queryClient, edit, edit.body, updatedAt),
  hide: (queryClient, edit) => budgetWith(queryClient, edit, edit.base ?? {}),
  async current(api, edit): Promise<SavedRow | null> {
    const rows = await api.request("/budget-entries", { schema: AppBudgetEntryList });
    const row = rows.find((candidate) => candidate.id === edit.target);
    if (!row) {
      return null;
    }
    const { land } = budgetSent(edit, row);
    return { fields: fieldValues(row) ?? {}, version: versionOf(row), land };
  },
};

/** The account with `fields` written over it. */
function accountWith(
  queryClient: QueryClient,
  edit: QueuedEdit,
  fields: QueuedEdit["body"],
  updatedAt?: number,
) {
  const parsed = UpdateAccountRequest.safeParse(fields);
  if (!parsed.success) {
    return;
  }
  // The server reads `currency: null` as "not given" (UpdateAccountRequest), so it changes nothing.
  const { currency, ...change } = parsed.data;
  const shown = currency ? { ...change, currency } : change;
  rewrite<AccountRows>(
    queryClient,
    accountsKey,
    (rows) => rows.map((row) => (row.id === edit.target ? { ...row, ...shown } : row)),
    updatedAt,
  );
}

/** Once an account change is with Flump: its months and the check-in months are read again. */
async function accountLanded(queryClient: QueryClient) {
  const keys: Array<QueryKey> = [accountsKey, queryKeys.accountDetails(), queryKeys.checkIns()];
  await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

/**
 * A change to an account (its balance from the quick update, or the edit form's fields), shown in
 * the accounts read while it waits.
 */
const accountUpdate: EditKindSpec = {
  mode: "update",
  keys: [accountsKey],
  async send(api, edit): Promise<Sent> {
    await patchAccount(api, edit.target, edit.body, edit.version);
    return { id: null, version: null, land: accountLanded };
  },
  show: (queryClient, edit, updatedAt) => accountWith(queryClient, edit, edit.body, updatedAt),
  hide: (queryClient, edit) => accountWith(queryClient, edit, edit.base ?? {}),
  async current(api, edit): Promise<SavedRow | null> {
    const rows = await api.request("/accounts", {
      schema: AppAccountList,
      query: { details: "none" },
    });
    const row = rows.find((candidate) => candidate.id === edit.target);
    return row
      ? { fields: fieldValues(row) ?? {}, version: versionOf(row), land: accountLanded }
      : null;
  },
};

export const OUTBOX_KINDS: Readonly<Record<EditKind, EditKindSpec>> = {
  "budget.add": budgetAdd,
  "budget.update": budgetUpdate,
  "account.update": accountUpdate,
};
