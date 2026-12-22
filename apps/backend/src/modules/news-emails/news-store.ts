import type { DataSource, EntityManager } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";
import type { NewsSubscriptionSource } from "../../entities/news-subscription.entity";
import { newsAddressCode } from "../../security/keyed-ref";
import { isErasedIn } from "../privacy/erased-in";
import { lockUserDataShared } from "../privacy/user-data-lock";

/** The part of a DataSource or EntityManager these statements use. */
export type NewsDb = Pick<EntityManager, "query">;

const IdRow = z.object({ id: z.string() });
const SiteRow = z.object({ contact_id: z.string().nullable(), subscribed: z.boolean() });
const TakenRow = z.object({ previous: z.string().nullable() });

/** Queues contacts for deletion at Resend (NewsEmailsSync deletes them). */
async function queueContactDeletion(db: NewsDb, contactId: string): Promise<void> {
  await db.query(
    `INSERT INTO "resend_contact_deletions" ("contact_id", "due_at") VALUES ($1, now())
     ON CONFLICT ("contact_id") DO NOTHING`,
    [contactId],
  );
}

/**
 * Records an account holder's agreement and marks it to be sent to Resend. Someone already on the
 * list keeps their first agreement's time and wording.
 */
export async function recordJoin(
  db: NewsDb,
  userId: string,
  consentVersion: string,
  source: NewsSubscriptionSource,
): Promise<void> {
  await db.query(
    `INSERT INTO "news_subscriptions" AS n
       ("user_id", "subscribed", "consented_at", "consent_version", "source", "sync_due_at")
     VALUES ($1, true, now(), $2, $3, now())
     ON CONFLICT ("user_id") DO UPDATE SET
       "subscribed" = true, "consented_at" = now(), "consent_version" = EXCLUDED."consent_version",
       "source" = EXCLUDED."source", "unsubscribed_at" = NULL, "unsubscribe_source" = NULL,
       "sync_due_at" = now(), "updated_at" = now()
     WHERE n."subscribed" = false`,
    [userId, consentVersion, source],
  );
}

/** Records that an account holder left in Settings. No row means they never joined. */
export async function recordLeave(db: NewsDb, userId: string): Promise<void> {
  await db.query(
    `UPDATE "news_subscriptions"
     SET "subscribed" = false, "unsubscribed_at" = now(), "unsubscribe_source" = 'settings',
         "sync_due_at" = now(), "updated_at" = now()
     WHERE "user_id" = $1 AND "subscribed" = true`,
    [userId],
  );
}

/**
 * Records an unsubscribe Resend holds. `asOf` is when Resend held it: a person who joined again
 * since then stays on the list, because their own new choice is the later one. Resend is told the
 * same again, in case Flump told it otherwise while this was on its way.
 */
export async function recordResendUnsubscribe(
  db: NewsDb,
  contactId: string,
  asOf: Date,
): Promise<void> {
  await db.query(
    `UPDATE "news_subscriptions"
     SET "subscribed" = false, "unsubscribed_at" = now(), "unsubscribe_source" = 'resend',
         "sync_due_at" = now(), "updated_at" = now()
     WHERE "contact_id" = $1 AND "subscribed" = true AND "consented_at" < $2`,
    [contactId, asOf],
  );
}

/** Records that Resend no longer has the contact: nobody is emailed, so a member has left. */
export async function recordContactGone(db: NewsDb, contactId: string, asOf: Date): Promise<void> {
  await recordResendUnsubscribe(db, contactId, asOf);
  await db.query(
    `UPDATE "news_subscriptions" SET "contact_id" = NULL, "updated_at" = now()
     WHERE "contact_id" = $1 AND "subscribed" = false`,
    [contactId],
  );
}

/**
 * Takes a contact from the account that holds it (all but `keeperId`): the address is no longer
 * theirs alone. Someone on the list is sent again, under the address they have now.
 */
async function releaseContact(db: NewsDb, contactId: string, keeperId?: string): Promise<void> {
  await db.query(
    `UPDATE "news_subscriptions"
     SET "contact_id" = NULL, "updated_at" = now(),
         "sync_due_at" = CASE WHEN "subscribed" THEN now() END
     WHERE "contact_id" = $1 AND "user_id" IS NOT NULL AND "id" IS DISTINCT FROM $2`,
    [contactId, keeperId ?? null],
  );
}

/**
 * Whether the row still says its person is on the list and Resend has yet to be told. Not marked any
 * more means that a website sign-up just joined to it brought a contact already on the list, which
 * the person may have stopped at Resend since: that one is left as it is.
 */
