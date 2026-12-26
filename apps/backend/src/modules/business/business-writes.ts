import { randomUUID } from "node:crypto";
import { BUSINESS_COSTS_MAX, BUSINESS_PAYMENTS_MAX } from "@flump/api-contract";
import type { SaveBusinessCostRequest, SaveBusinessPaymentRequest } from "@flump/api-contract";
import { convertCost } from "@flump/finance-engine/split-costs";
import { BadRequestException } from "@nestjs/common";
import { In, IsNull } from "typeorm";
import type { EntityManager } from "typeorm";
import { personCurrency } from "../../common/person-currency";
import { assertVersion, versionAfter } from "../../contract/etag";
import { BusinessCost } from "../../entities/business-cost.entity";
import { BusinessMember } from "../../entities/business-member.entity";
import { BusinessPayment } from "../../entities/business-payment.entity";
import type { Business } from "../../entities/business.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { forgetLeavers } from "../privacy/business-leave";
import { conflict, notFound } from "./business-access";
import type { BusinessPlace } from "./business-access";

const badRequest = (message: string) => new BadRequestException({ code: "bad_request", message });

async function storedFields<Body extends SaveBusinessCostRequest | SaveBusinessPaymentRequest>(
  em: EntityManager,
  userId: string,
  body: Body,
) {
  const { original, ...typed } = body;
  if (original) {
    if (original.currency === (await personCurrency(em.getRepository(UserProfile), userId))) {
      throw badRequest("The other currency is the same as yours.");
    }
    if (original.rate !== null && convertCost(original.amount, original.rate) !== body.amount) {
      throw badRequest("The amount does not match the exchange rate.");
    }
  }
  return {
    ...typed,
    originalAmount: original?.amount ?? null,
    originalCurrency: original?.currency ?? null,
    rate: original?.rate ?? null,
  };
}

async function paymentFields(
  em: EntityManager,
  { id: businessId, userId }: Business,
  body: SaveBusinessPaymentRequest,
) {
  const { costId } = body;
  if (
    costId !== null &&
    !(await em.getRepository(BusinessCost).findOne({
      where: { id: costId, businessId },
      lock: { mode: "pessimistic_read" },
    }))
  ) {
    throw notFound("Cost");
  }
  return storedFields(em, userId, body);
}

async function payerOf(
  em: EntityManager,
  businessId: string,
  { paidBy, paidByMemberId }: SaveBusinessPaymentRequest,
  otherwise: string | null,
): Promise<string | null> {
  if (paidBy !== "owner") {
    return null;
  }
  if (paidByMemberId === undefined || paidByMemberId === null) {
    return paidByMemberId === null ? null : otherwise;
  }
  const where = { id: paidByMemberId, businessId };
  if (!(await em.getRepository(BusinessMember).exists({ where }))) {
    throw notFound("Person");
  }
  return paidByMemberId;
}

async function assertRoom(
  em: EntityManager,
  businessId: string,
  entity: typeof BusinessCost | typeof BusinessPayment,
): Promise<void> {
  const [max, what] =
    entity === BusinessCost ? [BUSINESS_COSTS_MAX, "costs"] : [BUSINESS_PAYMENTS_MAX, "payments"];
  if ((await em.getRepository(entity).count({ where: { businessId } })) >= max) {
    throw conflict(`You can have up to ${max} ${what}.`);
  }
}

async function lockCost(em: EntityManager, businessId: string, id: string): Promise<BusinessCost> {
  const row = await em
    .getRepository(BusinessCost)
    .findOne({ where: { id, businessId }, lock: { mode: "pessimistic_write" } });
  if (!row) {
    throw notFound("Cost");
  }
  return row;
}

export async function lockPayment(
  em: EntityManager,
  businessId: string,
  id: string,
): Promise<BusinessPayment> {
  const row = await em
    .getRepository(BusinessPayment)
    .findOne({ where: { id, businessId }, lock: { mode: "pessimistic_write" } });
  if (!row) {
    throw notFound("Payment");
  }
  return row;
}

