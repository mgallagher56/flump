/**
 * How each kind of offline edit is sent and shown (`outbox.ts`). Every send goes through the same
 * request function the online save uses, so the body is parsed by the same strict contract schema
 * and nothing the backend would refuse leaves the phone. Each kind reads its body back through
 * that schema before it touches a cached read, so a row is only ever changed to values that fit.
 */
import { isAreaClosed } from "@flump/api-client";
import {
  CreateBudgetEntryRequest,
  CreateWorkLogEntryRequest,
  UpdateAccountRequest,
  UpdateBudgetEntryRequest,
  UpdateProfileRequest,
  UpdateWorkLogEntryRequest,
  UpsertRetirementPlanRequest,
} from "@flump/api-contract";
import { closedMonthOf } from "@flump/finance-engine/check-in";
import { calculateWorkLogAmount } from "@flump/finance-engine/invoicing";
import { payFrequencyFromApi } from "@flump/finance-engine/pay";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { patchAccount } from "./accountWrites";
import { AppBudgetEntryList, createBudgetEntry, updateBudgetEntry } from "./budget";
import type { AppBudgetEntry } from "./budget";
import {
  AppAccountDetailList,
  AppAccountList,
  AppCheckIns,
  invalidateBalances,
  putSnapshot,
} from "./checkIn";
import {
  CHECK_IN_KEYS,
  checkInMonthOf,
  checkInWrites,
  hideBalanceMonth,
  hideCheckIn,
  isSourceField,
  londonMonth,
  monthFigures,
  monthFlags,
  monthValueName,
  monthVersion,
  showBalanceMonth,
  showCheckIn,
  replacesNone,
  snapshotCondition,
  snapshotIfMatch,
  snapshotRequest,
  withoutDeleted,
} from "./checkInEdit";
import { createWorkLogEntry, fetchAllWorkLogs, patchWorkLogEntry } from "./invoicing";
import type { AppWorkLogEntry } from "./invoicing";
import { fieldValues, isLocalRow, rowValueName } from "./outbox";
import type {
  EditFields,
  EditKind,
  EditKindSpec,
  QueuedEdit,
  SavedRow,
  Sent,
  WrittenValue,
} from "./outbox";
import { fetchProfile, patchProfile, profileBody, profileLanded } from "./profile";
import type { AppProfile } from "./profile";
import { queryKeys } from "./queryKeys";
import { AppRetirementPlan, fetchRetirementPlan, putRetirementPlan } from "./retirementPlan";
import { landCost, sendAddedCost } from "./splitCosts";
import { readKeptCost } from "./splitCostsKept";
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
const versionOf = (row: { updatedAt?: string | null }) => row.updatedAt ?? null;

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

/**
 * `rows` with Flump's saved row in place of the one shown for it, and never twice. An add whose
 * row is not shown (held back while a list read again was checked against Flump, `showIn`) is put
 * in front, unless that list already has it under Flump's id.
 */
function withSaved<T extends { id?: string | null }>(
  rows: ReadonlyArray<T> | undefined,
  target: string,
  saved: T,
): Array<T> {
  const list = rows ?? [];
  if (!list.some((row) => row.id === target)) {
    const isAdd = isLocalRow(target);
    return isAdd && !list.some((row) => row.id === saved.id) ? [saved, ...list] : [...list];
  }
  return list.flatMap((row) => {
    if (row.id === target) {
      return [saved];
    }
    return row.id === saved.id ? [] : [row];
  });
}

