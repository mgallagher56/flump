import {
  AccountSubtype,
  AccountType,
  CreateTaxRecordChangeRequest,
  etagFor,
  IsoDate,
  IsoDateTime,
  TAX_RECORD_FREQUENCIES,
  TAX_RECORD_SOURCES,
  TAX_RECORD_TYPES,
  UpdateTaxRecordChangeRequest,
  Uuid,
} from "@flump/api-contract";
import { In } from "typeorm";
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
import { Account } from "../../entities/account.entity";
import type { JsonObject, JsonValue, StagedChange } from "../../entities/import-batch.entity";
import { Invoice } from "../../entities/invoice.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import {
  accountFitsRecord,
  assertAccountFits,
  assertMergedTaxRecordRules,
  createTaxRecordIn,
  createTaxRecordsIn,
  deleteAddedTaxRecordsIn,
  deleteTaxRecordIn,
  isInvoicePayment,
  newTaxRecordRow,
  pickTaxRecordFields,
  taxRecordHasReceipt,
  updateTaxRecordIn,
  withAnnualEndDate,
} from "./tax-writes";

/**
 * A deleted Self Assessment record, re-parsed before it is put back. It never carries a receipt:
 * an agent may not delete a record that has one (owner, 10 Dec), so a restored record has none.
 * `invoiceIds` are the paid invoices that were synced to it, whose link the delete cleared.
 */
export const TaxRecordSnapshot = z.strictObject({
  id: Uuid,
  type: z.enum(TAX_RECORD_TYPES),
  source: z.enum(TAX_RECORD_SOURCES),
  category: z.string().min(1).max(64),
  name: z.string().min(1).max(255),
  amount: z.number().finite(),
  frequency: z.enum(TAX_RECORD_FREQUENCIES),
  date: IsoDate,
  endDate: IsoDate.nullable(),
  notes: z.string().nullable(),
  accountId: Uuid.nullable(),
  invoiceIds: z.array(Uuid).max(100),
  createdAt: IsoDateTime,
});
export type TaxRecordSnapshot = z.infer<typeof TaxRecordSnapshot>;

type Add = z.infer<typeof CreateTaxRecordChangeRequest>;
type Edit = z.infer<typeof UpdateTaxRecordChangeRequest>;

/** The fields the review page shows, in the form's order, with how each is formatted. */
const FIELD_FORMATS: ReadonlyArray<[string, ReviewField["format"]]> = [
  ["name", "text"],
  ["amount", "money"],
  ["frequency", "text"],
  ["date", "date"],
  ["endDate", "date"],
  ["source", "text"],
  ["type", "text"],
  ["category", "text"],
  ["accountId", "text"],
  ["notes", "text"],
];

/** The record's reviewable fields: what an edit can change. Never the receipt. */
const toPrior = (row: TaxRecord): JsonObject => ({
  type: row.type,
  source: row.source,
  category: row.category,
  name: row.name,
  amount: Number(row.amount),
  frequency: row.frequency,
  date: row.date,
  endDate: row.endDate,
  notes: row.notes,
  accountId: row.accountId,
});

