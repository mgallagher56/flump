import {
  BUDGET_ENTRY_LINK_KINDS,
  BUDGET_FREQUENCIES,
  BudgetMonth,
  BudgetPaymentDay,
  BudgetSharePercent,
  CreateBudgetEntryChangeRequest,
  etagFor,
  IsoDateTime,
  UpdateBudgetEntryChangeFields,
  UpdateBudgetEntryChangeRequest,
  Uuid,
} from "@flump/api-contract";
import {
  accountFitsBudgetLink,
  isBudgetAccountLink,
  sortedAmountChanges,
  takesBudgetPaymentDay,
} from "@flump/finance-engine";
import { formatCurrency, formatMonthYear, ordinalDay } from "@flump/format";
import { Not } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { accountName } from "../../changes/account-name";
import { matchedPlaces, revertAddsInBatch } from "../../changes/batch-writes";
import { ChangeBatchFallback, ChangeBatchRefusal } from "../../changes/change-handler";
import type {
  ChangeCall,
  ChangeHandler,
  ChangeScope,
  FieldsRefusal,
  ReviewField,
  ReviewValue,
} from "../../changes/change-handler";
import { checkInMemory, dryRunRefusal } from "../../changes/dry-run";
import { memoOverSet } from "../../changes/set-memo";
import type { SetMemo } from "../../changes/set-memo";
import { personCurrency } from "../../common/person-currency";
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import type { JsonObject, JsonValue, StagedChange } from "../../entities/import-batch.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import {
  budgetAreasSet,
  budgetLineRules,
  createBudgetEntriesIn,
  createBudgetEntryIn,
  deleteAddedBudgetEntriesIn,
  deleteBudgetEntryIn,
  newUnlinkedBudgetEntryRow,
  updateBudgetEntryIn,
} from "./budget-writes";

const AmountChanges = z.array(z.strictObject({ month: BudgetMonth, amount: z.number().finite() }));

const DueMonths = z.array(z.number().int().min(1).max(12));

/** A deleted budget entry, re-parsed before it is put back. */
export const BudgetEntrySnapshot = z.strictObject({
  id: Uuid,
  category: z.string().min(1).max(64),
  name: z.string().min(1).max(255),
  amount: z.number().finite(),
  frequency: z.enum(BUDGET_FREQUENCIES),
  isIncome: z.boolean(),
  isPrimaryIncome: z.boolean(),
  isEssential: z.boolean(),
  notes: z.string().nullable(),
  ownership: z.enum(["sole", "joint"]),
  sharePercent: BudgetSharePercent.nullable(),
  linkKind: z.enum(BUDGET_ENTRY_LINK_KINDS).nullable(),
  linkAccountId: Uuid.nullable(),
  // Defaulted for a snapshot taken before budget lines had dates (22 Dec 2026).
  startMonth: BudgetMonth.nullable().default(null),
  endMonth: BudgetMonth.nullable().default(null),
  amountChanges: AmountChanges.default([]),
  dueMonths: DueMonths.default([]),
  oneOff: z.boolean().default(false),
  paymentDay: BudgetPaymentDay.nullable().default(null),
  isDefault: z.boolean(),
  createdAt: IsoDateTime,
});
export type BudgetEntrySnapshot = z.infer<typeof BudgetEntrySnapshot>;

/**
 * An edit's undo data: the prior values of the edited fields, written back through the app's own
 * update. A savings or debt link comes back to its account only while that account is still the
 * user's, still fits and is not read by another line; otherwise the line keeps its kind with no
 * account and reads "Not set", as a restored delete does.
 */
const BudgetEntryEditSnapshot = UpdateBudgetEntryChangeFields.extend({
  // As stored: a name saved before the length limit goes back in full.
  name: z.string().optional(),
  category: z.string().optional(),
  linkAccountId: Uuid.nullable().optional(),
});

/** An undo writes back what was saved, so a name over today's limit is allowed. */
const RESTORING = { restoring: true };

