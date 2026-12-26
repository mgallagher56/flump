import type { McpBusiness } from "@flump/mcp";
import { MAX_BUSINESS_PAYMENT_ROWS } from "@flump/mcp";
import { And, LessThanOrEqual, MoreThanOrEqual } from "typeorm";
import type { EntityManager, FindOptionsSelect } from "typeorm";
import { BusinessCost } from "../../entities/business-cost.entity";
import { BusinessPayment } from "../../entities/business-payment.entity";
import { ownBusiness } from "../business/business-access";
import { originalOf } from "../business/business-changes";

const SHARED_COLUMNS = {
  id: true,
  name: true,
  paidTo: true,
  amount: true,
  originalAmount: true,
  originalCurrency: true,
  rate: true,
  sharePercent: true,
  updatedAt: true,
} as const;

const COST_COLUMNS = {
  ...SHARED_COLUMNS,
  frequency: true,
  status: true,
  dueDate: true,
} as const satisfies FindOptionsSelect<BusinessCost>;

const PAYMENT_COLUMNS = {
  ...SHARED_COLUMNS,
  costId: true,
  paidOn: true,
  paidBy: true,
  paidByMemberId: true,
  repaidOn: true,
  receiptFilename: true,
} as const satisfies FindOptionsSelect<BusinessPayment>;

const sharedOf = (row: BusinessCost | BusinessPayment) => ({
  id: row.id,
  name: row.name,
  paidTo: row.paidTo,
  original: originalOf(row),
  sharePercent: row.sharePercent,
  updatedAt: row.updatedAt.toISOString(),
});

export async function businessForAgent(
  em: EntityManager,
  userId: string,
  options: { fromDate?: string; toDate?: string; limit: number },
): Promise<McpBusiness | null> {
  const business = await ownBusiness(em, userId);
  if (!business) {
    return null;
  }
  const businessId = business.id;
  const costs = await em.getRepository(BusinessCost).find({
    where: { businessId },
    select: COST_COLUMNS,
    order: { createdAt: "ASC", id: "ASC" },
  });
  const days = [
    ...(options.fromDate ? [MoreThanOrEqual(options.fromDate)] : []),
    ...(options.toDate ? [LessThanOrEqual(options.toDate)] : []),
  ];
  const [payments, paymentTotal] = await em.getRepository(BusinessPayment).findAndCount({
    where: { businessId, ...(days.length > 0 && { paidOn: And(...days) }) },
    select: PAYMENT_COLUMNS,
    order: { paidOn: "DESC", createdAt: "DESC", id: "ASC" },
    take: Math.max(0, Math.min(options.limit, MAX_BUSINESS_PAYMENT_ROWS)),
  });
  return {
    name: business.name,
    costs: costs.map((row) => ({
      ...sharedOf(row),
      amount: row.amount,
      frequency: row.frequency,
      status: row.status,
      dueDate: row.dueDate,
    })),
    payments: payments.map((row) => ({
      ...sharedOf(row),
      costId: row.costId,
      amount: row.amount,
      paidOn: row.paidOn,
      paidBy: row.paidByMemberId === null ? row.paidBy : "other_person",
      repaidOn: row.repaidOn,
      hasReceipt: row.receiptFilename !== null,
    })),
    paymentTotal,
  };
}
