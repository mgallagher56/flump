import {
  BUSINESS_COSTS_MAX,
  CreateBusinessCostChangeRequest,
  etagFor,
  IsoDateTime,
  SaveBusinessCostRequest,
  UpdateBusinessCostChangeRequest,
  Uuid,
} from "@flump/api-contract";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import type { ChangeHandler, ReviewField } from "../../changes/change-handler";
import { dryRunRefusal } from "../../changes/dry-run";
import { BusinessCost } from "../../entities/business-cost.entity";
import type { JsonObject } from "../../entities/import-batch.entity";
import { lockOwnBusiness, ownBusiness } from "./business-access";
import { capRefusal, changeName, editedBefore, originalOf, reviewFields } from "./business-changes";
import { createCostIn, deleteCostIn, restoreCostIn, updateCostIn } from "./business-writes";

const BusinessCostSnapshot = z.strictObject({
  id: Uuid,
  cost: SaveBusinessCostRequest,
  businessId: Uuid.optional(),
  paymentIds: z.array(Uuid),
  createdAt: IsoDateTime,
});
type BusinessCostSnapshot = z.infer<typeof BusinessCostSnapshot>;

const FIELD_FORMATS: ReadonlyArray<[string, ReviewField["format"]]> = [
  ["name", "text"],
  ["paidTo", "text"],
  ["amount", "money"],
  ["originalPrice", "text"],
  ["rate", "number"],
  ["frequency", "text"],
  ["status", "text"],
  ["dueDate", "date"],
  ["sharePercent", "number"],
  ["notes", "text"],
];

const formOf = (row: BusinessCost): SaveBusinessCostRequest => ({
  name: row.name,
  paidTo: row.paidTo,
  amount: row.amount,
  original: originalOf(row),
  frequency: row.frequency,
  status: row.status,
  dueDate: row.dueDate,
  sharePercent: row.sharePercent,
  notes: row.notes,
});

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
  fields: UpdateBusinessCostChangeRequest,
  expected: Date,
): Promise<{ updatedAt: Date }> {
  const row = await findCost(em, userId, id);
  const body = SaveBusinessCostRequest.parse({ ...(row && formOf(row)), ...fields });
  return updateCostIn(em, await lockOwnBusiness(em, userId, "Cost"), id, body, expected);
}

export const businessCostHandler: ChangeHandler<
  CreateBusinessCostChangeRequest,
  UpdateBusinessCostChangeRequest,
  BusinessCostSnapshot
> = {
  kind: "business_cost",
  shortIdKind: "bcost",
  savesAtNewId: true,
  actions: ["add", "edit", "delete"],
  addSchema: CreateBusinessCostChangeRequest,
  editSchema: UpdateBusinessCostChangeRequest,
  snapshotSchema: BusinessCostSnapshot,
  unreadFields: ["notes"],
  detailFields: ["name", "paidTo"],

  async listIds(em, userId) {
    const business = await ownBusiness(em, userId);
    return business
      ? em
          .getRepository(BusinessCost)
          .find({ where: { businessId: business.id }, select: { id: true } })
      : [];
  },

  async loadForStage(em, userId, targetId) {
    const row = await findCost(em, userId, targetId);
    return row && { etag: etagFor(row.updatedAt), prior: formOf(row) };
  },

  async checkFields(em, userId, change) {
    const sent = Object.keys(change.fields);
    if (change.action === "add") {
      if (!(await ownBusiness(em, userId))) {
        return { code: "kind_not_available" };
      }
      return dryRunRefusal(em, sent, async (sp) =>
        createCostIn(sp, await lockOwnBusiness(sp, userId, "Business"), change.fields),
      );
    }
    const merged = SaveBusinessCostRequest.safeParse({ ...change.prior, ...change.fields });
    if (!merged.success) {
      return { field: String(merged.error.issues[0]?.path[0]) };
    }
    return dryRunRefusal(em, sent, async (sp) =>
      updateCostIn(
        sp,
        await lockOwnBusiness(sp, userId, "Cost"),
        change.targetId,
        merged.data,
        change.expected,
      ),
    );
  },

  async checkSet(em, userId, change, scope) {
    return capRefusal(em, userId, change, scope, BusinessCost, BUSINESS_COSTS_MAX);
  },

  async findDuplicate(em, userId, fields) {
    const business = await ownBusiness(em, userId);
    return (
      business !== null &&
      em
        .getRepository(BusinessCost)
        .createQueryBuilder("c")
        .where('"c"."business_id" = :id', { id: business.id })
        .andWhere('lower(btrim("c"."name")) = lower(:name)', { name: fields.name })
        .getExists()
    );
  },

  async applyAdd(em, userId, fields, newId) {
    const { id, updatedAt } = await createCostIn(
      em,
      await lockOwnBusiness(em, userId, "Business"),
      fields,
      newId ? { id: newId } : {},
    );
    return { id, updatedAt };
  },

  async applyEdit(em, userId, id, fields, expected) {
    const { updatedAt } = await saveOver(em, userId, id, fields, expected);
    return { updatedAt };
  },

  editSnapshot: editedBefore,

  async undoEdit(em, userId, id, raw, expected) {
    const fields = UpdateBusinessCostChangeRequest.parse(raw);
    const { updatedAt } = await saveOver(em, userId, id, fields, expected);
    return { updatedAt };
  },

  async applyDelete(em, userId, id, expected) {
    const { cost, paymentIds } = await deleteCostIn(
      em,
      await lockOwnBusiness(em, userId, "Cost"),
      id,
      expected,
    );
    const createdAt = cost.createdAt.toISOString();
    return {
      snapshot: { id, businessId: cost.businessId, cost: formOf(cost), paymentIds, createdAt },
    };
  },

  async restore(em, userId, { id, businessId, cost, paymentIds, createdAt }) {
    const place = await lockOwnBusiness(em, userId, "Business", businessId);
    const kept = { id, paymentIds, createdAt: new Date(createdAt) };
    await restoreCostIn(em, place, kept, cost);
    return "restored";
  },

  project(change, current: JsonObject | null) {
    return {
      title: changeName(change, current),
      fields: reviewFields(FIELD_FORMATS, change, current),
    };
  },
};