/** Flump's answer to a budget save, written over the row it was for. */
function budgetSent(edit: QueuedEdit, saved: AppBudgetEntry): Sent {
  return {
    id: saved.id ?? null,
    version: versionOf(saved),
    land: (queryClient) =>
      writeAnswer<BudgetRows>(queryClient, budgetKey, (rows) =>
        withSaved(rows, edit.target, saved),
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

/**
 * What an account change set once it landed at `landedAt`: its own fields and, for a new balance,
 * that month's figure too, as Flump records a balance update as the account's figure for the
 * London month it lands in (not the month it was kept in).
 */
function accountWrites(edit: QueuedEdit, landedAt: number): ReadonlyArray<WrittenValue> {
  const own = Object.entries(edit.body).map(([field, value]) => ({
    name: rowValueName(edit.kind, edit.target, field),
    field,
    value,
  }));
  const balance = edit.body.balance;
  if (typeof balance !== "number") {
    return own;
  }
  return [
    ...own,
    { name: monthValueName(edit.target, londonMonth(landedAt)), from: "balance", value: balance },
  ];
}

/** Once an account change is with Flump: its months and the check-in months are read again. */
async function accountLanded(queryClient: QueryClient) {
  const keys: Array<QueryKey> = [accountsKey, queryKeys.accountDetails(), queryKeys.checkIns()];
  await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

/**
 * A change to an account (its balance from the quick update, or the edit form's fields), shown in
 * the accounts read while it waits; a new balance also as this London month's figure, as Flump
 * records it, so the date lines read it as this month's.
 */
const accountUpdate: EditKindSpec = {
  mode: "update",
  keys: [accountsKey, queryKeys.accountDetails()],
  async send(api, edit): Promise<Sent> {
    await patchAccount(api, edit.target, edit.body, edit.version);
    return { id: null, version: null, land: accountLanded };
  },
  writes: accountWrites,
  show(queryClient, edit, updatedAt, at) {
    accountWith(queryClient, edit, edit.body, updatedAt);
    const balance = edit.body.balance;
    if (typeof balance === "number") {
      showBalanceMonth(queryClient, edit.id, edit.target, balance, at, updatedAt !== undefined);
    }
  },
  hide(queryClient, edit) {
    accountWith(queryClient, edit, edit.base ?? {});
    hideBalanceMonth(queryClient, edit.id, edit.target);
  },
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

type Profile = AppProfile | null;
const profileKey = queryKeys.userProfile();

/** The profile with `fields` written over it; nothing while no profile is held. */
function profileWith(queryClient: QueryClient, fields: EditFields, updatedAt?: number) {
  rewrite<Profile>(
    queryClient,
    profileKey,
    (profile) => (profile ? { ...profile, ...fields } : profile),
    updatedAt,
  );
}

/** Flump's answer to a profile change, over what was read (an older backend's answer leaves fields out). */
function profileLands(saved: AppProfile) {
  return (queryClient: QueryClient) => profileLanded(queryClient, saved, true);
}

/** How pay is set: the salary, the answers Flump works it out from and how often it arrives. */
const PAY_FIELDS = [
  "annualSalary",
  "payBasis",
  "hourlyRate",
  "usualHoursAWeek",
  "payDayAmount",
  "payFrequency",
  "paidTwiceAMonth",
  "payPaidFrom",
  "payCorrection",
];
/** What a change of pay says about itself, for the pay history: the profile never holds it. */
const PAY_NOTES: ReadonlySet<string> = new Set(["payPaidFrom", "payCorrection"]);
export const isPayNote = (field: string): boolean => PAY_NOTES.has(field);

/**
 * A change to pay and profile details (`PATCH /user-profile` with `If-Match`), shown in the one
 * profile read while it waits, so Pay, Pension, Profile and Home follow at once.
 */
const profileUpdate: EditKindSpec = {
  mode: "update",
  keys: [profileKey],
  // With no If-Match the backend finds or makes the profile and writes over it unchecked.
  firstSaveUnchecked: true,
  // Sent without the salary the person chose to keep, the rest of a pay answer would work out
  // another over it.
  together: PAY_FIELDS,
  oneAnswer: { fields: ["payFrequency", "paidTwiceAMonth"], of: payFrequencyFromApi },
  unread: isPayNote,
  // Pay put right, then new pay: two rows of the pay history.
  apart: (waiting, next) => waiting.payCorrection === true && next.payPaidFrom !== undefined,
  async send(api, edit): Promise<Sent> {
    const body = profileBody(UpdateProfileRequest.parse(edit.body), edit.base);
    const saved = await patchProfile(api, body, edit.version).catch((error: unknown) => {
      // The tax pot's area closed while the choice waited. Edits to the profile go as one, so the
      // others are sent without it: held together, a salary would wait for an area to open.
      // Clearing the account, or turning payments on account off, needs no area, so those still go.
      const { taxPotAccountId, taxPotPaymentsOnAccount, ...others } = body;
      const rest = {
        ...others,
        ...(taxPotAccountId === null ? { taxPotAccountId } : {}),
        ...(taxPotPaymentsOnAccount === false ? { taxPotPaymentsOnAccount } : {}),
      };
      const needsArea = Boolean(taxPotAccountId) || taxPotPaymentsOnAccount === true;
      if (!needsArea || !isAreaClosed(error) || Object.keys(rest).length === 0) {
        throw error;
      }
      return patchProfile(api, rest, edit.version);
    });
    return { id: null, version: versionOf(saved), land: profileLands(saved) };
  },
  show: (queryClient, edit, updatedAt) => profileWith(queryClient, edit.body, updatedAt),
  hide(queryClient, edit) {
    const base = edit.base ?? {};
    // Null here is a profile read before Flump had the field, which the profile takes only as false.
    const fields = base.paidTwiceAMonth === null ? { ...base, paidTwiceAMonth: false } : base;
    profileWith(queryClient, fields);
  },
  async current(api): Promise<SavedRow | null> {
    const profile = await fetchProfile(api);
    return profile
      ? {
          fields: fieldValues(profile) ?? {},
          version: versionOf(profile),
          land: profileLands(profile),
        }
      : null;
  },
};

const planKey = queryKeys.retirementPlan();

/**
 * The plan with `fields` (a change, or the values it replaced) written over it, each field as it
 * parses on its own: one that does not (a base read as null growth rates) is left as it is, and the
 * rest are still shown or put back.
 */
function planWith(queryClient: QueryClient, fields: EditFields, updatedAt?: number) {
  let accepted: EditFields = {};
  for (const [field, value] of Object.entries(fields)) {
    const next = { ...accepted, [field]: value };
    if (AppRetirementPlan.safeParse(next).success) {
      accepted = next;
    }
  }
  const parsed = AppRetirementPlan.safeParse(accepted);
  if (Object.keys(accepted).length === 0 || !parsed.success) {
    return;
  }
  rewrite<AppRetirementPlan>(
    queryClient,
    planKey,
    (plan) => ({ ...plan, ...parsed.data }),
    updatedAt,
  );
}

/** Flump's answer to a plan save: kept, then read again so the sealed copy follows. */
function planLands(saved: AppRetirementPlan) {
  return async (queryClient: QueryClient) => {
    queryClient.setQueryData<AppRetirementPlan>(planKey, saved);
    await queryClient.invalidateQueries({ queryKey: planKey, exact: true });
  };
}

/**
 * A change to the retirement plan (`PUT /retirement-plan`, which writes only the fields sent, with
 * `If-Match` once a plan is saved). Only the fields the person changed are kept, so a field
 * changed elsewhere and not here is never sent back over.
 */
const retirementPlanUpdate: EditKindSpec = {
  mode: "update",
  keys: [planKey],
  // With no If-Match the PUT is a first save, written unchecked.
  firstSaveUnchecked: true,
  async send(api, edit): Promise<Sent> {
    const saved = await putRetirementPlan(
      api,
      UpsertRetirementPlanRequest.parse(edit.body),
      edit.version,
    );
    return { id: null, version: versionOf(saved), land: planLands(saved) };
  },
  show: (queryClient, edit, updatedAt) => planWith(queryClient, edit.body, updatedAt),
  hide: (queryClient, edit) => planWith(queryClient, edit.base ?? {}),
  async current(api): Promise<SavedRow> {
    const plan = await fetchRetirementPlan(api);
    return { fields: fieldValues(plan) ?? {}, version: versionOf(plan), land: planLands(plan) };
  },
};

type WorkLogRows = ReadonlyArray<AppWorkLogEntry>;
const workLogsKey = queryKeys.workLogs();

/** Flump's answer to a work log save, written over the row it was for. */
function workLogSent(edit: QueuedEdit, saved: AppWorkLogEntry): Sent {
  return {
    id: saved.id,
    version: versionOf(saved),
    land: (queryClient) =>
      writeAnswer<WorkLogRows>(queryClient, workLogsKey, (rows) =>
        withSaved(rows, edit.target, saved),
      ),
  };
}

/**
 * A work log row added offline: the add's body as a row under its own id, its amount worked out
 * as Flump works it out (`calculateWorkLogAmount`, the backend's own), not yet on an invoice.
 */
function addedWorkLog(edit: QueuedEdit): AppWorkLogEntry | null {
  const parsed = CreateWorkLogEntryRequest.safeParse(edit.body);
  if (!parsed.success) {
    return null;
  }
  const body = parsed.data;
  return {
    id: edit.target,
    date: body.date,
    description: body.description,
    hoursWorked: body.hoursWorked,
    hourlyRate: body.hourlyRate,
    amount: calculateWorkLogAmount(body.hoursWorked, body.hourlyRate),
    clientName: body.clientName ?? null,
    // The server's own default for an add that leaves it out.
    incomeSource: body.incomeSource ?? "self-employed",
    invoiceId: null,
    notes: body.notes ?? null,
  };
}

const workLogAdd: EditKindSpec = {
  mode: "add",
  keys: [workLogsKey],
  send: async (api, edit) =>
    workLogSent(
      edit,
      await createWorkLogEntry(
        api,
        CreateWorkLogEntryRequest.parse(edit.body),
        edit.idempotencyKey ?? edit.id,
      ),
    ),
  show(queryClient, edit, updatedAt) {
    const added = addedWorkLog(edit);
    if (!added) {
      return;
    }
    rewrite<WorkLogRows>(
      queryClient,
      workLogsKey,
      (rows) =>
        rows.some((row) => row.id === edit.target)
          ? rows.map((row) => (row.id === edit.target ? added : row))
          : [added, ...rows],
      updatedAt,
    );
  },
  hide(queryClient, edit) {
    rewrite<WorkLogRows>(queryClient, workLogsKey, (rows) =>
      rows.filter((row) => row.id !== edit.target),
    );
  },
};

/** The work log row with `fields` written over it, its amount worked out again from both. */
function workLogWith(
  queryClient: QueryClient,
  edit: QueuedEdit,
  fields: EditFields,
  updatedAt?: number,
) {
  const parsed = UpdateWorkLogEntryRequest.safeParse(fields);
  if (!parsed.success) {
    return;
  }
  rewrite<WorkLogRows>(
    queryClient,
    workLogsKey,
    (rows) =>
      rows.map((row) => {
        if (row.id !== edit.target) {
          return row;
        }
        const next = { ...row, ...parsed.data };
        return { ...next, amount: calculateWorkLogAmount(next.hoursWorked, next.hourlyRate) };
      }),
    updatedAt,
  );
}

const workLogUpdate: EditKindSpec = {
  mode: "update",
  keys: [workLogsKey],
  send: async (api, edit) =>
    workLogSent(
      edit,
      await patchWorkLogEntry(
        api,
        edit.target,
        UpdateWorkLogEntryRequest.parse(edit.body),
        edit.version,
      ),
    ),
  show: (queryClient, edit, updatedAt) => workLogWith(queryClient, edit, edit.body, updatedAt),
  hide: (queryClient, edit) => workLogWith(queryClient, edit, edit.base ?? {}),
  async current(api, edit): Promise<SavedRow | null> {
    const rows = await fetchAllWorkLogs(api);
    const row = rows.find((candidate) => candidate.id === edit.target);
    if (!row) {
      return null;
    }
    const { land } = workLogSent(edit, row);
    return { fields: fieldValues(row) ?? {}, version: versionOf(row), land };
  },
};

/** Once a check-in is with Flump: the months, balances and check-in months are read again. */
const checkInLanded = (queryClient: QueryClient) => invalidateBalances(queryClient);

/**
 * A monthly check-in (`PUT /snapshots/:month`, `checkInEdit.ts`): one per month, each account's
 * figure a field, sent with the versions of the month's rows this phone had read (or that it read
 * none), and merged account by account on a 412.
 */
const checkInSave: EditKindSpec = {
  mode: "update",
  keys: CHECK_IN_KEYS,
  // With no version kept, the month is read before the PUT, which then says what was read.
  firstSaveUnchecked: true,
  async send(api, edit): Promise<Sent> {
    const month = checkInMonthOf(edit.target) ?? "";
    await putSnapshot(
      api,
      month,
      snapshotRequest(edit.body),
      snapshotCondition(edit.version, replacesNone(edit)),
    );
    return { id: null, version: null, land: checkInLanded };
  },
  // A kept version that is no list of Flump's ETags is sent as none: so it is read first.
  sentVersion: (edit) => snapshotIfMatch(edit.version) ?? null,
  // How each figure was given is not in the month as read.
  unread: isSourceField,
  writes: checkInWrites,
  show: (queryClient, edit, updatedAt) => showCheckIn(queryClient, edit, updatedAt !== undefined),
  hide: (queryClient, edit) => hideCheckIn(queryClient, edit),
  async current(api, edit): Promise<SavedRow> {
    const month = checkInMonthOf(edit.target) ?? "";
    const [rows, checkIns] = await Promise.all([
      api.request("/account-details", { schema: AppAccountDetailList }),
      api.request("/snapshots/check-ins", { schema: AppCheckIns }),
    ]);
    return {
      // The flags too, so a check-in already there in full is dropped as landed, not sent again.
      fields: { ...monthFigures(rows, month), ...monthFlags(checkIns, month) },
      version: monthVersion(rows, month),
      land: checkInLanded,
    };
  },
  // An account deleted elsewhere (Flump answers 404 for the whole month) or closed by that month
  // (409): the rest still go.
  async withoutGone(api, edit) {
    const accounts = await api.request("/accounts", {
      schema: AppAccountList,
      query: { details: "none" },
    });
    const month = checkInMonthOf(edit.target) ?? "";
    return withoutDeleted(
      edit,
      accounts.filter((account) => month < (closedMonthOf(account) ?? "9999-12")),
    );
  },
};

/**
 * A cost added to a Split costs group (`POST /split-groups/:id/costs`). The group's page draws it
 * over the group as read (`withKeptCosts`), so there is no cached read to show it in or take it
 * out of.
 */
const splitCostAdd: EditKindSpec = {
  mode: "add",
  keys: [],
  ownId: true,
  async send(api, edit, leaving): Promise<Sent> {
    const kept = readKeptCost(edit);
    if (!kept) {
      throw new Error("A kept cost that no longer parses is never sent");
    }
    const answer = await sendAddedCost(api, kept.group, kept.cost, leaving);
    return {
      id: answer.cost.id,
      version: versionOf(answer.cost),
      land: (queryClient) => landCost(queryClient, answer),
    };
  },
  show: () => undefined,
  hide: () => undefined,
};

export const OUTBOX_KINDS: Readonly<Record<EditKind, EditKindSpec>> = {
  "budget.add": budgetAdd,
  "budget.update": budgetUpdate,
  "account.update": accountUpdate,
  "profile.update": profileUpdate,
  "retirementPlan.update": retirementPlanUpdate,
  "workLog.add": workLogAdd,
  "workLog.update": workLogUpdate,
  "checkIn.save": checkInSave,
  "splitCost.add": splitCostAdd,
};