/** The stored fields the merged-record rules read, from an edit's prior (as toPrior wrote it). */
const PriorRuleFields = z.object({
  type: z.enum(TAX_RECORD_TYPES),
  source: z.enum(TAX_RECORD_SOURCES),
  category: z.string(),
  frequency: z.enum(TAX_RECORD_FREQUENCIES),
  date: z.string(),
  endDate: z.string().nullable(),
  accountId: z.string().nullish(),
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
  names: JsonObject | null | undefined,
): Array<ReviewField> {
  const sent = change.fields ?? {};
  const fields = "accountId" in sent ? { ...sent, accountId: names?.accountAfter ?? null } : sent;
  const before: JsonObject = {
    ...(current ?? change.prior),
    accountId: names?.accountBefore ?? null,
  };
  if (change.action === "delete") {
    return FIELD_FORMATS.flatMap(([name, format]) =>
      name === "accountId" && !names
        ? []
        : [{ name, before: reviewValue(before[name] ?? null), after: null, format }],
    );
  }
  return FIELD_FORMATS.flatMap(([name, format]) =>
    name in fields
      ? [
          {
            name,
            before: change.action === "add" ? null : reviewValue(before[name] ?? null),
            after: reviewValue(fields[name] ?? null),
            format,
          },
        ]
      : [],
  );
}

const linkedAccountOf = (change: StagedChange): string | null => {
  const id = change.fields?.accountId;
  return typeof id === "string" ? id.toLowerCase() : null;
};

const ACCOUNT_UNFIT: FieldsRefusal = { code: "account_not_countable", field: "accountId" };

async function unfitAccount(
  em: EntityManager,
  userId: string,
  id: string,
  record: { source?: unknown; category?: unknown },
): Promise<FieldsRefusal | null> {
  const account = await em.getRepository(Account).findOne({
    where: { id: id.toLowerCase(), userId },
    select: { id: true, type: true, accountSubtype: true },
  });
  return account && accountFitsRecord(record, account) ? null : ACCOUNT_UNFIT;
}

const AccountShape = z.object({ type: AccountType, accountSubtype: AccountSubtype.nullish() });

type Retyped = Map<string, Pick<Account, "type" | "accountSubtype">>;

const setMemos = new WeakMap<ChangeCall, SetMemo<Retyped>>();

const retypedIn = (scope: ChangeScope, change: StagedChange): Retyped =>
  memoOverSet<Retyped>(
    setMemos,
    scope,
    change,
    () => new Map(),
    (retyped, row) => {
      const after = AccountShape.safeParse({ ...row.prior, ...row.fields });
      if (row.kind === "account" && row.action === "edit" && row.targetId && after.success) {
        const { type, accountSubtype = null } = after.data;
        retyped.set(row.targetId.toLowerCase(), { type, accountSubtype });
      }
    },
  ).memo;

const RETYPED: FieldsRefusal = { code: "retyped_in_set", field: "accountId" };

function leavesRetypedAccount(change: StagedChange, scope: ChangeScope): boolean {
  const left = change.prior?.accountId;
  if (typeof left !== "string" || change.fields?.accountId === undefined) {
    return false;
  }
  const account = retypedIn(scope, change).get(left.toLowerCase());
  return account !== undefined && !accountFitsRecord(change.prior ?? {}, account);
}

export const taxRecordHandler: ChangeHandler<Add, Edit, TaxRecordSnapshot> = {
  kind: "tax_record",
  shortIdKind: "tax",
  actions: ["add", "edit", "delete"],
  addSchema: CreateTaxRecordChangeRequest,
  editSchema: UpdateTaxRecordChangeRequest,
  snapshotSchema: TaxRecordSnapshot,
  refFields: { accountId: "account" },
  takesStagedAdds: true,

  parentOf(change) {
    const id = linkedAccountOf(change);
    return id === null ? null : { kind: "account", id };
  },

  async listIds(em, userId) {
    return em.getRepository(TaxRecord).find({ where: { userId }, select: { id: true } });
  },

  async loadForStage(em, userId, targetId) {
    const row = await em.getRepository(TaxRecord).findOne({ where: { id: targetId, userId } });
    if (!row) {
      return null;
    }
    // Owner, 10 Dec: an agent may edit a record with a receipt but never delete it.
    const hasReceipt = await taxRecordHasReceipt(em, userId, targetId);
    return {
      etag: etagFor(row.updatedAt),
      prior: toPrior(row),
      ...(hasReceipt && { refusesDelete: "has_receipt" as const }),
    };
  },

  async checkFields(em, userId, change) {
    const sent = Object.keys(change.fields);
    const { accountId } = change.fields;
    if (typeof accountId === "string") {
      const record = { ...(change.action === "edit" && change.prior), ...change.fields };
      const refused = await unfitAccount(em, userId, accountId, record);
      if (refused) {
        return refused;
      }
    }
    if (change.action === "add") {
      // With the account checked, no rule of the write reads another row: the form's field rules
      // run in memory, with no savepoint per row.
      return checkInMemory(sent, () => {
        withAnnualEndDate(pickTaxRecordFields(change.fields));
      });
    }
    const prior = PriorRuleFields.safeParse(change.prior);
    // A new source or category can stop fitting the record's account, which only the database
    // knows: that edit is tried in a rolled-back savepoint.
    const moved = "source" in change.fields || "category" in change.fields;
    if (!prior.success || (moved && prior.data.accountId !== null)) {
      return dryRunRefusal(em, sent, (sp) =>
        updateTaxRecordIn(sp, userId, change.targetId, change.fields, change.expected),
      );
    }
    // Every other rule reads the merged record alone, so it runs in memory over the prior.
    return checkInMemory(sent, () => {
      const picked = pickTaxRecordFields(change.fields);
      const merged: Partial<TaxRecord> = { ...prior.data, ...picked };
      assertMergedTaxRecordRules(merged, picked);
      withAnnualEndDate(merged);
    });
  },

  async recheck(em, userId, change, scope) {
    if (leavesRetypedAccount(change, scope)) {
      return RETYPED;
    }
    const id = linkedAccountOf(change);
    return id === null ? null : unfitAccount(em, userId, id, { ...change.prior, ...change.fields });
  },

  async checkSet(_em, _userId, change, scope) {
    const id = linkedAccountOf(change);
    if (id === null) {
      return null;
    }
    const account = retypedIn(scope, change).get(id);
    return account && !accountFitsRecord({ ...change.prior, ...change.fields }, account)
      ? RETYPED
      : null;
  },

  async findDuplicates(em, userId, adds) {
    // findDuplicate for every add in one read: the adds' places that match a record.
    if (adds.length === 0) {
      return [];
    }
    const found: Array<{ n: string }> = await em.query(
      `SELECT DISTINCT "i"."n"
         FROM unnest($2::date[], $3::text[], $4::text[], $5::text[], $6::numeric[], $7::text[])
              WITH ORDINALITY AS "i"("date", "type", "source", "category", "amount", "name", "n")
         JOIN "tax_records" "t"
           ON "t"."user_id" = $1 AND "t"."date" = "i"."date" AND "t"."type" = "i"."type"
          AND "t"."source" = "i"."source" AND "t"."category" = "i"."category"
          AND "t"."amount" = "i"."amount" AND lower(btrim("t"."name")) = "i"."name"`,
      [
        userId,
        adds.map((add) => add.date),
        adds.map((add) => add.type),
        adds.map((add) => add.source),
        adds.map((add) => add.category),
        adds.map((add) => add.amount),
        adds.map((add) => add.name.trim().toLowerCase()),
      ],
    );
    return matchedPlaces(adds.length, found);
  },

  async findDuplicate(em, userId, fields) {
    // Same date, type, source, category and amount, and the same name ignoring case and spaces.
    const count = await em
      .getRepository(TaxRecord)
      .createQueryBuilder("t")
      .where('"t"."user_id" = :userId', { userId })
      .andWhere('"t"."date" = :date', { date: fields.date })
      .andWhere('"t"."type" = :type', { type: fields.type })
      .andWhere('"t"."source" = :source', { source: fields.source })
      .andWhere('"t"."category" = :category', { category: fields.category })
      .andWhere('"t"."amount" = :amount', { amount: fields.amount })
      .andWhere('lower(btrim("t"."name")) = :name', { name: fields.name.trim().toLowerCase() })
      .getCount();
    return count > 0;
  },

  async applyAdd(em, userId, fields) {
    const saved = await createTaxRecordIn(em, userId, fields);
    return { id: saved.id, updatedAt: saved.updatedAt };
  },

  async applyAdds(em, userId, adds) {
    // One INSERT a thousand records rather than one a record: a change set can hold 5,000. Each
    // row is built by the form's own rules first, over one read of the accounts they name, so a
    // refusal names its change and nothing is written.
    const ids = [...new Set(adds.flatMap(({ fields }) => fields.accountId ?? []))];
    const accounts = new Map(
      ids.length === 0
        ? []
        : (await em.getRepository(Account).find({ where: { userId, id: In(ids) } })).map(
            (account) => [account.id, account] as const,
          ),
    );
    const rows = adds.map(({ fields }, at) => {
      try {
        const row = newTaxRecordRow(userId, fields);
        assertAccountFits(row, accounts);
        return row;
      } catch (error) {
        throw new ChangeBatchRefusal(at, error);
      }
    });
    return createTaxRecordsIn(em, rows);
  },

  // Only adds undo in a batch (deleteAddedTaxRecordsIn); edits and deletes one at a time.
  revertsInBatch: ["add"],

  async revertBatch(em, userId, entries) {
    return revertAddsInBatch(
      entries,
      (adds) => deleteAddedTaxRecordsIn(em, userId, adds),
      () => new ChangeBatchFallback("A Self Assessment batch undo takes adds only"),
    );
  },

  async applyEdit(em, userId, id, fields, expected) {
    const saved = await updateTaxRecordIn(em, userId, id, fields, expected);
    return { updatedAt: saved.updatedAt };
  },

  editSnapshot(prior, edited) {
    const snapshot: JsonObject = {};
    for (const key of Object.keys(edited)) {
      snapshot[key] = prior[key] ?? null;
    }
    // An annual record's end date follows its date (the domain derives it), so an edit of the
    // date or the frequency keeps the end date it had, for the undo to put back.
    if ("date" in edited || "frequency" in edited) {
      snapshot.endDate = prior.endDate ?? null;
    }
    return snapshot;
  },

  async undoEdit(em, userId, id, raw, expected) {
    const fields = UpdateTaxRecordChangeRequest.parse(raw);
    if (typeof fields.accountId === "string") {
      const saved = await em
        .getRepository(TaxRecord)
        .findOne({ where: { id, userId }, select: { id: true, source: true, category: true } });
      const { source = saved?.source, category = saved?.category } = fields;
      if (await unfitAccount(em, userId, fields.accountId, { source, category })) {
        fields.accountId = null;
      }
    }
    const saved = await updateTaxRecordIn(em, userId, id, fields, expected);
    return { updatedAt: saved.updatedAt };
  },

  async applyDelete(em, userId, id, expected) {
    const { record, invoiceIds } = await deleteTaxRecordIn(em, userId, id, expected, {
      keepIfReceipt: true,
    });
    return {
      snapshot: {
        id: record.id,
        type: record.type,
        source: record.source,
        category: record.category,
        name: record.name,
        amount: Number(record.amount),
        frequency: record.frequency,
        date: record.date,
        endDate: record.endDate,
        notes: record.notes,
        accountId: record.accountId,
        invoiceIds,
        createdAt: record.createdAt.toISOString(),
      },
    };
  },

  async restore(em, userId, raw) {
    const snapshot = TaxRecordSnapshot.parse(raw);
    const repo = em.getRepository(TaxRecord);
    // Any row with this id, the user's or not: an id in use again is never overwritten.
    if (await repo.exists({ where: { id: snapshot.id } })) {
      return "kept";
    }
    // A record an invoice added comes back only for an invoice still paid, with no record since and
    // not issued again since (its amount could differ). Otherwise its income is gone or already
    // counted, so putting it back would count it wrongly.
    const invoices =
      snapshot.invoiceIds.length === 0
        ? []
        : (
            await em.getRepository(Invoice).find({
              where: { userId, id: In(snapshot.invoiceIds) },
              order: { id: "ASC" },
              lock: { mode: "pessimistic_write" },
            })
          ).filter(
            (invoice) =>
              invoice.status === "paid" &&
              invoice.taxRecordId === null &&
              (!invoice.issuedAt || invoice.issuedAt <= new Date(snapshot.createdAt)),
          );
    if (snapshot.invoiceIds.length > 0 && invoices.length === 0) {
      return "kept";
    }
    const paidDate = isInvoicePayment(snapshot) ? invoices[0]?.paidDate : null;
    // The account link was ON DELETE SET NULL: it comes back only to the user's own account that
    // still exists and still fits the record, as the form would allow.
    const account =
      snapshot.accountId === null
        ? null
        : await em.getRepository(Account).findOne({
            where: { id: snapshot.accountId, userId },
            select: { id: true, type: true, accountSubtype: true },
          });
    const accountId = account && accountFitsRecord(snapshot, account) ? account.id : null;
    // Rebuilt through the form's own rules, as an add would be (an annual record's end date
    // derived from its date); a record the form would now refuse stays deleted (kept). Only the
    // id and the creation time come back as they were.
    const fields = withAnnualEndDate(
      pickTaxRecordFields({
        type: snapshot.type,
        source: snapshot.source,
        category: snapshot.category,
        name: snapshot.name,
        amount: snapshot.amount,
        frequency: snapshot.frequency,
        // The paid date may have moved while the record was gone.
        date: paidDate ?? snapshot.date,
        endDate: snapshot.endDate,
        notes: snapshot.notes,
      }),
    );
    await repo.insert({
      ...fields,
      id: snapshot.id,
      userId,
      receiptFilename: null,
      receiptMimeType: null,
      receiptData: null,
      accountId,
      createdAt: new Date(snapshot.createdAt),
    });
    // The invoices' version stays as it is.
    if (invoices.length > 0) {
      await em.query(
        `UPDATE "invoices" SET "tax_record_id" = $1
         WHERE "id" = ANY($2::uuid[]) AND "user_id" = $3`,
        [snapshot.id, invoices.map((invoice) => invoice.id), userId],
      );
    }
    return "restored";
  },

  async reviewContext(em, userId, change, current): Promise<JsonObject | null> {
    const before = (current ?? change.prior)?.accountId;
    const after = change.fields?.accountId;
    return typeof before === "string" || typeof after === "string"
      ? {
          accountBefore: await accountName(em, userId, before),
          accountAfter: await accountName(em, userId, after),
        }
      : null;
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
