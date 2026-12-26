import { isDeepStrictEqual } from "node:util";
import {
  ACCOUNT_DETAIL_SOURCES,
  ACCOUNT_OWNERSHIPS,
  AccountSubtype,
  AccountType,
  etagFor,
  IsoDate,
  IsoDateTime,
  MAX_ACCOUNT_CHANGE_MONTHS,
  MORTGAGE_REPAYMENT_TYPES,
  RatePeriods,
  STUDENT_LOAN_PLANS,
  UpdateAccountChangeRequest,
  Uuid,
} from "@flump/api-contract";
import { applyAccountShare, canAccountBeJoint } from "@flump/finance-engine";
import { formatDate } from "@flump/format";
import { ConflictException } from "@nestjs/common";
import { In } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import type {
  ChangeHandler,
  FieldsRefusal,
  MovedRecord,
  ReviewField,
  ReviewValue,
} from "../../changes/change-handler";
import { withChangeRefusal } from "../../changes/change-handler";
import { dryRunRefusal } from "../../changes/dry-run";
import { parseRows } from "../../common/parse-rows";
import { claimVersion, preconditionFailed } from "../../contract/etag";
import { AccountDetail } from "../../entities/account-detail.entity";
import { AccountGoal } from "../../entities/account-goal.entity";
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import type { JsonObject, JsonValue, StagedChange } from "../../entities/import-batch.entity";
import { closeAccountForChangeIn, CloseUndo, undoCloseIn } from "./account-close-undo";
import {
  ACCOUNT_UNDO_LIMITS,
  accountDeleteRefusal,
  deleteAccountForChangeIn,
  restoreAccountIn,
  takesPromoDate,
  updateAccountIn,
  detachClosedAccount,
  subtypeAppliesTo,
} from "./account-writes";
import type { DeletedAccount } from "./account-writes";
import {
  ProfilePlansMove,
  storedProfilePlans,
  takeBackProfilePlans,
} from "./student-loan-plan-profile";

const EDITABLE = [
  "type",
  "accountSubtype",
  "childMoney",
  "interestRate",
  "monthlyContribution",
  "creditLimit",
  "promoZeroPercentUntil",
  "studentLoanPlan",
  "ownership",
  "sharePercent",
  "termMonths",
  "fixedRateEndDate",
  "repaymentType",
  "ratePeriods",
  "linkedAccountId",
  "heldBefore",
] as const;

/** How the review page formats each field. */
const FIELD_FORMATS: ReadonlyArray<[string, ReviewField["format"]]> = [
  ["name", "text"],
  ["type", "text"],
  ["accountSubtype", "text"],
  ["childMoney", "text"],
  ["interestRate", "number"],
  ["monthlyContribution", "money"],
  ["creditLimit", "money"],
  ["promoZeroPercentUntil", "date"],
  ["studentLoanPlan", "text"],
  ["ownership", "text"],
  ["sharePercent", "number"],
  ["termMonths", "number"],
  ["fixedRateEndDate", "date"],
  ["repaymentType", "text"],
  ["ratePeriods", "text"],
  ["linkedAccountId", "text"],
  ["heldBefore", "text"],
];

const CLOSE_FIELDS: ReadonlyArray<[string, ReviewField["format"]]> = [
  ["balance", "money"],
  ["monthlyContribution", "money"],
  ["budgetLineAmount", "money"],
];

/** What a delete's review shows: the account as it is, and how much history goes with it. */
const DELETE_FIELDS: ReadonlyArray<[string, ReviewField["format"]]> = [
  ["type", "text"],
  ["balance", "money"],
  ["historyMonths", "number"],
  ["goalCount", "number"],
];

/** The account types the home form opens, which keep their type there (no type select). */
const HOME_PAIR_TYPES: ReadonlySet<string> = new Set(["Property", "Mortgage"]);

const Money2 = z.number().finite();

/**
 * A deleted account, re-parsed before it is put back: the account row (its name as stored,
 * ciphertext when name encryption is on), every monthly value with its id, its goals (labels as
 * stored) and the links the delete cleared. Never a bank connection: an agent may not delete a
 * bank-connected account (owner, 10 Dec 2026), so a restored account has none.
 */
