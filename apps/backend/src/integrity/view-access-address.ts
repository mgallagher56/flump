import { getUkCalendarDate } from "@flump/format";
import { In, IsNull, Not } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { sameAddress } from "../common/same-address";
import { ViewAccess } from "../entities/view-access.entity";
import { NameCipherError, nameCiphertextVersion } from "../security/name-cipher";

const CLEARED = z.object({ count: z.number() });

/**
 * Removes a viewer's address when they ask us to by email (privacy notice, "If someone gave you
 * view-only access"), which also ends the access. The person asking may have no account, and stored
 * addresses are encrypted, so every one is read and compared here. A link nobody opened is deleted;
 * opened access ends and stays as the giver's record. Safe to repeat. Says how many it found.
 */
export async function removeViewerAddress(
  manager: EntityManager,
  address: string,
  now: Date = new Date(),
): Promise<{ linksDeleted: number; accessCleared: number }> {
  const held = await manager.getRepository(ViewAccess).find({
    where: { email: Not(IsNull()) },
    select: { id: true, email: true },
  });
  // Without the encryption settings the addresses come back as they are stored. Nothing would match,
  // and "none found" would be told to somebody whose address is still here.
  if (held.some(({ email }) => email !== null && nameCiphertextVersion(email) !== null)) {
    throw new NameCipherError("unknown_key_version", "Stored addresses could not be read.");
  }
  const ids = held.flatMap(({ id, email }) => (sameAddress(email, address) ? [id] : []));
  if (ids.length === 0) {
    return { linksDeleted: 0, accessCleared: 0 };
  }
  // Held first: a link opened since it was read is then cleared as opened access.
  await manager.query(
    `SELECT "id" FROM "view_accesses" WHERE "id" = ANY($1::uuid[]) ORDER BY "id" FOR UPDATE`,
    [ids],
  );
  const links = await manager.getRepository(ViewAccess).delete({
    id: In(ids),
    linkExpiresAt: Not(IsNull()),
  });
  const cleared: unknown = await manager.query(
    `WITH "cleared" AS (
       UPDATE "view_accesses"
       SET "ended_on" = COALESCE("ended_on", LEAST("ends_on", $2::date)),
           "viewer_user_id" = NULL, "email" = NULL, "token_hash" = NULL
       WHERE "id" = ANY($1::uuid[])
       RETURNING 1)
     SELECT count(*)::int AS "count" FROM "cleared"`,
    [ids, getUkCalendarDate(now)],
  );
  return {
    linksDeleted: links.affected ?? 0,
    accessCleared: parseFirstRow("view-access.remove-address", CLEARED, cleared).count,
  };
}
