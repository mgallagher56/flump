import type { EntityManager } from "typeorm";
import { Account } from "../entities/account.entity";
import type { JsonValue } from "../entities/import-batch.entity";

export async function accountName(
  em: EntityManager,
  userId: string,
  id: JsonValue | undefined,
): Promise<string | null> {
  if (typeof id !== "string") {
    return null;
  }
  const account = await em
    .getRepository(Account)
    .findOne({ where: { id: id.toLowerCase(), userId }, select: { id: true, name: true } });
  return account?.name ?? null;
}