export const AccountSnapshot = z.strictObject({
  account: z.strictObject({
    id: Uuid,
    name: z.string().min(1).max(2000),
    type: AccountType,
    accountSubtype: AccountSubtype.nullable(),
    // Optional: a snapshot stored before the mark existed has none.
    childMoney: z.boolean().optional(),
    // Optional for the same reason; agents never set it.
    heldBefore: z.boolean().optional(),
    balance: Money2,
    interestRate: Money2.nullable(),
    monthlyContribution: Money2.nullable(),
    creditLimit: Money2.nullable(),
    promoZeroPercentUntil: IsoDate.nullable(),
    termMonths: z.number().int().nullable(),
    fixedRateEndDate: IsoDate.nullable(),
    // Optional: a snapshot stored before rate periods existed has none.
    ratePeriods: RatePeriods.nullable().optional(),
    isCurrent: z.boolean(),
    // Optional: a snapshot stored before accounts could be closed has none.
    closedOn: IsoDate.nullable().optional(),
    currency: z.string().min(1).max(8),
    studentLoanPlan: z.enum(STUDENT_LOAN_PLANS).nullable(),
    ownership: z.enum(ACCOUNT_OWNERSHIPS),
    sharePercent: z.number().int().nullable(),
    linkedAccountId: Uuid.nullable(),
    repaymentType: z.enum(MORTGAGE_REPAYMENT_TYPES).nullable(),
    createdAt: IsoDateTime,
  }),
  details: z
    .array(
      z.strictObject({
        id: z.number().int().positive(),
        year: z.number().int(),
        month: z.number().int().min(1).max(12),
        value: Money2,
        asOfDate: IsoDate,
        source: z.enum(ACCOUNT_DETAIL_SOURCES),
        importBatchId: Uuid.nullable(),
        updatedAt: IsoDateTime,
      }),
    )
    .max(ACCOUNT_UNDO_LIMITS.details),
  goals: z
    .array(
      z.strictObject({
        id: Uuid,
        targetAmount: Money2.nullable(),
        targetDate: IsoDate.nullable(),
        label: z.string().max(2000).nullable(),
        createdAt: IsoDateTime,
        updatedAt: IsoDateTime,
      }),
    )
    .max(ACCOUNT_UNDO_LIMITS.goals),
  budgetLinks: z
    .array(
      z.strictObject({
        id: Uuid,
        linkKind: z.string().max(32),
        category: z.string().max(64),
      }),
    )
    .max(ACCOUNT_UNDO_LIMITS.budgetLinks),
  taxLinks: z
    .array(z.strictObject({ id: Uuid, source: z.string().max(32) }))
    .max(ACCOUNT_UNDO_LIMITS.taxLinks),
});
export type AccountSnapshot = z.infer<typeof AccountSnapshot>;

/** The property a deleted mortgage's snapshot links to, read for the undo's account locks. */
const LinkedProperty = z.object({ account: z.object({ linkedAccountId: Uuid.nullable() }) });

const LinkedIn = z.object({ linkedAccountId: Uuid.nullish() });

/**
 * An edit's undo snapshot that writes the type back to one other than a property: if the account
 * is a property now, the undo unlinks every mortgage on it (updateAccountIn), locking those rows.
 */
const TypeBackFromProperty = z.object({ type: z.string().refine((type) => type !== "Property") });

type Edit = z.infer<typeof UpdateAccountChangeRequest>;

/**
 * Closing or opening again is the only field of its edit. Refused by the schema, before the edit is
 * compared with what is saved: refused after, it would say which guess at another field was right.
 */
const AccountEdit = UpdateAccountChangeRequest.refine(
  (fields) => fields.closed === undefined || Object.keys(fields).length === 1,
  { path: ["closed"] },
);

/** A numeric column as Postgres prints it (`numeric(12,2)::text`), kept exactly. */
const NumericText = z.string().regex(/^-?\d{1,12}(\.\d{1,2})?$/);

/**
 * What a type change re-signed, for its undo to put back exactly: the account's balance before
 * and after the edit, and each month-end value it saved again, with its value before and the
 * version (`updated_at::text`, to the microsecond) the edit wrote. A plain re-sign the other way
 * cannot undo it: a debt made an asset again turns every month positive, and a month that was
 * negative on the asset (an overdrawn account) would lose its sign.
 */
const ResignUndo = z.strictObject({
  balanceBefore: NumericText,
  balanceAfter: NumericText,
  details: z
    .array(
      z.strictObject({
        id: z.number().int().positive(),
        value: NumericText,
        version: z.string().min(1).max(64),
      }),
    )
    // Every month of the account at most: a change set's type changes carry no more than
    // MAX_ACCOUNT_CHANGE_MONTHS together, checked at staging and at commit. A month recorded
    // between the commit's check and the edit's lock can take one account over it: editSnapshot
    // then fails the commit rather than keep an undo that would put no month back exactly.
    .max(MAX_ACCOUNT_CHANGE_MONTHS),
});
type ResignUndo = z.infer<typeof ResignUndo>;

/**
 * An edit's undo snapshot: the editable fields the edit changed, as they were (with any the domain
 * write changed with them, such as a subtype a type change cleared), the profile plan it wrote
 * and what its type change re-signed.
 */
const AccountUndoSnapshot = UpdateAccountChangeRequest.extend({
  profilePlans: ProfilePlansMove.optional(),
  resign: ResignUndo.optional(),
  storedName: z.string().min(1).max(2000).optional(),
  close: CloseUndo.optional(),
  closedOn: IsoDate.optional(),
});

/**
 * The editable fields the bank sync owns on a connected account (`bank-connection-sync.ts`
 * `upsertAccounts`: it sets the name on every sync, and the type whenever it differs from the
 * bank's, re-signing the balance and history). An agent edit of
 * one would be undone by the next sync, and a type change re-signs every month the bank recorded,
 * so it is refused (`bank_connected`). It is refused a closing too, as on its page.
 */
const BANK_OWNED_FIELDS = ["name", "type", "closed"] as const;

const DetailStateRow = z.object({
  id: z.number(),
  value: z.string(),
  version: z.string(),
  updated_at: z.date(),
});
const LockedAccountRow = z.object({
  type: z.string(),
  connected: z.boolean(),
  balance: z.string(),
});

