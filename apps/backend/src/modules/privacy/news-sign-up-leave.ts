import type { DataSource } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";
import type { UserIdentityAdapter } from "../../identity/identity.adapter";
import { newsAddressCode } from "../../security/keyed-ref";

/**
 * Removes a sign-up to news emails that a person deleting their account made on the website, which
 * carries no user id: it is found by the one-way code of their own verified address. Deleting the
 * row queues Resend's contact for deletion (AddNewsEmails1798470000000). Run while the login still
 * exists, because the address is read from it. Safe to repeat. Throws when WorkOS cannot answer.
 */
export async function forgetNewsSignUp(
  db: Pick<DataSource, "query">,
  identity: Pick<UserIdentityAdapter, "getVerifiedEmail">,
  userId: string,
): Promise<void> {
  const waiting = parseRows(
    "newsEmails.forget",
    z.object({ id: z.string() }),
    await db.query(
      `SELECT "id" FROM "news_subscriptions" WHERE "address_code" IS NOT NULL LIMIT 1`,
    ),
  );
  if (waiting.length === 0) {
    return;
  }
  const email = await identity.getVerifiedEmail(userId);
  if (email !== null) {
    await db.query(`DELETE FROM "news_subscriptions" WHERE "address_code" = $1`, [
      newsAddressCode(email),
    ]);
  }
}
