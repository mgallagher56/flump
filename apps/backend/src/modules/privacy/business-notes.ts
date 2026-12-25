import { getUkCalendarDate } from "@flump/finance-engine";
import type { EntityManager } from "typeorm";
import { personCurrency } from "../../common/person-currency";
import { BusinessMember } from "../../entities/business-member.entity";
import { BusinessPayment } from "../../entities/business-payment.entity";
import { Business } from "../../entities/business.entity";
import { UserProfile } from "../../entities/user-profile.entity";

export async function businessNotes(
  manager: EntityManager,
  userId: string,
): Promise<Array<string>> {
  const members = manager.getRepository(BusinessMember);
  const businesses = manager.getRepository(Business);
  const own = await businesses.findOne({ where: { userId } });
  if (own) {
    const people = await members.find({
      where: { businessId: own.id },
      order: { createdAt: "ASC", id: "ASC" },
    });
    return people.map(
      (p) =>
        `Business, "${own.name}": "${p.name}" is a ${p.role}, ${p.joinedAt ? `and joined on ${getUkCalendarDate(p.joinedAt)}` : p.leftAt ? "but is no longer in it" : "and has no account in it"}. Payments they made have paidByMemberId ${p.id}.`,
    );
  }
  const me = await members.findOne({ where: { memberUserId: userId } });
  const business = me && (await businesses.findOne({ where: { id: me.businessId } }));
  if (!business) {
    return [];
  }
  const currency = await personCurrency(manager.getRepository(UserProfile), business.userId);
  const payments = await manager.getRepository(BusinessPayment).find({
    where: { businessId: business.id, paidByMemberId: me.id },
    order: { paidOn: "ASC", createdAt: "ASC", id: "ASC" },
  });
  return [
    `Business: you are "${me.name}", a ${me.role}, in the business "${business.name}", which you joined on ${getUkCalendarDate(me.joinedAt ?? me.createdAt)}. Its records belong to the business and are not in this file.`,
    ...payments.map(
      (p) =>
        `Business, "${business.name}", ${p.paidOn}: you paid ${p.amount.toFixed(2)} ${currency} for "${p.name}"${p.sharePercent === null ? "" : `, ${p.sharePercent}% of it for the business`}. ${p.repaidOn === null ? "You have not been paid back." : `You were paid back on ${p.repaidOn}.`}`,
    ),
  ];
}
