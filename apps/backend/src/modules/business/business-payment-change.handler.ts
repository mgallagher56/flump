import {
  BUSINESS_PAYMENTS_MAX,
  CreateBusinessPaymentChangeRequest,
  etagFor,
  IsoDateTime,
  SaveBusinessPaymentRequest,
  UpdateBusinessPaymentChangeRequest,
  Uuid,
} from "@flump/api-contract";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import type { ChangeHandler, ReviewField } from "../../changes/change-handler";
import { dryRunRefusal } from "../../changes/dry-run";
import { BusinessCost } from "../../entities/business-cost.entity";
import { BusinessPayment } from "../../entities/business-payment.entity";
import type { JsonObject, JsonValue, StagedChange } from "../../entities/import-batch.entity";
import { lockOwnBusiness, ownBusiness } from "./business-access";
import { capRefusal, changeName, editedBefore, originalOf, reviewFields } from "./business-changes";
import { createPaymentIn, deletePaymentIn, updatePaymentIn } from "./business-writes";

const BusinessPaymentSnapshot = z.strictObject({
  id: Uuid,
  payment: SaveBusinessPaymentRequest,
  businessId: Uuid.optional(),
  createdAt: IsoDateTime,
});
type BusinessPaymentSnapshot = z.infer<typeof BusinessPaymentSnapshot>;

const FIELD_FORMATS: ReadonlyArray<[string, ReviewField["format"]]> = [
  ["name", "text"],
  ["cost", "text"],
  ["paidTo", "text"],
  ["amount", "money"],
  ["originalPrice", "text"],
  ["rate", "number"],
  ["paidOn", "date"],
  ["paidBy", "text"],
  ["sharePercent", "number"],
  ["repaidOn", "date"],
  ["notes", "text"],
];

const formOf = (row: BusinessPayment): SaveBusinessPaymentRequest => ({
  costId: row.costId,
  name: row.name,
  paidTo: row.paidTo,
  amount: row.amount,
  original: originalOf(row),
  paidOn: row.paidOn,
  paidBy: row.paidBy,
  paidByMemberId: row.paidByMemberId,
  sharePercent: row.sharePercent,
  repaidOn: row.repaidOn,
  notes: row.notes,
});

async function findPayment(
  em: EntityManager,
  userId: string,
  id: string,
): Promise<BusinessPayment | null> {
  const business = await ownBusiness(em, userId);
  return business && em.getRepository(BusinessPayment).findOneBy({ id, businessId: business.id });
}

async function findCost(
  em: EntityManager,
  userId: string,
  id: string,
): Promise<BusinessCost | null> {
  const business = await ownBusiness(em, userId);
  return business && em.getRepository(BusinessCost).findOneBy({ id, businessId: business.id });
}

async function saveOver(
  em: EntityManager,
  userId: string,
  id: string,
  fields: UpdateBusinessPaymentChangeRequest,
  expected: Date,
): Promise<{ updatedAt: Date }> {
  const row = await findPayment(em, userId, id);
  const body = SaveBusinessPaymentRequest.parse({ ...(row && formOf(row)), ...fields });
  return updatePaymentIn(em, await lockOwnBusiness(em, userId, "Payment"), id, body, expected);
}

const namesPayer = (fields: JsonObject): boolean => "paidBy" in fields;

const namedCost = (change: StagedChange): string | null => {
  const costId = change.fields?.costId;
  return typeof costId === "string" ? costId.toLowerCase() : null;
};

const stagedCost = (
  changes: ReadonlyArray<StagedChange> | undefined,
  costId: string | null,
): StagedChange | undefined =>
  costId === null
    ? undefined
    : changes?.find((row) => row.kind === "business_cost" && row.newId === costId);

export const businessPaymentHandler: ChangeHandler<
  CreateBusinessPaymentChangeRequest,
  UpdateBusinessPaymentChangeRequest,
  BusinessPaymentSnapshot
