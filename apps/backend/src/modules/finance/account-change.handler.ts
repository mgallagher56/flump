import {
  ACCOUNT_DETAIL_SOURCES,
  ACCOUNT_OWNERSHIPS,
  AccountSubtype,
  AccountType,
  etagFor,
  IsoDate,
  IsoDateTime,
  MORTGAGE_REPAYMENT_TYPES,
  STUDENT_LOAN_PLANS,
  UpdateAccountChangeRequest,
  Uuid,
} from "@flump/api-contract";
import { z } from "zod";
import type { ChangeHandler, ReviewField, ReviewValue } from "../../changes/change-handler";
import { dryRunRefusal } from "../../changes/dry-run";
import { AccountDetail } from "../../entities/account-detail.entity";
import { AccountGoal } from "../../entities/account-goal.entity";
import { Account } from "../../entities/account.entity";
import type { JsonObject, JsonValue, StagedChange } from "../../entities/import-batch.entity";
import {
  accountDeleteRefusal,
  deleteAccountForChangeIn,
  restoreAccountIn,
  updateAccountIn,
} from "./account-writes";

/** The fields an agent may edit (UpdateAccountChangeRequest), in the form's order. */
const EDITABLE = [
  "type",
  "accountSubtype",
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
] as const;

/** How the review page formats each field. */
const FIELD_FORMATS: ReadonlyArray<[string, ReviewField["format"]]> = [
  ["type", "text"],
  ["accountSubtype", "text"],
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
    balance: Money2,
    interestRate: Money2.nullable(),
    monthlyContribution: Money2.nullable(),
    creditLimit: Money2.nullable(),
    promoZeroPercentUntil: IsoDate.nullable(),
    termMonths: z.number().int().nullable(),
    fixedRateEndDate: IsoDate.nullable(),
    isCurrent: z.boolean(),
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
    .max(6000),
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
    .max(100),
  budgetLinks: z
    .array(
      z.strictObject({
        id: Uuid,
        linkKind: z.string().max(32),
        category: z.string().max(64),
      }),
    )
    .max(100),
  taxLinks: z.array(z.strictObject({ id: Uuid, source: z.string().max(32) })).max(1000),
});
export type AccountSnapshot = z.infer<typeof AccountSnapshot>;

type Edit = z.infer<typeof UpdateAccountChangeRequest>;

const num = (value: number | string | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value);

/** The account's financial details as the review page shows them; never its name. */
const toPrior = (row: Account): JsonObject => ({
  type: row.type,
  accountSubtype: row.accountSubtype ?? null,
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
  balance: Number(row.balance),
});

const PriorRules = z.object({
  type: z.string(),
  studentLoanPlan: z.string().nullable(),
});

const reviewValue = (value: JsonValue | undefined): ReviewValue =>
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "boolean" ||
  value === null
    ? value
    : null;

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
  const fields = change.fields ?? {};
  return FIELD_FORMATS.flatMap(([name, format]) =>
    name in fields
      ? [
          {
            name,
            before: reviewValue(before[name] ?? null),
            after: reviewValue(fields[name]),
            format,
          },
        ]
      : [],
  );
}

/**
 * The agent's own rules on an account edit, beyond the domain write's: the home form keeps a
 * property's or a mortgage's type (it has no type select), and a student loan needs its plan, as
 * the account form asks (`accountFormNeedsPlan`).
 */
function agentEditRefusal(prior: JsonObject, fields: Edit) {
  const stored = PriorRules.safeParse(prior);
  if (!stored.success) {
    return { field: "type" };
  }
  const type = fields.type ?? stored.data.type;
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

export const accountHandler: ChangeHandler<never, Edit, AccountSnapshot> = {
  kind: "account",
  shortIdKind: "acc",
  // Account edits go before balances and goals: a balance write moves the account's version (its
  // balance follows the newest month), which the edit's claim would read as a change.
  commitOrder: -1,
  // Adds of accounts are staged through stage_import (accounts and month-end balances).
  actions: ["edit", "delete"],
  addSchema: null,
  editSchema: UpdateAccountChangeRequest,
  snapshotSchema: AccountSnapshot,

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
    // The form's rules read other rows (a joint rule on the merged record, a mortgage's
    // property): the write is tried in a rolled-back savepoint. Accounts are few per user.
    return dryRunRefusal(em, sent, (sp) =>
      updateAccountIn(sp, userId, change.targetId, change.fields, change.expected),
    );
  },

  async findDuplicate() {
    return false;
  },

  async applyAdd() {
    throw new Error("Accounts are added through stage_import");
  },

  async applyEdit(em, userId, id, fields, expected) {
    const saved = await updateAccountIn(em, userId, id, fields, expected);
    return { updatedAt: saved.updatedAt };
  },

  editSnapshot(prior) {
    // A type change clears or re-signs other fields (a subtype, a limit, the share), so the undo
    // keeps every editable field as it was, and writes them back together.
    const snapshot: JsonObject = {};
    for (const key of EDITABLE) {
      snapshot[key] = prior[key] ?? null;
    }
    return snapshot;
  },

  async undoEdit(em, userId, id, raw, expected) {
    const fields = UpdateAccountChangeRequest.parse(raw);
    // A current account converted from an overdraft may still hold a 0% end date the form keeps
    // through other edits (OverdraftToCurrent1796930000000) but would refuse if sent: left as it is.
    if (fields.type !== "Credit Card") {
      delete fields.promoZeroPercentUntil;
    }
    const saved = await updateAccountIn(em, userId, id, fields, expected);
    return { updatedAt: saved.updatedAt };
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

  async applyDelete(em, userId, id, expected) {
    const deleted = await deleteAccountForChangeIn(em, userId, id, expected);
    const a = deleted.account;
    return {
      snapshot: {
        account: {
          id: a.id,
          name: deleted.storedName,
          type: a.type,
          accountSubtype: AccountSubtype.nullable().parse(a.accountSubtype ?? null),
          balance: Number(a.balance),
          interestRate: num(a.interestRate),
          monthlyContribution: num(a.monthlyContribution),
          creditLimit: num(a.creditLimit),
          promoZeroPercentUntil: a.promoZeroPercentUntil ?? null,
          termMonths: a.termMonths ?? null,
          fixedRateEndDate: a.fixedRateEndDate ?? null,
          isCurrent: a.isCurrent !== false,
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
      },
    };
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
      select: { id: true, name: true },
    });
    if (!row) {
      return null;
    }
    if (change.action !== "delete") {
      return { name: row.name };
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
