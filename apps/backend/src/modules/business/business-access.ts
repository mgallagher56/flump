import type { BusinessDto } from "@flump/api-contract";
import { ConflictException, NotFoundException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { Business } from "../../entities/business.entity";

export const notFound = (what: string) =>
  new NotFoundException({ code: "not_found", message: `${what} not found.` });
export const conflict = (message: string) => new ConflictException({ code: "conflict", message });

export const businessDto = (row: Business): BusinessDto => ({
  id: row.id,
  name: row.name,
  balance:
    row.balanceAmount !== null && row.balanceDate !== null
      ? { amount: row.balanceAmount, date: row.balanceDate }
      : null,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

/** The business a person may use. The one place that decides it: for now, the one they own. */
export const businessOf = (
  em: EntityManager,
  userId: string,
  lock?: { mode: "pessimistic_write" },
): Promise<Business | null> => em.getRepository(Business).findOne({ where: { userId }, lock });

/** Its id, else a 404 for the thing asked for, which cannot exist without a business. */
export async function businessIdOf(
  em: EntityManager,
  userId: string,
  what: string,
): Promise<string> {
  const business = await businessOf(em, userId);
  if (!business) {
    throw notFound(what);
  }
  return business.id;
}

/** The same business, locked for the transaction. */
export const lockBusiness = (em: EntityManager, userId: string): Promise<Business | null> =>
  businessOf(em, userId, { mode: "pessimistic_write" });