export async function isStillToJoin(db: NewsDb, rowId: string): Promise<boolean> {
  const rows = parseRows(
    "newsEmails.isStillToJoin",
    IdRow,
    await db.query(
      `SELECT "id" FROM "news_subscriptions"
       WHERE "id" = $1 AND "subscribed" = true AND "sync_due_at" IS NOT NULL`,
      [rowId],
    ),
  );
  return rows.length > 0;
}

/** Whether any row holds this contact. */
export async function isContactHeld(db: NewsDb, contactId: string): Promise<boolean> {
  const rows = parseRows(
    "newsEmails.isContactHeld",
    IdRow,
    await db.query(`SELECT "id" FROM "news_subscriptions" WHERE "contact_id" = $1`, [contactId]),
  );
  return rows.length > 0;
}

/**
 * Gives the contact Resend answered with to one row, in the caller's transaction. One address is
 * one contact, so:
 * - a website row that held it was the same person before they had an account: it goes, the
 *   account's own row now carries the record;
 * - another account's row that held it belongs to someone who has since changed address: it loses
 *   the contact and, if they are a member, is sent again under their new one;
 * - a different contact this row held before is an old address: it is queued for deletion.
 *
 * Whoever stopped emails to this address after this row's agreement is obeyed: the row leaves too.
 *
 * If the person left while Resend was being told they had joined, the row stays marked, so Resend is
 * told again. If the row itself has gone (the account was deleted meanwhile), so must the contact.
 */
export async function giveContact(db: NewsDb, rowId: string, contactId: string): Promise<void> {
  await db.query(
    `UPDATE "news_subscriptions" AS n
     SET "subscribed" = false, "unsubscribed_at" = h."unsubscribed_at",
         "unsubscribe_source" = h."unsubscribe_source"
     FROM "news_subscriptions" AS h
     WHERE n."id" = $1 AND n."subscribed" = true AND h."contact_id" = $2 AND h."id" <> n."id"
       AND h."unsubscribed_at" > n."consented_at"`,
    [rowId, contactId],
  );
  // The delete trigger queues the contact for deletion; it is taken off the queue again below.
  await db.query(
    `DELETE FROM "news_subscriptions" WHERE "contact_id" = $1 AND "user_id" IS NULL AND "id" <> $2`,
    [contactId, rowId],
  );
  await releaseContact(db, contactId, rowId);
  const taken = parseRows(
    "newsEmails.giveContact",
    TakenRow,
    await db.query(
      `UPDATE "news_subscriptions" AS n
       SET "contact_id" = $2, "updated_at" = now(),
           "sync_due_at" = CASE WHEN n."subscribed" THEN NULL ELSE now() END
       FROM (SELECT "id", "contact_id" FROM "news_subscriptions" WHERE "id" = $1 FOR UPDATE) AS old
       WHERE n."id" = old."id"
       RETURNING old."contact_id" AS "previous"`,
      [rowId, contactId],
    ),
  );
  const [row] = taken;
  if (!row) {
    await queueContactDeletion(db, contactId);
    return;
  }
  await db.query(`DELETE FROM "resend_contact_deletions" WHERE "contact_id" = $1`, [contactId]);
  if (row.previous !== null && row.previous !== contactId) {
    await queueContactDeletion(db, row.previous);
  }
}

/**
 * Records a confirmed website sign-up as a row of its own, with the code its account can find it by.
 * An account's row that holds this contact gives it up and keeps its own choice: that person may
 * have changed address since, so this may be someone else. If they are the same person, their next
 * visit to Settings joins the two (adoptSiteRow).
 */
export async function recordSiteJoin(
  db: NewsDb,
  contactId: string,
  addressCode: string,
  consentVersion: string,
): Promise<void> {
  await releaseContact(db, contactId);
  // The same address under an older contact, which Resend has since replaced.
  await db.query(
    `DELETE FROM "news_subscriptions"
     WHERE "address_code" = $1 AND "contact_id" IS DISTINCT FROM $2`,
    [addressCode, contactId],
  );
  await db.query(
    `INSERT INTO "news_subscriptions" AS n
       ("contact_id", "address_code", "subscribed", "consented_at", "consent_version", "source")
     VALUES ($1, $2, true, now(), $3, 'site')
     ON CONFLICT ("contact_id") DO UPDATE SET
       "subscribed" = true, "consented_at" = now(), "consent_version" = EXCLUDED."consent_version",
       "source" = 'site', "unsubscribed_at" = NULL, "unsubscribe_source" = NULL,
       "sync_due_at" = NULL, "updated_at" = now()
     WHERE n."subscribed" = false`,
    [contactId, addressCode, consentVersion],
  );
  // Also for someone already on the list, whose code may have been made with an earlier key.
  await db.query(`UPDATE "news_subscriptions" SET "address_code" = $2 WHERE "contact_id" = $1`, [
    contactId,
    addressCode,
  ]);
  await db.query(`DELETE FROM "resend_contact_deletions" WHERE "contact_id" = $1`, [contactId]);
}