interface DetailState {
  value: string;
  /** `updated_at::text`, to the microsecond. */
  version: string;
  updatedAt: Date;
}

/** No month-end values read: an edit that keeps the type moves none of them. */
const NO_STATES: ReadonlyMap<number, DetailState> = new Map();

/** An account's month-end values as stored, by id. */
async function detailStates(
  em: EntityManager,
  userId: string,
  accountId: string,
): Promise<Map<number, DetailState>> {
  const rows = parseRows(
    "account-change.detail-states",
    DetailStateRow,
    await em.query(
      `SELECT "id", "value"::text AS "value", "updated_at"::text AS "version", "updated_at"
         FROM "account_details" WHERE "account_id" = $1 AND "user_id" = $2`,
      [accountId, userId],
    ),
  );
  return new Map(
    rows.map((row) => [
      row.id,
      { value: row.value, version: row.version, updatedAt: row.updated_at },
    ]),
  );
}

/**
 * The month-end values an account write saved again: a type change between a debt and an asset
 * re-signs the account's history (resignHistoryForType), which moves each changed value's version.
 */
function movedDetails(
  before: ReadonlyMap<number, DetailState>,
  after: ReadonlyMap<number, DetailState>,
): Array<MovedRecord> {
  const moved: Array<MovedRecord> = [];
  for (const [id, from] of before) {
    const to = after.get(id);
    if (to && to.version !== from.version) {
      moved.push({ kind: "balance", id: String(id), from: from.updatedAt, to: to.updatedAt });
    }
  }
  return moved;
}

/** The account row, locked for the write (the lock order of every balance write and the sync). */
async function lockAccount(
  em: EntityManager,
  userId: string,
  id: string,
): Promise<z.infer<typeof LockedAccountRow> | undefined> {
  const [row] = parseRows(
    "account-change.locked-account",
    LockedAccountRow,
    await em.query(
      `SELECT "type", "connection_id" IS NOT NULL AS "connected", "balance"::text AS "balance"
         FROM "accounts" WHERE "id" = $1 AND "user_id" = $2 FOR UPDATE`,
      [id, userId],
    ),
  );
  return row;
}

/**
 * The bank-owned field an edit would change on a connected account (see BANK_OWNED_FIELDS), or
 * null. A type sent as it is changes nothing, so it is let through; a name is always refused, so the
 * answer never says whether it was right.
 */
function bankOwnedChange(
  stored: { type: string; connected: boolean },
  fields: Edit,
): (typeof BANK_OWNED_FIELDS)[number] | null {
  if (!stored.connected) {
    return null;
  }
  const changes = {
    name: fields.name !== undefined,
    type: fields.type !== undefined && fields.type !== stored.type,
    closed: fields.closed === true,
  };
  return BANK_OWNED_FIELDS.find((name) => changes[name]) ?? null;
}

/** The refusal of an edit of a field the bank owns, read from the account as it is now. */
async function bankOwnedRefusal(
  em: EntityManager,
  userId: string,
  id: string,
  fields: Edit,
): Promise<FieldsRefusal | null> {
  const row = await em.getRepository(Account).findOne({
    where: { id, userId },
    select: { id: true, type: true, connectionId: true },
  });
  const field = row
    ? bankOwnedChange({ type: row.type, connected: Boolean(row.connectionId) }, fields)
    : null;
  return field ? { code: "bank_connected", field } : null;
}

const bankOwnedConflict = () =>
  withChangeRefusal(
    new ConflictException({
      code: "conflict",
      message: "This account is connected to a bank, which sets its name and type.",
    }),
    "bank_connected",
  );

/** Two editable values as the review shows them, compared (numbers as numbers). */
const sameValue = (a: JsonValue | undefined, b: JsonValue | undefined): boolean =>
  isDeepStrictEqual(a ?? null, b ?? null);

/**
 * An editable field as recorded, or what a record without it means: null, except the child's money
 * mark, which is never null. An edit staged before the mark existed has none, so it was off.
 */
const valueOrUnset = (record: JsonObject, key: string): JsonValue =>
  record[key] ?? (key === "childMoney" ? false : null);

const num = (value: number | string | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value);

const toPrior = (row: Account): JsonObject => ({
  type: row.type,
  accountSubtype: row.accountSubtype ?? null,
  childMoney: row.childMoney === true,
  interestRate: num(row.interestRate),
  monthlyContribution: num(row.monthlyContribution),
  creditLimit: num(row.creditLimit),
  promoZeroPercentUntil: row.promoZeroPercentUntil ?? null,
  studentLoanPlan: row.studentLoanPlan ?? null,
  ownership: row.ownership === "joint" ? "joint" : "sole",
  sharePercent: num(row.sharePercent),
  termMonths: row.termMonths ?? null,
  fixedRateEndDate: row.fixedRateEndDate ?? null,
  repaymentType: row.repaymentType ?? null,
  ratePeriods: (row.ratePeriods ?? []).map((period) => ({ ...period })),
  linkedAccountId: row.linkedAccountId ?? null,
  heldBefore: row.heldBefore === true,
  closed: row.closedOn != null,
  balance: Number(row.balance),
});

