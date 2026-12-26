import { setTimeout as delay } from "node:timers/promises";
import { Logger } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { safeErrorSummary } from "../../common/log-safe";
import type { UserIdentityAdapter } from "../../identity/identity.adapter";

const logger = new Logger("AiAppSignInPeople");

const PEOPLE_PER_REQUEST = 10;
const REQUEST_WAITS_MS = 3000;
const PEOPLE_PER_DAILY_RUN = 1000;

const UNUSED = `
  SELECT p."id" FROM "mcp_sign_in_people" p
  WHERE NOT EXISTS (
      SELECT 1 FROM "mcp_sign_in_approvals" a
      WHERE a."id" = p."id" AND a."expires_at" > now() - interval '1 minute')
    AND NOT EXISTS (
      SELECT 1 FROM "mcp_oauth_connections" c
      WHERE c."sign_in_id" = p."id" AND c."revoked_at" IS NULL)
    AND (p."created_at" < now() - interval '1 minute' OR p."id" = ANY($2::uuid[]))
  ORDER BY p."id" = ANY($2::uuid[]) DESC, random() LIMIT $1`;

export interface SignInPeopleDeps {
  db: Pick<EntityManager, "query">;
  identity: Pick<UserIdentityAdapter, "finishesAiAppSignIns" | "deleteAiAppSignInPerson">;
}

interface Sweep {
  most: number;
  seenAtWorkOs?: ReadonlyArray<string>;
  stopped?: () => boolean;
}

export async function deleteUnusedSignInPeople(
  deps: SignInPeopleDeps,
  seenAtWorkOs: ReadonlyArray<string> = [],
): Promise<void> {
  await Promise.race([
    sweep(deps, { most: PEOPLE_PER_REQUEST, seenAtWorkOs }),
    delay(REQUEST_WAITS_MS, undefined, { ref: false }),
  ]);
}

export function deleteUnusedSignInPeopleDaily(
  deps: SignInPeopleDeps,
  stopped: () => boolean,
): Promise<void> {
  return sweep(deps, { most: PEOPLE_PER_DAILY_RUN, stopped });
}

async function sweep(
  { db, identity }: SignInPeopleDeps,
  { most, seenAtWorkOs = [], stopped = () => false }: Sweep,
): Promise<void> {
  try {
    if (!identity.finishesAiAppSignIns()) {
      return;
    }
    const people: Array<{ id: string }> = await db.query(UNUSED, [most, seenAtWorkOs]);
    for (const { id } of people) {
      if (stopped()) {
        return;
      }
      await identity.deleteAiAppSignInPerson(id);
      await db.query(`DELETE FROM "mcp_sign_in_people" WHERE "id" = $1`, [id]);
    }
  } catch (error: unknown) {
    logger.warn(`AI app sign-in people not all deleted: ${safeErrorSummary(error)}`);
  }
}