> = {
  kind: "business_payment",
  shortIdKind: "bpay",
  commitOrder: 1,
  actions: ["add", "edit", "delete"],
  refFields: { costId: "business_cost" },
  takesStagedAdds: true,
  addSchema: CreateBusinessPaymentChangeRequest,
  editSchema: UpdateBusinessPaymentChangeRequest,
  snapshotSchema: BusinessPaymentSnapshot,
  unreadFields: ["notes"],
  detailFields: ["name", "paidTo"],

  parentOf(change) {
    const id = namedCost(change);
    return id === null ? null : { kind: "business_cost", id };
  },

  uses(change, staged) {
    const cost = stagedCost(staged, namedCost(change));
    return cost ? [cost.ref] : [];
  },

  async listIds(em, userId) {
    const business = await ownBusiness(em, userId);
    return business
      ? em
          .getRepository(BusinessPayment)
          .find({ where: { businessId: business.id }, select: { id: true } })
      : [];
  },

  async loadForStage(em, userId, targetId) {
    const row = await findPayment(em, userId, targetId);
    return (
      row && {
        etag: etagFor(row.updatedAt),
        prior: formOf(row),
        ...(row.paidByMemberId !== null && { locksEdit: namesPayer }),
        ...(row.receiptFilename !== null && { refusesDelete: "has_receipt" as const }),
      }
    );
  },

  async checkFields(em, userId, change, scope) {
    const sent = Object.keys(change.fields);
    const savedFields = (fields: SaveBusinessPaymentRequest) =>
      stagedCost(scope?.changes, fields.costId) ? { ...fields, costId: null } : fields;
    if (change.action === "add") {
      if (!(await ownBusiness(em, userId))) {
        return { code: "kind_not_available" };
      }
      return dryRunRefusal(em, sent, async (sp) =>
        createPaymentIn(
          sp,
          await lockOwnBusiness(sp, userId, "Business"),
          savedFields(change.fields),
        ),
      );
    }
    const merged = SaveBusinessPaymentRequest.safeParse({ ...change.prior, ...change.fields });
    if (!merged.success) {
      return { field: String(merged.error.issues[0]?.path[0]) };
    }
    return dryRunRefusal(em, sent, async (sp) =>
      updatePaymentIn(
        sp,
        await lockOwnBusiness(sp, userId, "Payment"),
        change.targetId,
        savedFields(merged.data),
        change.expected,
      ),
    );
  },

  async recheck(em, userId, change, scope) {
    const costId = namedCost(change);
    return costId === null ||
      stagedCost(scope.changes, costId) ||
      (await findCost(em, userId, costId))
      ? null
      : { field: "costId" };
  },

  async checkSet(em, userId, change, scope) {
    return capRefusal(em, userId, change, scope, BusinessPayment, BUSINESS_PAYMENTS_MAX);
  },

  async findDuplicate(em, userId, fields) {
    const business = await ownBusiness(em, userId);
    return (
      business !== null &&
      em
        .getRepository(BusinessPayment)
        .createQueryBuilder("p")
        .where('"p"."business_id" = :id', { id: business.id })
        .andWhere('"p"."paid_on" = :paidOn', { paidOn: fields.paidOn })
        .andWhere('"p"."amount" = :amount', { amount: fields.amount })
        .andWhere('lower(btrim("p"."name")) = lower(:name)', { name: fields.name })
        .getExists()
    );
  },

  async applyAdd(em, userId, fields) {
    const { id, updatedAt } = await createPaymentIn(
      em,
      await lockOwnBusiness(em, userId, "Business"),
      fields,
    );
    return { id, updatedAt };
  },

  async applyEdit(em, userId, id, fields, expected) {
    const { updatedAt } = await saveOver(em, userId, id, fields, expected);
    return { updatedAt };
  },

  editSnapshot: editedBefore,

  async undoEdit(em, userId, id, raw, expected) {
    const fields = UpdateBusinessPaymentChangeRequest.parse(raw);
    if (fields.costId && !(await findCost(em, userId, fields.costId))) {
      fields.costId = null;
    }
    const { updatedAt } = await saveOver(em, userId, id, fields, expected);
    return { updatedAt };
  },

  async applyDelete(em, userId, id, expected) {
    const row = await deletePaymentIn(em, await lockOwnBusiness(em, userId, "Payment"), id, {
      expected,
      keepIfReceipt: true,
    });
    const { businessId } = row;
    const createdAt = row.createdAt.toISOString();
    return { snapshot: { id, businessId, payment: formOf(row), createdAt } };
  },

  async restore(em, userId, { id, businessId, payment, createdAt }) {
    const place = await lockOwnBusiness(em, userId, "Business", businessId);
    const cost = payment.costId === null ? null : await findCost(em, userId, payment.costId);
    const body = { ...payment, costId: cost?.id ?? null };
    await createPaymentIn(em, place, body, {
      id,
      createdAt: new Date(createdAt),
    });
    return "restored";
  },

  async reviewContext(em, userId, change, current, scope) {
    const nameOf = async (id: JsonValue | undefined) => {
      if (typeof id !== "string") {
        return null;
      }
      const staged = stagedCost(scope.changes, id.toLowerCase());
      return staged ? changeName(staged, null) : ((await findCost(em, userId, id))?.name ?? null);
    };
    return {
      before: await nameOf((current ?? change.prior)?.costId),
      after: await nameOf(change.fields?.costId),
    };
  },

  project(change, current, context) {
    const named = (fields: typeof current, cost: JsonValue | undefined) =>
      fields && {
        ...fields,
        ...("costId" in fields && { cost: cost ?? null }),
        ...(typeof fields.paidByMemberId === "string" && { paidBy: "other_person" }),
      };
    const fields = named(change.fields ?? null, context?.after);
    return {
      title: changeName(change, current),
      fields: reviewFields(
        FIELD_FORMATS,
        { ...change, ...(fields && { fields }) },
        named(current ?? change.prior ?? null, context?.before),
      ),
    };
  },
};