function ratePeriodsText(value: JsonValue | undefined): string | null {
  const periods = RatePeriods.safeParse(value).data ?? [];
  return periods.length === 0
    ? null
    : periods
        .map(
          ({ startDate, endDate, ratePct }) =>
            `${ratePct}% from ${formatDate(startDate)} to ${formatDate(endDate)}`,
        )
        .join("; ");
}

const PriorRules = z.object({
  type: z.string(),
  closed: z.boolean().optional(),
  studentLoanPlan: z.string().nullable(),
  ownership: z.string(),
  accountSubtype: z.string().nullable(),
});

const reviewValue = (value: JsonValue | undefined): ReviewValue =>
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "boolean" ||
  value === null
    ? value
    : null;

function shown(
  name: string,
  before: JsonObject,
  after: JsonObject,
  context: JsonObject | null,
): Pick<ReviewField, "before" | "after"> {
  if (name === "ratePeriods") {
    return { before: ratePeriodsText(before[name]), after: ratePeriodsText(after[name]) };
  }
  if (name === "linkedAccountId") {
    return {
      before: reviewValue(context?.propertyBefore),
      after: reviewValue(context?.propertyAfter),
    };
  }
  return {
    before: reviewValue(name === "name" ? context?.name : before[name]),
    after: reviewValue(after[name]),
  };
}

function projectFields(
  change: StagedChange,
  current: JsonObject | null,
  context: JsonObject | null,
): Array<ReviewField> {
  const before = current ?? change.prior ?? {};
  if (change.action === "delete") {
    const live = { ...before, ...context };
    return DELETE_FIELDS.map(([name, format]) => ({
      name,
      before: reviewValue(live[name] ?? null),
      after: null,
      format,
    }));
  }
  if (change.fields?.closed !== undefined) {
    const closing = change.fields.closed === true;
    const live = { ...before, ...context };
    return [
      { name: "closed", before: !closing, after: closing, format: "text" },
      ...(closing ? CLOSE_FIELDS : []).flatMap(([name, format]): Array<ReviewField> => {
        const value = reviewValue(live[name]);
        return name === "balance" || value ? [{ name, before: value, after: 0, format }] : [];
      }),
    ];
  }
  const fields: JsonObject = { ...change.fields };
  // A Junior ISA is always a child's money, so the write sets the mark too (`account-writes.ts`).
  // The review says so, because it takes the account out of the person's totals.
  if (fields.accountSubtype === "junior_isa" && before.childMoney !== true) {
    fields.childMoney = true;
  }
  return FIELD_FORMATS.flatMap(([name, format]) =>
    name in fields
      ? [
          {
            name,
            ...shown(name, before, fields, context),
            format,
          },
        ]
      : [],
  );
}

/**
 * The agent's own rules on an account edit, beyond the domain write's: the home form keeps a
 * property's or a mortgage's type (it has no type select), and a student loan needs its plan, as
 * the account form asks (`accountFormNeedsPlan`). Closing and opening again are changes of their
 * own (AccountEdit), and a closed account takes no other.
 */
function agentEditRefusal(prior: JsonObject, fields: Edit) {
  const stored = PriorRules.safeParse(prior);
  if (!stored.success) {
    return { field: "type" };
  }
  if (fields.closed === undefined && stored.data.closed) {
    return { field: "closed" };
  }
  const type = fields.type ?? stored.data.type;
  const subtype = fields.accountSubtype ?? stored.data.accountSubtype;
  if (
    fields.name !== undefined &&
    (fields.ownership ?? stored.data.ownership) === "joint" &&
    !canAccountBeJoint({
      name: fields.name,
      type,
      accountSubtype: subtype && subtypeAppliesTo(type, subtype) ? subtype : null,
    })
  ) {
    return { field: "ownership" };
  }
  if (fields.type !== undefined && fields.type !== stored.data.type) {
    if (HOME_PAIR_TYPES.has(stored.data.type)) {
      return { code: "home_pair_type" as const, field: "type" };
    }
  }
  const plan =
    fields.studentLoanPlan !== undefined ? fields.studentLoanPlan : stored.data.studentLoanPlan;
  if (type === "Student Loan" && !plan) {
    return { field: "studentLoanPlan" };
  }
  return null;
}

const linkedIn = (fields: JsonValue | undefined): Array<string> => {
  const linked = LinkedIn.safeParse(fields).data?.linkedAccountId;
  return linked ? [linked] : [];
};

const StoredBefore = z.object({
  name: z.string(),
  closedOn: IsoDate.nullable(),
  studentLoanPlan: z.string().nullable(),
});

async function storedBefore(em: EntityManager, userId: string, id: string) {
  const [row] = parseRows(
    "account-change.name-and-closing",
    StoredBefore,
    await em.query(
      `SELECT "name", "closed_on"::text AS "closedOn", "student_loan_plan" AS "studentLoanPlan"
         FROM "accounts"
        WHERE "id" = $1 AND "user_id" = $2`,
      [id, userId],
    ),
  );
  return row;
}

async function claimAccount(em: EntityManager, userId: string, id: string, expected: Date) {
  const claim = await claimVersion(em.getRepository(Account), { id, user_id: userId }, expected);
  if (claim !== "updated") {
    throw preconditionFailed();
  }
}