/** The saved link and share an edit's staging check merges the fields over (toPrior wrote them). */
const PriorShare = z.object({
  linkKind: z.enum(BUDGET_ENTRY_LINK_KINDS).nullable(),
  ownership: z.enum(["sole", "joint"]),
  sharePercent: z.number().nullable(),
  amountChanges: AmountChanges.default([]),
  dueMonths: DueMonths.default([]),
  oneOff: z.boolean().default(false),
  startMonth: BudgetMonth.nullable().default(null),
  endMonth: BudgetMonth.nullable().default(null),
  isIncome: z.boolean().default(false),
  frequency: z.enum(BUDGET_FREQUENCIES).default("monthly"),
  paymentDay: BudgetPaymentDay.nullable().default(null),
});

const DateFields = UpdateBudgetEntryChangeFields.pick({
  startMonth: true,
  endMonth: true,
  amountChanges: true,
  dueMonths: true,
  oneOff: true,
  frequency: true,
  linkKind: true,
}).strip();

/** Fields whose change makes the write check a linked line's link against other rows. */
const LINK_RULE_FIELDS = ["linkKind", "category", "isIncome"] as const;

/** Fields whose change would alter a line's later amounts. */
const LATER_AMOUNT_FIELDS = ["amount", "frequency", "linkKind"] as const;

const BILL_FIELDS = ["frequency", "linkKind"] as const;

const PAYMENT_DAY_FIELDS = ["isIncome", "frequency", "linkKind", "oneOff", "dueMonths"] as const;

const DATE_FIELDS = [
  "startMonth",
  "endMonth",
  "amountChanges",
  "dueMonths",
  "oneOff",
  "paymentDay",
] as const;

type Add = z.infer<typeof CreateBudgetEntryChangeRequest>;
type Edit = z.infer<typeof UpdateBudgetEntryChangeRequest>;

/** The fields the review page shows, in the form's order, with how each is formatted. */
const FIELD_FORMATS: ReadonlyArray<[string, ReviewField["format"]]> = [
  ["name", "text"],
  ["category", "text"],
  ["amount", "money"],
  ["frequency", "text"],
  ["oneOff", "text"],
  ["dueMonths", "text"],
  ["startMonth", "text"],
  ["endMonth", "text"],
  ["amountChanges", "text"],
  ["paymentDay", "text"],
  ["isIncome", "text"],
  ["isEssential", "text"],
  ["ownership", "text"],
  ["sharePercent", "number"],
  ["linkKind", "text"],
  ["linkAccountId", "text"],
  ["notes", "text"],
];

/**
 * The entry's reviewable fields. The account it is linked to is shown by name (reviewContext).
 */
const toPrior = (row: BudgetEntry): JsonObject => ({
  category: row.category,
  name: row.name,
  amount: Number(row.amount),
  frequency: row.frequency,
  isIncome: row.isIncome,
  isEssential: row.isEssential,
  notes: row.notes,
  ownership: row.ownership,
  sharePercent: row.sharePercent,
  linkKind: row.linkKind,
  linkAccountId: row.linkAccountId,
  amountChanges: row.amountChanges.map(({ month, amount }) => ({ month, amount })),
  dueMonths: row.dueMonths,
  oneOff: row.oneOff,
  startMonth: row.startMonth,
  endMonth: row.endMonth,
  paymentDay: row.paymentDay,
});

const monthText = (month: string) => formatMonthYear(`${month}-01`, { month: "long" });

const DATE_TEXT: Readonly<Record<string, (value: JsonValue, currency?: string) => string>> = {
  startMonth: (value) => monthText(String(value)),
  endMonth: (value) => monthText(String(value)),
  dueMonths: (value) =>
    [...(DueMonths.safeParse(value).data ?? [])]
      .sort((a, b) => a - b)
      .map((month) => monthText(`2026-${String(month).padStart(2, "0")}`).replace(" 2026", ""))
      .join(", "),
  amountChanges: (value, currency) =>
    sortedAmountChanges(AmountChanges.safeParse(value).data ?? [])
      .map(
        ({ month, amount }) =>
          `${formatCurrency(amount, currency, { fractionDigits: 2 })} from ${monthText(month)}`,
      )
      .join("; "),
  paymentDay: (value) => ordinalDay(Number(value)),
};

const lineValue = (line: JsonObject, name: string, currency?: string): ReviewValue => {
  const value = line[name] ?? null;
  const text = DATE_TEXT[name];
  if (name === "frequency" && line.oneOff === true) {
    return "once";
  }
  return value !== null && text ? text(value, currency) || null : reviewValue(value);
};