export async function createCostIn(
  em: EntityManager,
  { business }: BusinessPlace,
  body: SaveBusinessCostRequest,
  kept: { id?: string; createdAt?: Date } = {},
): Promise<BusinessCost> {
  await assertRoom(em, business.id, BusinessCost);
  const repo = em.getRepository(BusinessCost);
  const fields = await storedFields(em, business.userId, body);
  const row = { id: randomUUID(), ...fields, ...kept, businessId: business.id };
  await repo.insert(row);
  return repo.findOneByOrFail({ id: row.id });
}

export async function updateCostIn(
  em: EntityManager,
  { business }: BusinessPlace,
  id: string,
  body: SaveBusinessCostRequest,
  expected: Date | undefined,
): Promise<BusinessCost> {
  const row = await lockCost(em, business.id, id);
  assertVersion(row.updatedAt, expected);
  Object.assign(row, await storedFields(em, business.userId, body), {
    updatedAt: versionAfter(row.updatedAt),
  });
  return em.getRepository(BusinessCost).save(row);
}

export async function deleteCostIn(
  em: EntityManager,
  { business }: BusinessPlace,
  id: string,
  expected?: Date,
): Promise<{ cost: BusinessCost; paymentIds: Array<string> }> {
  const cost = await lockCost(em, business.id, id);
  assertVersion(cost.updatedAt, expected);
  const payments = await em.getRepository(BusinessPayment).find({
    where: { costId: id },
    select: { id: true },
    order: { id: "ASC" },
    lock: { mode: "pessimistic_write" },
  });
  await em.getRepository(BusinessCost).delete({ id, businessId: business.id });
  return { cost, paymentIds: payments.map((payment) => payment.id) };
}

export async function restoreCostIn(
  em: EntityManager,
  place: BusinessPlace,
  { paymentIds, ...kept }: { id: string; createdAt: Date; paymentIds: Array<string> },
  body: SaveBusinessCostRequest,
): Promise<void> {
  const { businessId } = await createCostIn(em, place, body, kept);
  const payments = em.getRepository(BusinessPayment);
  const unlinked = await payments.find({
    where: { id: In(paymentIds), businessId, costId: IsNull() },
    select: { id: true },
    order: { id: "ASC" },
    lock: { mode: "pessimistic_write" },
  });
  await payments.update({ id: In(unlinked.map(({ id }) => id)) }, { costId: kept.id });
}

export async function createPaymentIn(
  em: EntityManager,
  { business, memberId }: BusinessPlace,
  body: SaveBusinessPaymentRequest,
  kept: { id?: string; createdAt?: Date } = {},
): Promise<BusinessPayment> {
  await assertRoom(em, business.id, BusinessPayment);
  const repo = em.getRepository(BusinessPayment);
  const fields = await paymentFields(em, business, body);
  const paidByMemberId = await payerOf(em, business.id, body, memberId);
  const row = {
    id: randomUUID(),
    ...fields,
    ...kept,
    paidByMemberId,
    businessId: business.id,
  };
  await repo.insert(row);
  return repo.findOneByOrFail({ id: row.id });
}

export async function updatePaymentIn(
  em: EntityManager,
  { business, memberId }: BusinessPlace,
  id: string,
  body: SaveBusinessPaymentRequest,
  expected: Date | undefined,
): Promise<BusinessPayment> {
  const fields = await paymentFields(em, business, body);
  const row = await lockPayment(em, business.id, id);
  assertVersion(row.updatedAt, expected);
  const before = row.paidBy === "owner" ? row.paidByMemberId : memberId;
  Object.assign(row, fields, {
    paidByMemberId: await payerOf(em, business.id, body, before),
    updatedAt: versionAfter(row.updatedAt),
  });
  await em.getRepository(BusinessPayment).save(row);
  await forgetLeavers(em, business.id);
  return row;
}

export async function deletePaymentIn(
  em: EntityManager,
  { business }: BusinessPlace,
  id: string,
  { expected, keepIfReceipt }: { expected?: Date; keepIfReceipt?: boolean } = {},
): Promise<BusinessPayment> {
  const row = await lockPayment(em, business.id, id);
  assertVersion(row.updatedAt, expected);
  if (keepIfReceipt && row.receiptFilename !== null) {
    throw conflict("This payment has a receipt attached and cannot be deleted here.");
  }
  await em.getRepository(BusinessPayment).delete({ id, businessId: business.id });
  await forgetLeavers(em, business.id);
  return row;
}