async function nameOf(
  em: EntityManager,
  userId: string,
  id: JsonValue | undefined,
): Promise<string | null> {
  if (typeof id !== "string") {
    return null;
  }
  const row = await em
    .getRepository(Account)
    .findOne({ where: { id, userId }, select: { id: true, name: true } });
  return row?.name ?? null;
}

async function linkedLineAmount(
  em: EntityManager,
  userId: string,
  account: Account,
): Promise<number | null> {
  const hasLine = await em
    .getRepository(BudgetEntry)
    .existsBy({ linkAccountId: account.id, userId });
  const monthly = num(account.monthlyContribution);
  return hasLine && monthly !== null ? applyAccountShare(monthly, account) : null;
}

/** A deleted account as its undo snapshot holds it (dates as ISO strings). */
function toSnapshot(deleted: DeletedAccount): AccountSnapshot {
  const a = deleted.account;
  return {
    account: {
      id: a.id,
      name: deleted.storedName,
      type: a.type,
      accountSubtype: AccountSubtype.nullable().parse(a.accountSubtype ?? null),
      childMoney: a.childMoney === true,
      heldBefore: a.heldBefore === true,
      balance: Number(a.balance),
      interestRate: num(a.interestRate),
      monthlyContribution: num(a.monthlyContribution),
      creditLimit: num(a.creditLimit),
      promoZeroPercentUntil: a.promoZeroPercentUntil ?? null,
      termMonths: a.termMonths ?? null,
      fixedRateEndDate: a.fixedRateEndDate ?? null,
      ratePeriods: a.ratePeriods ?? null,
      isCurrent: a.isCurrent !== false,
      closedOn: a.closedOn ?? null,
      currency: a.currency,
      studentLoanPlan: z
        .enum(STUDENT_LOAN_PLANS)
        .nullable()
        .parse(a.studentLoanPlan ?? null),
      ownership: a.ownership === "joint" ? "joint" : "sole",
      sharePercent: num(a.sharePercent),
      linkedAccountId: a.linkedAccountId ?? null,
      repaymentType: a.repaymentType ?? null,
      createdAt: a.createdAt.toISOString(),
    },
    details: deleted.details.map((d) => ({ ...d, updatedAt: d.updatedAt.toISOString() })),
    goals: deleted.goals.map((g) => ({
      id: g.id,
      targetAmount: g.targetAmount,
      targetDate: g.targetDate,
      label: g.storedLabel,
      createdAt: g.createdAt.toISOString(),
      updatedAt: g.updatedAt.toISOString(),
    })),
    budgetLinks: deleted.budgetLinks,
    taxLinks: deleted.taxLinks,
  };
}

