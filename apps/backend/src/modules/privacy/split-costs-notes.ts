import { getUkCalendarDate } from "@flump/finance-engine";
import { In } from "typeorm";
import type { EntityManager } from "typeorm";
import { SplitCostPart } from "../../entities/split-cost-part.entity";
import { SplitCost } from "../../entities/split-cost.entity";
import { SplitGroup } from "../../entities/split-group.entity";
import { SplitPayment } from "../../entities/split-payment.entity";
import { SplitPerson } from "../../entities/split-person.entity";

/**
 * The person's expense groups as export notes: each group they are in and their own name there,
 * then every cost they paid or have a part in, and every payment they made or got. The amounts are
 * in the group's currency. Other people's names are never written: a payment is "to" or "from"
 * someone else in the group. Costs that were deleted are marked, because the group can put them
 * back.
 */
export async function splitCostsNotes(
  manager: EntityManager,
  userId: string,
): Promise<Array<string>> {
  const places = await manager
    .getRepository(SplitPerson)
    .find({ where: { memberUserId: userId }, order: { createdAt: "ASC", id: "ASC" } });
  const notes: Array<string> = [];
  for (const me of places) {
    const group = await manager.getRepository(SplitGroup).findOneByOrFail({ id: me.groupId });
    const money = (amount: number) => `${amount.toFixed(2)} ${group.currency}`;
    const costs = await manager.getRepository(SplitCost).find({
      where: { groupId: group.id },
      order: { spentOn: "ASC", createdAt: "ASC", id: "ASC" },
    });
    const parts = await manager
      .getRepository(SplitCostPart)
      .find({ where: { personId: me.id, costId: In(costs.map((c) => c.id)) } });
    const partOf = new Map(parts.map((p) => [p.costId, p.amount]));
    const payments = await manager.getRepository(SplitPayment).find({
      where: [{ fromId: me.id }, { toId: me.id }],
      order: { paidOn: "ASC", createdAt: "ASC", id: "ASC" },
    });
    notes.push(
      `Group expenses: you are "${me.name ?? ""}" in the group "${group.name}", which you have been in since ${getUkCalendarDate(me.joinedAt ?? me.createdAt)}.`,
      ...costs.flatMap((cost) => {
        const part = partOf.get(cost.id);
        if (cost.paidById !== me.id && part === undefined) {
          return [];
        }
        const original =
          cost.originalAmount === null
            ? ""
            : ` (${cost.originalAmount.toFixed(2)} ${cost.originalCurrency})`;
        return `Group expenses, "${group.name}", ${cost.spentOn}: "${cost.what}", ${money(cost.amount)}${original}, paid by ${cost.paidById === me.id ? "you" : "someone else"}. Your part was ${money(part ?? 0)}.${cost.deletedAt === null ? "" : " This cost was deleted."}`;
      }),
      ...payments.map((p) =>
        p.fromId === me.id
          ? `Group expenses, "${group.name}", ${p.paidOn}: you paid ${money(p.amount)} to someone else in the group.`
          : `Group expenses, "${group.name}", ${p.paidOn}: someone else in the group paid you ${money(p.amount)}.`,
      ),
    );
  }
  return notes;
}