const isDateField = (name: string) => DATE_FIELDS.some((field) => field === name);

const reviewValue = (value: JsonValue | undefined): ReviewValue =>
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "boolean" ||
  value === null
    ? value
    : null;

const ONE_OFF_FIELD_NAME: Readonly<Record<string, string>> = {
  startMonth: "setAsideFrom",
  endMonth: "dueMonth",
};

const fieldName = (name: string, line: JsonObject): string =>
  (line.oneOff === true ? ONE_OFF_FIELD_NAME[name] : undefined) ?? name;

function projectFields(
  change: StagedChange,
  current: JsonObject | null,
  context: JsonObject | null | undefined,
): Array<ReviewField> {
  const names = context && "accountBefore" in context ? context : null;
  const currency = typeof context?.currency === "string" ? context.currency : undefined;
  const { linkAccountId: _id, ...sent } = change.fields ?? {};
  const fields: JsonObject =
    "linkKind" in sent && names ? { ...sent, linkAccountId: names.accountAfter ?? null } : sent;
  const before: JsonObject = {
    ...(current ?? change.prior),
    linkAccountId: names?.accountBefore ?? null,
  };
  if (change.action === "delete") {
    return FIELD_FORMATS.flatMap(([name, format]) => {
      const saved = lineValue(before, name, currency);
      return (name === "linkAccountId" && !names) ||
        (isDateField(name) && (saved === null || saved === false))
        ? []
        : [{ name: fieldName(name, before), before: saved, after: null, format }];
    });
  }
  const after = { ...before, ...fields };
  return FIELD_FORMATS.flatMap(([name, format]) =>
    name in fields
      ? [
          {
            name: fieldName(name, after),
            before: change.action === "add" ? null : lineValue(before, name, currency),
            after: lineValue(after, name, currency),
            format,
          },
        ]
      : [],
  );
}

/**
 * The account a restored savings or debt line may read again: the user's own account that still
 * exists, is open, still fits the line's kind and is not read by another line; otherwise null, and the
 * line reads "Not set", as it does when its account is deleted.
 */
async function restorableAccount(
  em: Parameters<ChangeHandler["restore"]>[0],
  userId: string,
  snapshot: Pick<BudgetEntrySnapshot, "linkKind" | "linkAccountId">,
  /** The line being put back, when it exists (an edit's undo): its own link never takes it. */
  selfId?: string,
): Promise<string | null> {
  if (snapshot.linkAccountId === null || !isBudgetAccountLink(snapshot.linkKind)) {
    return null;
  }
  const link = { kind: snapshot.linkKind, accountId: snapshot.linkAccountId };
  return (await accountLinkRefusal(em, userId, link, selfId)) ? null : snapshot.linkAccountId;
}

interface BudgetSetMemo {
  claims: Map<string, string>;
  retyped: Map<string, string>;
}

const setMemos = new WeakMap<ChangeCall, SetMemo<BudgetSetMemo>>();

const linkedAccountOf = (change: StagedChange): string | null => {
  const id = change.fields?.linkAccountId;
  return typeof id === "string" ? id.toLowerCase() : null;
};

const readSet = (scope: ChangeScope, change: StagedChange): BudgetSetMemo =>
  memoOverSet<BudgetSetMemo>(
    setMemos,
    scope,
    change,
    () => ({ claims: new Map(), retyped: new Map() }),
    (memo, row) => {
      const type = row.fields?.type;
      if (row.kind === "account" && row.action === "edit" && typeof type === "string") {
        memo.retyped.set((row.targetId ?? "").toLowerCase(), type);
      }
      const account = row.kind === "budget_entry" ? linkedAccountOf(row) : null;
      if (account !== null && !memo.claims.has(account)) {
        memo.claims.set(account, row.ref);
      }
    },
  ).memo;

const RETYPED: FieldsRefusal = { code: "retyped_in_set", field: "linkAccountId" };

