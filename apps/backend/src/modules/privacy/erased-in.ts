import type { EntityManager } from "typeorm";
import { AccountDeletionTombstone } from "../../entities/account-deletion-tombstone.entity";
import { resolveTombstoneKey, tombstoneSubjectHash } from "./tombstone-key";

/**
 * Whether the user's account was erased (a tombstone exists), read in the caller's transaction
 * with the key from the environment. For the stateless writes a form and a change set share
 * (`createPlanIn`), which have no AccountDeletionService: the same answer as its `isErased`,
 * without the in-process cache. False when no key is configured, as `isErased` answers.
 */
export async function isErasedIn(em: EntityManager, userId: string): Promise<boolean> {
  const { key } = resolveTombstoneKey(process.env);
  if (!key || !userId) {
    return false;
  }
  return em.getRepository(AccountDeletionTombstone).exists({
    where: { subjectHash: tombstoneSubjectHash(key, userId) },
  });
}