export const accountHandler: ChangeHandler<never, Edit, AccountSnapshot> = {
  kind: "account",
  shortIdKind: "acc",
  // Account edits go before balances and goals: a balance write moves the account's version (its
  // balance follows the newest month), which the edit's claim would read as a change.
  commitOrder: -1,
  // Adds of accounts are staged through stage_import (accounts and month-end balances).
  actions: ["edit", "delete"],
  addSchema: null,
  editSchema: AccountEdit,
  detailFields: [
    "interestRate",
    "monthlyContribution",
    "creditLimit",
    "promoZeroPercentUntil",
    "studentLoanPlan",
    "ratePeriods",
  ],
  snapshotSchema: AccountSnapshot,
  refFields: { linkedAccountId: "account" },
  takesStagedAdds: true,

  parentOf(change) {
    const property = change.fields?.linkedAccountId;
    return typeof property === "string" ? { kind: "account", id: property.toLowerCase() } : null;
  },

  endsRecord: (change) => change.fields?.closed !== undefined,

  async lockedAccounts(em, userId, records) {
    // An edit or delete locks its own account (lockAccount, the delete's claim); an undo too, and a
    // delete's undo puts a mortgage back with a FOR SHARE lock on the property it linked to.
    // So does an edit that puts a mortgage on a property. No other edit locks a second account: an
    // agent cannot change a property's or mortgage's type (home_pair_type), or delete a property
    // with a mortgage (has_mortgage).
    if ("changes" in records) {
      return records.changes.flatMap((change) =>
        change.kind === "account" && change.targetId
          ? [change.targetId, ...linkedIn(change.fields)]
          : [],
      );
    }
    const accounts = records.entries.flatMap((entry) => {
      if (entry.kind !== "account") {
        return [];
      }
      const linked =
        entry.action === "delete" ? LinkedProperty.safeParse(entry.snapshot) : undefined;
      const property = linked?.success ? linked.data.account.linkedAccountId : null;
      return [
        entry.targetId,
        ...(property ? [property] : []),
        ...(entry.action === "edit" ? linkedIn(entry.snapshot) : []),
      ];
    });
    // An agent may change an account to a property, and the user may link a mortgage to it since:
    // the undo of that change writes the type back, which unlinks the mortgage (updateAccountIn),
    // so the mortgage is locked with the rest, not later out of id order. A mortgage linked after
    // this read and before the lock is not named: its unlink may then lock it out of order, which
    // at worst fails the undo, or the other write it meets, as a deadlock; the one that fails is
    // rolled back whole, so nothing is written out of turn.
    const typedBack = records.entries.flatMap((entry) =>
      entry.kind === "account" &&
      entry.action === "edit" &&
      Uuid.safeParse(entry.targetId).success &&
      TypeBackFromProperty.safeParse(entry.snapshot).success
        ? [entry.targetId.toLowerCase()]
        : [],
    );
    if (typedBack.length === 0) {
      return accounts;
    }
    const mortgages: Array<{ id: string }> = await em.query(
      `SELECT "id" FROM "accounts" WHERE "user_id" = $1 AND "linked_account_id" = ANY($2::uuid[])`,
      [userId, typedBack],
    );
    return [...accounts, ...mortgages.map((row) => row.id)];
  },

  async listIds(em, userId) {
    return em.getRepository(Account).find({ where: { userId }, select: { id: true } });
  },

  async loadForStage(em, userId, targetId) {
    const row = await em.getRepository(Account).findOne({ where: { id: targetId, userId } });
    if (!row) {
      return null;
    }
    const refusal = await accountDeleteRefusal(em, userId, row);
    return {
      etag: etagFor(row.updatedAt),
      prior: toPrior(row),
      ...(refusal && { refusesDelete: refusal }),
    };
  },

  async checkFields(em, userId, change) {
    if (change.action === "add") {
      // No add schema: staging refuses an add before it gets here.
      return {};
    }
    const sent = Object.keys(change.fields);
    const own = agentEditRefusal(change.prior, change.fields);
    if (own) {
      return own;
    }
    const bank = await bankOwnedRefusal(em, userId, change.targetId, change.fields);
    if (bank) {
      return bank;
    }
    // The form's rules read other rows (a joint rule on the merged record, a mortgage's
    // property): the write is tried in a rolled-back savepoint. Accounts are few per user.
    return dryRunRefusal(em, sent, (sp) =>
      updateAccountIn(sp, userId, change.targetId, change.fields, change.expected),
    );
  },

  async recheck(em, userId, change) {
    // The account may have been connected to a bank since staging.
    if (change.action !== "edit" || !change.targetId) {
      return null;
    }
    const parsed = UpdateAccountChangeRequest.safeParse(change.fields);
    return parsed.success ? bankOwnedRefusal(em, userId, change.targetId, parsed.data) : null;
  },

  async findDuplicate() {
    return false;
  },

  async applyAdd() {
    throw new Error("Accounts are added through stage_import");
  },

  async applyEdit(em, userId, id, fields, expected) {
    // The account row first (the lock order of every balance write and the bank sync), so no
    // other write can move its month-end values or connect it between this read and the edit.
    const locked = await lockAccount(em, userId, id);
    if (locked && bankOwnedChange(locked, fields)) {
      throw bankOwnedConflict();
    }
    // Only a type change moves the month-end values (resignHistoryForType; the agent's edit sends
    // no balance): any other edit reads none of them, so its cost does not grow with the history.
    if (fields.closed === true) {
      const { saved, undo, moved } = await closeAccountForChangeIn(em, userId, id, expected);
      const undone: JsonObject = { close: undo };
      return { updatedAt: saved.updatedAt, moved, undo: undone };
    }
    const before = await storedBefore(em, userId, id);
    const { studentLoanPlan, ...others } = fields;
    const changes = studentLoanPlan === before?.studentLoanPlan ? others : fields;
    const retypes = fields.type !== undefined && fields.type !== locked?.type;
    const statesBefore = retypes ? await detailStates(em, userId, id) : NO_STATES;
    const plansBefore = await storedProfilePlans(em, userId);
    const saved = await updateAccountIn(em, userId, id, changes, expected);
    const statesAfter = retypes ? await detailStates(em, userId, id) : NO_STATES;
    const plansAfter = await storedProfilePlans(em, userId);
    // A Student Loan edit gives the profile its plan when it had none (PP-7): the undo takes it out.
    const wrotePlan =
      plansBefore !== undefined &&
      plansAfter !== undefined &&
      plansBefore.plans !== plansAfter.plans;
    // That write saves the profile again: a profile change later in the same commit, staged at
    // the version it had, is claimed at the version written here (see MovedRecord).
    const profileMoved: Array<MovedRecord> =
      plansBefore && plansAfter && plansBefore.version.getTime() !== plansAfter.version.getTime()
        ? [
            {
              kind: "profile_finance",
              id: userId,
              from: plansBefore.version,
              to: plansAfter.version,
            },
          ]
        : [];
    const moved = [...movedDetails(statesBefore, statesAfter), ...profileMoved];
    const balanceAfter = (await lockAccount(em, userId, id))?.balance;
    // A type change keeps every month as it was, re-signed or not: its undo re-signs the other
    // way, which would flip a month the edit left (a negative month on a saver made a loan).
    const resign: ResignUndo | null =
      locked && balanceAfter !== undefined && saved.type !== locked.type
        ? {
            balanceBefore: locked.balance,
            balanceAfter,
            // Only the months the edit saved again (a new version): a month it left is not the
            // edit's, and saving it again on undo would move its version, so an undo of an
            // earlier change set that wrote it would read that as a change made since.
            details: [...statesAfter].flatMap(([detailId, state]) => {
              const before = statesBefore.get(detailId);
              return before && before.version !== state.version
                ? [{ id: detailId, value: before.value, version: state.version }]
                : [];
            }),
          }
        : null;
    // The fields as the write left them, for the snapshot to keep only what changed.
    const after = toPrior(saved);
    const undo: JsonObject = {
      after,
      ...(wrotePlan && {
        profilePlans: { before: plansBefore.plans, after: plansAfter.plans },
      }),
      ...(resign && { resign }),
      ...(fields.name !== undefined && before && { storedName: before.name }),
      ...(fields.closed === false && before?.closedOn && { closedOn: before.closedOn }),
    };
    return { updatedAt: saved.updatedAt, moved, undo };
  },

  editSnapshot(prior, edited, applied) {
    // Only the fields the edit changed, with any the domain write changed with them (a type
    // change clears a subtype, a limit or a plan): an undo that wrote back a field the edit left
    // would overwrite a change made since, and a student loan's plan would go to the profile
    // again (PP-7) though the user cleared it there.
    const after = applied?.after;
    const changed = (key: string) =>
      after !== null && typeof after === "object" && !Array.isArray(after)
        ? !sameValue(valueOrUnset(prior, key), valueOrUnset(after, key))
        : key in edited;
    const snapshot: JsonObject = {};
    for (const key of ["close", "closedOn", "storedName"]) {
      if (applied?.[key] !== undefined) {
        snapshot[key] = applied[key];
      }
    }
    for (const key of EDITABLE) {
      if ((key in prior || key === "childMoney") && changed(key)) {
        snapshot[key] = valueOrUnset(prior, key);
      }
    }
    const plans = ProfilePlansMove.safeParse(applied?.profilePlans);
    if (plans.success) {
      snapshot.profilePlans = plans.data;
    }
    // A type change's re-sign is kept whole or the commit fails: dropped, its undo would re-sign
    // the other way and lose every month's sign (see ResignUndo). It throws inside the commit's
    // transaction, so nothing of the commit is saved.
    if (applied?.resign !== undefined) {
      const resign = ResignUndo.safeParse(applied.resign);
      if (!resign.success) {
        throw new Error(
          "An account type change's undo does not fit its snapshot; nothing is saved",
        );
      }
      snapshot.resign = resign.data;
    }
    return snapshot;
  },

  async undoEdit(em, userId, id, raw, expected) {
    const { profilePlans, resign, storedName, close, closedOn, ...fields } =
      AccountUndoSnapshot.parse(raw);
    const locked = await lockAccount(em, userId, id);
    if (close || closedOn) {
      await claimAccount(em, userId, id, expected);
      if (close) {
        await undoCloseIn(em, userId, id, close);
      } else {
        await em.query(
          `UPDATE "accounts" SET "closed_on" = $3 WHERE "id" = $1 AND "user_id" = $2`,
          [id, userId, closedOn],
        );
        await detachClosedAccount(em, userId, id);
      }
      const { updatedAt } = await em
        .getRepository(Account)
        .findOneOrFail({ where: { id, userId }, select: { id: true, updatedAt: true } });
      return { updatedAt };
    }
    if (storedName !== undefined) {
      await em.query(`UPDATE "accounts" SET "name" = $3 WHERE "id" = $1 AND "user_id" = $2`, [
        id,
        userId,
        storedName,
      ]);
    }
    // A current account converted from an overdraft may hold a 0% end date the form keeps
    // through other edits (OverdraftToCurrent1796930000000) but refuses if sent: it goes back
    // after the write, as it was stored.
    const nextType = fields.type ?? locked?.type;
    const legacyPromo =
      fields.promoZeroPercentUntil !== undefined && !takesPromoDate(nextType)
        ? fields.promoZeroPercentUntil
        : undefined;
    if (legacyPromo !== undefined) {
      delete fields.promoZeroPercentUntil;
    }
    // As at the edit: only an undo that writes a type back, or puts re-signed months back, moves
    // a month-end value, so only that one reads them.
    const touchesMonths =
      resign !== undefined || (fields.type !== undefined && fields.type !== locked?.type);
    const statesBefore = touchesMonths ? await detailStates(em, userId, id) : NO_STATES;
    const saved = await updateAccountIn(em, userId, id, fields, expected);
    if (legacyPromo !== undefined) {
      await em.query(
        `UPDATE "accounts" SET "promo_zero_percent_until" = $3 WHERE "id" = $1 AND "user_id" = $2`,
        [id, userId, legacyPromo],
      );
    }
    if (resign) {
      // Each month the type change saved goes back to its value before it, while it still holds
      // the version the edit wrote: a month changed since is the user's, and keeps the re-sign the
      // write above gave it. The balance goes back while it still holds what the edit left.
      const statesWritten = await detailStates(em, userId, id);
      const listed = new Set(resign.details.map((detail) => detail.id));
      // The writes back go in two statements, not one a month (an account can hold 6,000).
      const back = resign.details.filter(
        (detail) =>
          statesBefore.get(detail.id)?.version === detail.version &&
          // The write above may have given it the value already: written once, not twice.
          Number(statesWritten.get(detail.id)?.value) !== Number(detail.value),
      );
      if (back.length > 0) {
        await em.query(
          `UPDATE "account_details" d SET "value" = t.v, "updated_at" = now()
             FROM unnest($2::int[], $3::numeric[]) AS t(id, v)
            WHERE d."id" = t.id AND d."user_id" = $1`,
          [userId, back.map((detail) => detail.id), back.map((detail) => detail.value)],
        );
      }
      // A month the type change left is not the edit's: the write above may re-sign it (a negative
      // month on a loan made a saver again), so it goes back exactly as it was, value and version,
      // and an undo of an earlier change set that wrote it still finds it as that set left it.
      const left = [...statesBefore].filter(([detailId, before]) => {
        const written = statesWritten.get(detailId);
        return !listed.has(detailId) && written !== undefined && written.version !== before.version;
      });
      if (left.length > 0) {
        await em.query(
          `UPDATE "account_details" d SET "value" = t.v, "updated_at" = t.u
             FROM unnest($2::int[], $3::numeric[], $4::timestamptz[]) AS t(id, v, u)
            WHERE d."id" = t.id AND d."user_id" = $1`,
          [
            userId,
            left.map(([detailId]) => detailId),
            left.map(([, before]) => before.value),
            left.map(([, before]) => before.version),
          ],
        );
      }
      if (locked && Number(locked.balance) === Number(resign.balanceAfter)) {
        await em.query(
          `UPDATE "accounts" SET "balance" = $3::numeric
            WHERE "id" = $1 AND "user_id" = $2 AND "closed_on" IS NULL`,
          [id, userId, resign.balanceBefore],
        );
      }
    }
    if (profilePlans) {
      // The plan the edit gave the profile goes, only while the profile still holds it: a plan
      // the user saved in Settings since is theirs, and stays.
      await takeBackProfilePlans(em, userId, profilePlans);
    }
    const moved = touchesMonths
      ? movedDetails(statesBefore, await detailStates(em, userId, id))
      : [];
    return { updatedAt: saved.updatedAt, moved };
  },

  async settleUndo(em, userId, entry) {
    // Balances saved later in the same commit move the account's version (its balance follows the
    // newest month): the edit's undo compares with the version at the end of the commit.
    if (entry.action !== "edit") {
      return entry;
    }
    const row = await em.getRepository(Account).findOne({
      where: { id: entry.targetId, userId },
      select: { id: true, updatedAt: true },
    });
    return row ? { ...entry, writtenEtag: etagFor(row.updatedAt) } : entry;
  },

  async settleUndos(em, userId, entries) {
    // settleUndo for every entry in one read (the commit settles after its balances, which hold
    // their accounts' locks: one query an account edit would keep them held longer).
    const ids = entries.flatMap((entry) => (entry.action === "edit" ? [entry.targetId] : []));
    const rows =
      ids.length === 0
        ? []
        : await em.getRepository(Account).find({
            where: { id: In(ids), userId },
            select: { id: true, updatedAt: true },
          });
    const versions = new Map(rows.map((row) => [row.id, etagFor(row.updatedAt)]));
    return entries.map((entry) => {
      const version =
        entry.action === "edit" ? versions.get(entry.targetId.toLowerCase()) : undefined;
      return version === undefined ? entry : { ...entry, writtenEtag: version };
    });
  },

  async applyDelete(em, userId, id, expected) {
    // The snapshot is built and parsed before anything is deleted: one the undo could not read
    // back (more links than it holds) refuses the delete (invalid_fields) rather than making it
    // permanent.
    const snapshot = await deleteAccountForChangeIn(em, userId, id, expected, (deleted) =>
      AccountSnapshot.parse(toSnapshot(deleted)),
    );
    return { snapshot };
  },

  async restore(em, userId, raw) {
    return restoreAccountIn(em, userId, AccountSnapshot.parse(raw));
  },

  async reviewContext(em, userId, change): Promise<JsonObject | null> {
    if (!change.targetId) {
      return null;
    }
    // The live name, read for the page only (never staged): an account name is an encrypted
    // column, so the change set never stores it.
    const row = await em.getRepository(Account).findOne({
      where: { id: change.targetId, userId },
      select: {
        id: true,
        name: true,
        linkedAccountId: true,
        monthlyContribution: true,
        type: true,
        accountSubtype: true,
        ownership: true,
        sharePercent: true,
      },
    });
    if (!row) {
      return null;
    }
    if (change.action !== "delete") {
      return {
        name: row.name,
        ...(change.fields?.closed === true && {
          budgetLineAmount: await linkedLineAmount(em, userId, row),
        }),
        ...(change.fields?.linkedAccountId !== undefined && {
          propertyBefore: await nameOf(em, userId, row.linkedAccountId),
          propertyAfter: await nameOf(em, userId, change.fields.linkedAccountId),
        }),
      };
    }
    const [historyMonths, goalCount] = await Promise.all([
      em.getRepository(AccountDetail).count({ where: { accountId: row.id, userId } }),
      em.getRepository(AccountGoal).count({ where: { accountId: row.id, userId } }),
    ]);
    return { name: row.name, historyMonths, goalCount };
  },

  project(change, current, context) {
    const name = context?.name;
    return {
      title: typeof name === "string" ? name.trim() : "",
      fields: projectFields(change, current, context ?? null),
    };
  },
};