function leavesRetypedAccount(change: StagedChange, scope: ChangeScope): boolean {
  const { linkKind, linkAccountId } = change.prior ?? {};
  if (
    typeof linkAccountId !== "string" ||
    (linkKind !== "savings" && linkKind !== "debt") ||
    change.fields?.linkKind === undefined
  ) {
    return false;
  }
  const type = readSet(scope, change).retyped.get(linkAccountId.toLowerCase());
  return type !== undefined && !accountFitsBudgetLink(linkKind, type);
}

const LINK_TAKEN: FieldsRefusal = { code: "locked", field: "linkAccountId" };

async function accountLinkRefusal(
  em: EntityManager,
  userId: string,
  link: { kind: "savings" | "debt"; accountId: string },
  selfId?: string,
): Promise<FieldsRefusal | null> {
  const account = await em.getRepository(Account).findOne({
    where: { id: link.accountId, userId },
    select: { id: true, type: true, closedOn: true },
  });
  if (!account || account.closedOn || !accountFitsBudgetLink(link.kind, account.type)) {
    return { code: "account_not_countable", field: "linkAccountId" };
  }
  const taken = await em.getRepository(BudgetEntry).exists({
    where: { userId, linkAccountId: account.id, ...(selfId && { id: Not(selfId) }) },
  });
  return taken ? LINK_TAKEN : null;
}

function droppedUnsaid(saved: z.infer<typeof PriorShare>, fields: Edit): string | undefined {
  const firstSent = (keys: ReadonlyArray<keyof Edit>) =>
    keys.find((key) => (fields[key] ?? null) !== null);
  if (saved.amountChanges.length > 0 && fields.amountChanges === undefined) {
    const field = firstSent(LATER_AMOUNT_FIELDS);
    if (field !== undefined) {
      return field;
    }
  }
  const billUnsaid =
    (saved.oneOff && fields.oneOff === undefined) ||
    (saved.dueMonths.length > 0 && fields.dueMonths === undefined);
  if (billUnsaid) {
    const field = firstSent(BILL_FIELDS) ?? (fields.oneOff ? "oneOff" : undefined);
    if (field !== undefined) {
      return field;
    }
  }
  if (
    saved.oneOff &&
    fields.oneOff === false &&
    (fields.startMonth === undefined || fields.endMonth === undefined)
  ) {
    return "oneOff";
  }
  if (saved.oneOff && fields.isIncome !== undefined && fields.isIncome !== saved.isIncome) {
    return "isIncome";
  }
  if (saved.paymentDay === null || fields.paymentDay !== undefined) {
    return undefined;
  }
  const line = {
    frequency: fields.frequency ?? saved.frequency,
    isIncome: fields.isIncome ?? saved.isIncome,
    linkKind: fields.linkKind === undefined ? saved.linkKind : fields.linkKind,
    oneOff: fields.oneOff ?? saved.oneOff,
    dueMonths: fields.dueMonths ?? saved.dueMonths,
  };
  return takesBudgetPaymentDay(line)
    ? undefined
    : PAYMENT_DAY_FIELDS.find((key) => fields[key] !== undefined);
}