/** Whether any website sign-up waits for its account, so that most reads need not ask WorkOS. */
export async function anySiteRows(db: NewsDb): Promise<boolean> {
  const rows = parseRows(
    "newsEmails.anySiteRows",
    IdRow,
    await db.query(
      `SELECT "id" FROM "news_subscriptions" WHERE "address_code" IS NOT NULL LIMIT 1`,
    ),
  );
  return rows.length > 0;
}

/**
 * Joins the website sign-up made with this verified address, if there is one, to its account. True
 * when it did.
 */
export async function claimSiteRow(
  dataSource: Pick<DataSource, "transaction" | "query">,
  userId: string,
  email: string,
): Promise<boolean> {
  const code = newsAddressCode(email);
  if ((await siteRowIdOf(dataSource, code)) === null) {
    return false;
  }
  return dataSource.transaction(async (em) => {
    // The same lock and check every write about a person takes, so a deleted account stays deleted.
    await lockUserDataShared(em, userId);
    const siteRowId = (await isErasedIn(em, userId)) ? null : await siteRowIdOf(em, code);
    if (siteRowId === null) {
      return false;
    }
    await adoptSiteRow(em, siteRowId, userId);
    return true;
  });
}

/** The website sign-up made with this address, or null. */
async function siteRowIdOf(db: NewsDb, addressCode: string): Promise<string | null> {
  const [row] = parseRows(
    "newsEmails.siteRowIdOf",
    IdRow,
    await db.query(`SELECT "id" FROM "news_subscriptions" WHERE "address_code" = $1`, [
      addressCode,
    ]),
  );
  return row?.id ?? null;
}

/** The row of an account holder, or null. */
async function rowIdOf(db: NewsDb, userId: string): Promise<string | null> {
  const [row] = parseRows(
    "newsEmails.rowIdOf",
    IdRow,
    await db.query(`SELECT "id" FROM "news_subscriptions" WHERE "user_id" = $1`, [userId]),
  );
  return row?.id ?? null;
}

/**
 * Moves a website row to the account with the same address. With no row of its own the account
 * takes this one; otherwise the later of the two choices stands and the account's row takes the
 * contact. Does nothing for a login with no Flump profile yet.
 */
async function adoptSiteRow(db: NewsDb, siteRowId: string, userId: string): Promise<void> {
  const own = await rowIdOf(db, userId);
  if (own === null) {
    await db.query(
      `UPDATE "news_subscriptions" SET "user_id" = $2, "address_code" = NULL, "updated_at" = now()
       WHERE "id" = $1 AND "user_id" IS NULL
         AND EXISTS (SELECT 1 FROM "user_profiles" WHERE "user_id" = $2)`,
      [siteRowId, userId],
    );
    return;
  }
  const [site] = parseRows(
    "newsEmails.siteRow",
    SiteRow,
    await db.query(
      `SELECT "contact_id", "subscribed" FROM "news_subscriptions"
       WHERE "id" = $1 AND "user_id" IS NULL FOR UPDATE`,
      [siteRowId],
    ),
  );
  if (!site) {
    return;
  }
  await db.query(
    `UPDATE "news_subscriptions" AS n
     SET "subscribed" = s."subscribed", "consented_at" = s."consented_at",
         "consent_version" = s."consent_version", "source" = s."source",
         "unsubscribed_at" = s."unsubscribed_at", "unsubscribe_source" = s."unsubscribe_source"
     FROM "news_subscriptions" AS s
     WHERE n."id" = $1 AND s."id" = $2
       AND GREATEST(s."consented_at", s."unsubscribed_at")
         > GREATEST(n."consented_at", n."unsubscribed_at")`,
    [own, siteRowId],
  );
  if (site.contact_id === null) {
    // They left, and Resend has forgotten them since.
    await db.query(`DELETE FROM "news_subscriptions" WHERE "id" = $1`, [siteRowId]);
  } else {
    await giveContact(db, own, site.contact_id);
  }
  if (!site.subscribed) {
    // The contact is stopped; if the account's later choice was to join, Resend is told so. A
    // contact that is on the list is left alone: the person may have stopped it at Resend since.
    await db.query(
      `UPDATE "news_subscriptions" SET "sync_due_at" = now() WHERE "id" = $1 AND "subscribed" = true`,
      [own],
    );
  }
}
