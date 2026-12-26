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
import { BusinessPayment } from "../../entities/business-payment.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { conflict, lockBusiness, notFound } from "./business-access";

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
  userId: string,
  businessId: string,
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

async function lockBusinessId(em: EntityManager, userId: string, what: string): Promise<string> {
  const business = await lockBusiness(em, userId);
  if (!business) {
    throw notFound(what);
  }
  return business.id;
}

async function businessWithRoom(
  em: EntityManager,
  userId: string,
  entity: typeof BusinessCost | typeof BusinessPayment,
): Promise<string> {
  const businessId = await lockBusinessId(em, userId, "Business");
  const [max, what] =
    entity === BusinessCost ? [BUSINESS_COSTS_MAX, "costs"] : [BUSINESS_PAYMENTS_MAX, "payments"];
  if ((await em.getRepository(entity).count({ where: { businessId } })) >= max) {
    throw conflict(`You can have up to ${max} ${what}.`);
  }
  return businessId;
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
  userId: string,
  body: SaveBusinessCostRequest,
  kept: { id?: string; createdAt?: Date } = {},
): Promise<BusinessCost> {
  const businessId = await businessWithRoom(em, userId, BusinessCost);
  const repo = em.getRepository(BusinessCost);
  const fields = await storedFields(em, userId, body);
  const row = { id: randomUUID(), ...fields, ...kept, businessId };
  await repo.insert(row);
  return repo.findOneByOrFail({ id: row.id });
}

export async function updateCostIn(
  em: EntityManager,
  userId: string,
  id: string,
  body: SaveBusinessCostRequest,
  expected: Date | undefined,
): Promise<BusinessCost> {
  const row = await lockCost(em, await lockBusinessId(em, userId, "Cost"), id);
  assertVersion(row.updatedAt, expected);
  Object.assign(row, await storedFields(em, userId, body), {
    updatedAt: versionAfter(row.updatedAt),
  });
  return em.getRepository(BusinessCost).save(row);
}

export async function deleteCostIn(
  em: EntityManager,
  userId: string,
  id: string,
  expected?: Date,
): Promise<{ cost: BusinessCost; paymentIds: Array<string> }> {
  const businessId = await lockBusinessId(em, userId, "Cost");
  const cost = await lockCost(em, businessId, id);
  assertVersion(cost.updatedAt, expected);
  const payments = await em.getRepository(BusinessPayment).find({
    where: { costId: id },
    select: { id: true },
    order: { id: "ASC" },
    lock: { mode: "pessimistic_write" },
  });
  await em.getRepository(BusinessCost).delete({ id, businessId });
  return { cost, paymentIds: payments.map((payment) => payment.id) };
}

export async function restoreCostIn(
  em: EntityManager,
  userId: string,
  { paymentIds, ...kept }: { id: string; createdAt: Date; paymentIds: Array<string> },
  body: SaveBusinessCostRequest,
): Promise<void> {
  const { businessId } = await createCostIn(em, userId, body, kept);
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
  userId: string,
  body: SaveBusinessPaymentRequest,
  kept: { id?: string; createdAt?: Date } = {},
): Promise<BusinessPayment> {
  const businessId = await businessWithRoom(em, userId, BusinessPayment);
  const repo = em.getRepository(BusinessPayment);
  const fields = await paymentFields(em, userId, businessId, body);
  const row = { id: randomUUID(), ...fields, ...kept, businessId };
  await repo.insert(row);
  return repo.findOneByOrFail({ id: row.id });
}

export async function updatePaymentIn(
  em: EntityManager,
  userId: string,
  id: string,
  body: SaveBusinessPaymentRequest,
  expected: Date | undefined,
): Promise<BusinessPayment> {
  const businessId = await lockBusinessId(em, userId, "Payment");
  const fields = await paymentFields(em, userId, businessId, body);
  const row = await lockPayment(em, businessId, id);
  assertVersion(row.updatedAt, expected);
  Object.assign(row, fields, { updatedAt: versionAfter(row.updatedAt) });
  return em.getRepository(BusinessPayment).save(row);
}

export async function deletePaymentIn(
  em: EntityManager,
  userId: string,
  id: string,
  { expected, keepIfReceipt }: { expected?: Date; keepIfReceipt?: boolean } = {},
): Promise<BusinessPayment> {
  const businessId = await lockBusinessId(em, userId, "Payment");
  const row = await lockPayment(em, businessId, id);
  assertVersion(row.updatedAt, expected);
  if (keepIfReceipt && row.receiptFilename !== null) {
    throw conflict("This payment has a receipt attached and cannot be deleted here.");
  }
  await em.getRepository(BusinessPayment).delete({ id, businessId });
  return row;
}