export const budgetEntryHandler: ChangeHandler<Add, Edit, BudgetEntrySnapshot> = {
  kind: "budget_entry",
  shortIdKind: "bud",
  actions: ["add", "edit", "delete"],
  addSchema: CreateBudgetEntryChangeRequest,
  editSchema: UpdateBudgetEntryChangeRequest,
  snapshotSchema: BudgetEntrySnapshot,
  refFields: { linkAccountId: "account" },
  takesStagedAdds: true,

  areasSet(change) {
    const fields = DateFields.parse(change.fields ?? {});
    if (change.action === "add") {
      return budgetAreasSet(null, fields);
    }
    return change.action === "edit" ? budgetAreasSet(PriorShare.parse(change.prior), fields) : [];
  },

  parentOf(change) {
    const id = linkedAccountOf(change);
    return id === null ? null : { kind: "account", id };
  },

  async listIds(em, userId) {
    return em.getRepository(BudgetEntry).find({ where: { userId }, select: { id: true } });
  },

  async loadForStage(em, userId, targetId) {
    const row = await em.getRepository(BudgetEntry).findOne({ where: { id: targetId, userId } });
    return row ? { etag: etagFor(row.updatedAt), prior: toPrior(row) } : null;
  },

  async checkFields(em, userId, change) {
    const sent = Object.keys(change.fields);
    const { linkKind: kind, linkAccountId: accountId } = change.fields;
    if (isBudgetAccountLink(kind) && accountId !== undefined) {
      const refused = await accountLinkRefusal(
        em,
        userId,
        { kind, accountId },
        change.action === "edit" ? change.targetId : undefined,
      );
      if (refused) {
        return refused;
      }
    }
    // The write reads other rows only to check a link (one line per profile fact or account).
    // Every other rule reads the fields and the saved line alone, so it runs in memory, with no
    // savepoint per row.
    if (change.action === "add") {
      if (change.fields.linkKind) {
        return dryRunRefusal(em, sent, (sp) => createBudgetEntryIn(sp, userId, change.fields));
      }
      return checkInMemory(sent, () => {
        budgetLineRules(null, change.fields);
      });
    }
    const dryRun = () =>
      dryRunRefusal(em, sent, (sp) =>
        updateBudgetEntryIn(sp, userId, change.targetId, change.fields, change.expected),
      );
    const prior = PriorShare.safeParse(change.prior);
    if (!prior.success) {
      return dryRun();
    }
    const linkKind =
      change.fields.linkKind !== undefined ? change.fields.linkKind : prior.data.linkKind;
    // A linked line stores no amount of its own (the write keeps 0), so an amount sent for it
    // would be dropped without a word: refused instead. Unlinking sends the amount with the null.
    if (change.fields.amount !== undefined && linkKind !== null) {
      return { field: "amount" };
    }
    const hidden = droppedUnsaid(prior.data, change.fields);
    if (hidden !== undefined) {
      return { field: hidden };
    }
    if (linkKind !== null && LINK_RULE_FIELDS.some((key) => change.fields[key] !== undefined)) {
      return dryRun();
    }
    return checkInMemory(sent, () => {
      budgetLineRules(prior.data, change.fields);
    });
  },

  async recheck(em, userId, change, scope) {
    if (leavesRetypedAccount(change, scope)) {
      return RETYPED;
    }
    const accountId = linkedAccountOf(change);
    const kind = change.fields?.linkKind;
    return accountId !== null && (kind === "savings" || kind === "debt")
      ? accountLinkRefusal(em, userId, { kind, accountId }, change.targetId)
      : null;
  },

  async checkSet(_em, _userId, change, scope) {
    const accountId = linkedAccountOf(change);
    const kind = change.fields?.linkKind;
    if (accountId === null || (kind !== "savings" && kind !== "debt")) {
      return null;
    }
    const { claims, retyped } = readSet(scope, change);
    const type = retyped.get(accountId);
    if (type !== undefined && !accountFitsBudgetLink(kind, type)) {
      return RETYPED;
    }
    const first = claims.get(accountId);
    return first !== undefined && first !== change.ref ? LINK_TAKEN : null;
  },

  async findDuplicates(em, userId, adds) {
    // findDuplicate for every add in one read: the adds' places that match a line.
    if (adds.length === 0) {
      return [];
    }
    const found: Array<{ n: string }> = await em.query(
      `SELECT DISTINCT "i"."n"
         FROM unnest($2::text[], $3::boolean[], $4::text[])
              WITH ORDINALITY AS "i"("category", "is_income", "name", "n")
         JOIN "budget_entries" "b"
           ON "b"."user_id" = $1 AND "b"."category" = "i"."category"
          AND "b"."is_income" = "i"."is_income" AND lower(btrim("b"."name")) = "i"."name"`,
      [
        userId,
        adds.map((add) => add.category),
        adds.map((add) => add.isIncome ?? false),
        adds.map((add) => add.name.trim().toLowerCase()),
      ],
    );
    return matchedPlaces(adds.length, found);
  },

  async findDuplicate(em, userId, fields) {
    // Same category and income flag, and the same name ignoring case and spaces.
    const count = await em
      .getRepository(BudgetEntry)
      .createQueryBuilder("b")
      .where('"b"."user_id" = :userId', { userId })
      .andWhere('"b"."category" = :category', { category: fields.category })
      .andWhere('"b"."is_income" = :isIncome', { isIncome: fields.isIncome ?? false })
      .andWhere('lower(btrim("b"."name")) = :name', { name: fields.name.trim().toLowerCase() })
      .getCount();
    return count > 0;
  },

  async applyAdd(em, userId, fields) {
    const saved = await createBudgetEntryIn(em, userId, fields);
    return { id: saved.id, updatedAt: saved.updatedAt };
  },

  async applyAdds(em, userId, adds) {
    // A line with no link reads no other row: built here by the form's own rules and saved in one
    // INSERT a thousand lines (a change set can hold 5,000). A linked line (one for take-home pay,
    // one for housing and one an account at most) reads the user's other linked lines: saved
    // one at a time, in order, as applyAdd saves it. The batch's unlinked lines are never read by
    // those checks, so saving them after changes nothing. A refusal names the first change in
    // order the one-at-a-time commit would refuse.
    const out: Array<{ id: string; updatedAt: Date }> = [];
    const unlinked: Array<{ at: number; row: ReturnType<typeof newUnlinkedBudgetEntryRow> }> = [];
    for (const [at, { fields }] of adds.entries()) {
      try {
        if (fields.linkKind) {
          const saved = await createBudgetEntryIn(em, userId, fields);
          out[at] = { id: saved.id, updatedAt: saved.updatedAt };
        } else {
          unlinked.push({ at, row: newUnlinkedBudgetEntryRow(userId, fields) });
        }
      } catch (error) {
        throw new ChangeBatchRefusal(at, error);
      }
    }
    const inserted = await createBudgetEntriesIn(
      em,
      unlinked.map((line) => line.row),
    );
    for (const [i, line] of unlinked.entries()) {
      const saved = inserted[i];
      if (!saved) {
        throw new Error("A budget line of the batch was not inserted");
      }
      out[line.at] = saved;
    }
    return out;
  },

  // Only adds undo in a batch (deleteAddedBudgetEntriesIn); edits and deletes one at a time.
  revertsInBatch: ["add"],

  async revertBatch(em, userId, entries) {
    return revertAddsInBatch(
      entries,
      (adds) => deleteAddedBudgetEntriesIn(em, userId, adds),
      () => new ChangeBatchFallback("A budget batch undo takes adds only"),
    );
  },

  async applyEdit(em, userId, id, fields, expected) {
    const saved = await updateBudgetEntryIn(em, userId, id, fields, expected);
    return { updatedAt: saved.updatedAt };
  },

  editSnapshot(prior, edited) {
    const snapshot: JsonObject = {};
    for (const key of Object.keys(edited)) {
      snapshot[key] = prior[key] ?? null;
    }
    // Linking stores the amount as 0; any edit may change it, so the stored one always goes back.
    snapshot.amount = prior.amount ?? 0;
    // Ownership and share are one pair: an edit of either keeps both, so the undo of joint 30%
    // made sole puts back 30%, not the 50% a joint line without a share would get.
    if ("ownership" in edited || "sharePercent" in edited) {
      snapshot.ownership = prior.ownership ?? "sole";
      snapshot.sharePercent = prior.sharePercent ?? null;
    }
    // A link change also moves the account and the share (a linked line takes its share from
    // the link), so the undo puts all three back together.
    if ("linkKind" in edited) {
      snapshot.linkAccountId = prior.linkAccountId ?? null;
      snapshot.ownership = prior.ownership ?? "sole";
      snapshot.sharePercent = prior.sharePercent ?? null;
    }
    if (["frequency", "linkKind", ...DATE_FIELDS].some((key) => key in edited)) {
      for (const key of DATE_FIELDS) {
        const saved = prior[key];
        if (saved !== undefined) {
          snapshot[key] = saved;
        }
      }
    }
    return snapshot;
  },

  async undoEdit(em, userId, id, raw, expected) {
    const fields = BudgetEntryEditSnapshot.parse(raw);
    const { linkKind, linkAccountId, paymentDay } = fields;
    if (
      !isBudgetAccountLink(linkKind) ||
      linkAccountId === undefined ||
      linkAccountId === null ||
      (await restorableAccount(em, userId, { linkKind, linkAccountId }, id)) !== null
    ) {
      const saved = await updateBudgetEntryIn(em, userId, id, fields, expected, RESTORING);
      return { updatedAt: saved.updatedAt };
    }
    // The account is gone or closed, no longer fits or is read by another line: the rest goes back through
    // the app's update unlinked, then the line takes its kind back with no account ("Not set"),
    // as a restored delete does. A linked line stores sole, no share and amount 0, which the
    // snapshot holds, so the row stays within the table's checks.
    await updateBudgetEntryIn(
      em,
      userId,
      id,
      {
        ...fields,
        linkKind: null,
        linkAccountId: undefined,
        ...(paymentDay && { paymentDay: null }),
      },
      expected,
      RESTORING,
    );
    const repo = em.getRepository(BudgetEntry);
    await repo.update(
      { id, userId },
      { linkKind, linkAccountId: null, ...(paymentDay && { paymentDay }) },
    );
    const row = await repo.findOneOrFail({ where: { id, userId }, select: { updatedAt: true } });
    return { updatedAt: row.updatedAt };
  },

  async applyDelete(em, userId, id, expected) {
    const row = await deleteBudgetEntryIn(em, userId, id, expected);
    return {
      snapshot: {
        id: row.id,
        category: row.category,
        name: row.name,
        amount: Number(row.amount),
        frequency: row.frequency,
        isIncome: row.isIncome,
        isPrimaryIncome: row.isPrimaryIncome,
        isEssential: row.isEssential,
        notes: row.notes,
        ownership: row.ownership,
        sharePercent: row.sharePercent,
        linkKind: row.linkKind,
        linkAccountId: row.linkAccountId,
        startMonth: row.startMonth,
        endMonth: row.endMonth,
        amountChanges: row.amountChanges.map(({ month, amount }) => ({ month, amount })),
        dueMonths: row.dueMonths,
        oneOff: row.oneOff,
        paymentDay: row.paymentDay,
        isDefault: row.isDefault,
        createdAt: row.createdAt.toISOString(),
      },
    };
  },

  async restore(em, userId, raw) {
    const snapshot = BudgetEntrySnapshot.parse(raw);
    const repo = em.getRepository(BudgetEntry);
    // Any row with this id, the user's or not: an id in use again is never overwritten.
    if (await repo.exists({ where: { id: snapshot.id } })) {
      return "kept";
    }
    // One line per profile fact: when a take-home or housing line was added since, the unique
    // index refuses this insert and the undo's savepoint keeps the change (revertChanges).
    await repo.insert({
      id: snapshot.id,
      userId,
      category: snapshot.category,
      name: snapshot.name,
      amount: snapshot.amount,
      frequency: snapshot.frequency,
      isIncome: snapshot.isIncome,
      isPrimaryIncome: snapshot.isPrimaryIncome,
      isEssential: snapshot.isEssential,
      notes: snapshot.notes,
      ownership: snapshot.ownership,
      sharePercent: snapshot.sharePercent,
      linkKind: snapshot.linkKind,
      linkAccountId: await restorableAccount(em, userId, snapshot),
      startMonth: snapshot.startMonth,
      endMonth: snapshot.endMonth,
      amountChanges: snapshot.amountChanges,
      dueMonths: snapshot.dueMonths,
      oneOff: snapshot.oneOff,
      paymentDay: snapshot.paymentDay,
      isDefault: snapshot.isDefault,
      createdAt: new Date(snapshot.createdAt),
    });
    return "restored";
  },

  async reviewContext(em, userId, change, current): Promise<JsonObject | null> {
    const saved = current ?? change.prior;
    const before = saved?.linkAccountId;
    const after = change.fields?.linkAccountId;
    const linked = typeof before === "string" || typeof after === "string";
    const later = [saved?.amountChanges, change.fields?.amountChanges].some(
      (changes) => Array.isArray(changes) && changes.length > 0,
    );
    return {
      ...(linked && {
        accountBefore: await accountName(em, userId, before),
        accountAfter: await accountName(em, userId, after),
      }),
      ...(later && { currency: await personCurrency(em.getRepository(UserProfile), userId) }),
    };
  },

  project(change, current, context) {
    const fields = change.fields ?? {};
    const live = current ?? change.prior ?? {};
    const title = change.action === "add" ? fields.name : live.name;
    return {
      title: typeof title === "string" ? title.trim() : "",
      fields: projectFields(change, current, context),
    };
  },
};
