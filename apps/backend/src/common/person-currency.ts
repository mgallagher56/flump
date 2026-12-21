import { DEFAULT_CURRENCY } from "@flump/format";
import type { EntityManager, Repository } from "typeorm";
import { UserProfile } from "../entities/user-profile.entity";

/**
 * The one currency every amount of a person is in (plan "Opening Flump beyond the UK", 21 Dec
 * 2026): their profile's, which follows from their country. Pounds before a profile exists, as
 * the profile itself starts.
 */
export async function personCurrency(
  profiles: Pick<Repository<UserProfile>, "findOne">,
  userId: string,
): Promise<string> {
  const row = await profiles.findOne({ where: { userId }, select: { id: true, currency: true } });
  return row?.currency || DEFAULT_CURRENCY;
}

/**
 * The same, for a write that stores it: the profile row is locked first, so a change of country
 * landing at the same moment waits, and then moves the row this write adds with the others.
 */
export async function lockPersonCurrency(em: EntityManager, userId: string): Promise<string> {
  const row = await em.getRepository(UserProfile).findOne({
    where: { userId },
    select: { id: true, currency: true },
    lock: { mode: "for_no_key_update" },
  });
  return row?.currency || DEFAULT_CURRENCY;
}
