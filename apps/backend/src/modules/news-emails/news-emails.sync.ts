import { randomInt } from "node:crypto";
import { PRODUCT } from "@flump/product";
import { Inject, Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import { DataSource } from "typeorm";
import { z } from "zod";
import { safeErrorSummary } from "../../common/log-safe";
import { parseRows } from "../../common/parse-rows";
import { USER_IDENTITY_ADAPTER } from "../../identity/identity.adapter";
import type { UserIdentityAdapter } from "../../identity/identity.adapter";
import { withoutWriteFence } from "../privacy/user-data-lock";
import {
  claimSiteRow,
  giveContact,
  isContactHeld,
  isStillToJoin,
  recordContactGone,
  recordResendUnsubscribe,
} from "./news-store";
import { RESEND_CONTACTS } from "./resend-contacts";
import type { ResendContacts } from "./resend-contacts";

const FIRST_RUN_DELAY_MS = 2 * 60 * 1000;
const FIRST_RUN_JITTER_MS = 60 * 1000;
const RUN_INTERVAL_MS = 5 * 60 * 1000;
/** How long a taken row is left alone; one that fails is tried again after it. */
const LEASE = "10 minutes";
const BATCH = 100;
/** The comparison with Resend's list. A day is the promise; this keeps it through a missed one. */
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
/** pg advisory lock key for that comparison ("NEWS" in ASCII), so instances never overlap. */
const CHECK_LOCK_KEY = 0x4e_45_57_53;
/** Resend's free plan holds 1,000 contacts. Past this the owner is told, to decide in good time. */
const CONTACT_WARNING = 800;

const DueRow = z.object({
  id: z.string(),
  user_id: z.string().nullable(),
  contact_id: z.string().nullable(),
  subscribed: z.boolean(),
});
type DueRow = z.infer<typeof DueRow>;
const ContactIdRow = z.object({ contact_id: z.string() });
const NowRow = z.object({ now: z.date() });
const LockRow = z.object({ locked: z.boolean() });
const MemberRow = z.object({
  id: z.string(),
  user_id: z.string().nullable(),
  contact_id: z.string(),
  subscribed: z.boolean(),
  sync_due: z.boolean(),
});
type MemberRow = z.infer<typeof MemberRow>;

/**
 * Keeps Resend's list and Flump's record the same. Every five minutes, and at once after a change,
 * it sends Resend what is marked in `sync_due_at` and deletes the contacts queued for deletion.
 * Every six hours it also compares the whole list, which catches a webhook that never arrived, and
 * forgets people who left more than 12 months ago. All of it is safe to repeat. Logs carry counts
 * and HTTP statuses only.
 */
@Injectable()
export class NewsEmailsSync implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger("NewsEmailsSync");
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | undefined;
  private again = false;
  private stopped = false;
  private lastCheck = 0;

  constructor(
    @Inject(DataSource)
    private readonly dataSource: Pick<DataSource, "transaction" | "query" | "createQueryRunner">,
    @Inject(RESEND_CONTACTS) private readonly contacts: ResendContacts | null,
    @Inject(USER_IDENTITY_ADAPTER)
    private readonly identity: Pick<UserIdentityAdapter, "getVerifiedEmail">,
  ) {}

  onApplicationBootstrap(): void {
    if (this.contacts) {
      this.schedule(FIRST_RUN_DELAY_MS + randomInt(FIRST_RUN_JITTER_MS));
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    if (this.timer) {
      clearTimeout(this.timer);
    }
    await this.running;
  }

  private schedule(delayMs: number): void {
    if (this.stopped) {
      return;
    }
    this.timer = setTimeout(() => {
      void this.run()
        .then(() => this.checkWhenDue())
        .finally(() => this.schedule(RUN_INTERVAL_MS));
    }, delayMs);
    this.timer.unref?.();
  }

  /** Tells Resend about a change just saved, without making the person wait for it. */
  kick(): void {
    // Outside the request's write fence: a run serves everyone's rows, and must still be able to
    // queue the contact of a person who deletes their account while Resend is being told of it.
    void withoutWriteFence(() => this.run());
  }

  /** One run. Never throws. A call during a run makes that run go round once more. */
  run(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = this.drain().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  private async drain(): Promise<void> {
    const contacts = this.contacts;
    if (!contacts) {
      return;
    }
    let failed = 0;
    try {
      do {
        this.again = false;
        let taken: number;
        do {
          const due = await this.leaseDue();
          for (const row of due) {
            failed += await this.attempt(() => this.send(contacts, row));
          }
          const deletions = await this.leaseDeletions();
          for (const contactId of deletions) {
            failed += await this.attempt(() => this.deleteContact(contacts, contactId));
          }
          taken = Math.max(due.length, deletions.length);
        } while (taken === BATCH && !this.stopped);
      } while (this.again && !this.stopped);
    } catch (error) {
      this.logger.warn(`news list run failed: ${safeErrorSummary(error)}`);
    }
    if (failed > 0) {
      this.logger.warn(`news list: ${failed} changes not yet at Resend, trying again`);
    }
  }

  /** 1 when it failed. A failed row keeps its lease and is tried again when that runs out. */
  private async attempt(work: () => Promise<void>): Promise<0 | 1> {
    if (this.stopped) {
      return 0;
    }
    try {
      await work();
      return 0;
    } catch (error) {
      this.logger.warn(`news list change failed: ${safeErrorSummary(error)}`);
      return 1;
    }
  }

  private async leaseDue(): Promise<Array<DueRow>> {
    return parseRows(
      "newsEmails.leaseDue",
      DueRow,
      await this.dataSource.query(
        `UPDATE "news_subscriptions" AS n SET "sync_due_at" = now() + interval '${LEASE}'
         FROM (SELECT "id" FROM "news_subscriptions" WHERE "sync_due_at" <= now()
               ORDER BY "sync_due_at" LIMIT ${BATCH} FOR UPDATE SKIP LOCKED) AS due
         WHERE n."id" = due."id"
         RETURNING n."id", n."user_id", n."contact_id", n."subscribed"`,
      ),
    );
  }

  private async leaseDeletions(): Promise<Array<string>> {
    const rows = parseRows(
      "newsEmails.leaseDeletions",
      ContactIdRow,
      await this.dataSource.query(
        `UPDATE "resend_contact_deletions" AS d SET "due_at" = now() + interval '${LEASE}'
         FROM (SELECT "contact_id" FROM "resend_contact_deletions" WHERE "due_at" <= now()
               ORDER BY "due_at" LIMIT ${BATCH} FOR UPDATE SKIP LOCKED) AS due
         WHERE d."contact_id" = due."contact_id"
         RETURNING d."contact_id"`,
      ),
    );
    return rows.map((row) => row.contact_id);
  }

  /** Makes Resend match one row, then settles the row against what it says by now. */
  private async send(contacts: ResendContacts, row: DueRow): Promise<void> {
    if (row.subscribed) {
      const email = await this.addressOf(row);
      if (email === null) {
        // No address to add: a login just deleted, or an address not verified, which may be someone
        // else's. Looked at again tomorrow.
        await this.dataSource.query(
          `UPDATE "news_subscriptions" SET "sync_due_at" = now() + interval '1 day'
           WHERE "id" = $1 AND "subscribed" = true`,
          [row.id],
        );
        return;
      }
      if (row.user_id !== null) {
        // The person may have stopped emails to this address through a website sign-up since.
        await claimSiteRow(this.dataSource, row.user_id, email);
      }
      // Read again: the batch may be old by now, and someone who has left must not be added back.
      if (!(await isStillToJoin(this.dataSource, row.id))) {
        return;
      }
      const contactId = await contacts.subscribe(email);
      await this.dataSource.transaction((em) => giveContact(em, row.id, contactId));
      return;
    }
    const contactId = row.contact_id ?? (await this.unrecordedContact(contacts, row));
    const known = contactId !== null && (await contacts.unsubscribe(contactId));
    // Someone who joined again while Resend was being told they had left is sent again.
    await this.dataSource.query(
      `UPDATE "news_subscriptions"
       SET "sync_due_at" = CASE WHEN "subscribed" THEN now() END,
           "contact_id" = $2
       WHERE "id" = $1 AND "contact_id" IS NOT DISTINCT FROM $3`,
      [row.id, known ? contactId : null, row.contact_id],
    );
  }

  private async addressOf(row: DueRow): Promise<string | null> {
    return row.user_id === null ? null : this.identity.getVerifiedEmail(row.user_id);
  }

  /**
   * The contact of someone who left before Resend's answer to their joining was saved (a lost
   * answer, a restart). A contact another row holds is that row's to speak for.
   */
  private async unrecordedContact(contacts: ResendContacts, row: DueRow): Promise<string | null> {
    const email = await this.addressOf(row);
    const contact = email === null ? null : await contacts.find(email);
    return contact && !(await isContactHeld(this.dataSource, contact.id)) ? contact.id : null;
  }

  private async deleteContact(contacts: ResendContacts, contactId: string): Promise<void> {
    await contacts.remove(contactId);
    await this.dataSource.query(`DELETE FROM "resend_contact_deletions" WHERE "contact_id" = $1`, [
      contactId,
    ]);
  }

  private async checkWhenDue(): Promise<void> {
    if (this.stopped || Date.now() - this.lastCheck < CHECK_EVERY_MS) {
      return;
    }
    const runner = this.dataSource.createQueryRunner();
    let locked = false;
    try {
      await runner.connect();
      const [row] = parseRows(
        "newsEmails.checkLock",
        LockRow,
        await runner.query("SELECT pg_try_advisory_lock($1) AS locked", [CHECK_LOCK_KEY]),
      );
      locked = row?.locked === true;
      if (locked) {
        await this.check();
      }
      this.lastCheck = Date.now();
    } catch (error) {
      this.logger.error(`news list check failed, trying again: ${safeErrorSummary(error)}`);
    } finally {
      if (locked) {
        await runner
          .query("SELECT pg_advisory_unlock($1)", [CHECK_LOCK_KEY])
          .catch(() => undefined);
      }
      await runner.release().catch(() => undefined);
    }
  }

  /** Compares every member with Resend's list and purges old leavers. Public for tests. */
  async check(): Promise<void> {
    const contacts = this.contacts;
    if (!contacts) {
      return;
    }
    await this.purgeLeavers();
    const [clock] = parseRows(
      "newsEmails.clock",
      NowRow,
      await this.dataSource.query(`SELECT now() AS "now"`),
    );
    const asOf = clock?.now ?? new Date();
    const held = new Map((await contacts.list()).map((contact) => [contact.id, contact]));
    const members = parseRows(
      "newsEmails.members",
      MemberRow,
      await this.dataSource.query(
        `SELECT "id", "user_id", "contact_id", "subscribed", "sync_due_at" IS NOT NULL AS "sync_due"
         FROM "news_subscriptions" WHERE "contact_id" IS NOT NULL`,
      ),
    );
    for (const member of members) {
      const contact =
        held.get(member.contact_id) ?? (await contacts.find(member.contact_id)) ?? null;
      held.delete(member.contact_id);
      if (contact === null) {
        await recordContactGone(this.dataSource, member.contact_id, asOf);
        continue;
      }
      if (member.sync_due) {
        // A choice Resend has not been told of yet is newer than what it holds.
        continue;
      }
      if (contact.unsubscribed && member.subscribed) {
        await recordResendUnsubscribe(this.dataSource, member.contact_id, asOf);
      } else if (!contact.unsubscribed && !member.subscribed) {
        await this.dataSource.query(
          `UPDATE "news_subscriptions" SET "sync_due_at" = now()
           WHERE "id" = $1 AND "subscribed" = false`,
          [member.id],
        );
      }
      await this.attempt(() => this.followAddress(member, contact.email));
    }
    if (held.size > 0) {
      // Flump has no record that these people agreed. Not deleted here: the owner looks first.
      this.logger.error(
        `news list: ${held.size} contacts at Resend have no record in ${PRODUCT.name}`,
      );
    }
    if (members.length + held.size >= CONTACT_WARNING) {
      this.logger.error(
        `news list: ${members.length + held.size} contacts, near the 1,000 of Resend's free plan`,
      );
    }
    await this.run();
  }

  /**
   * A member who now signs in with another address is sent again under it, which also queues the old
   * contact for deletion (giveContact).
   */
  private async followAddress(member: MemberRow, heldEmail: string): Promise<void> {
    if (member.user_id === null || !member.subscribed) {
      return;
    }
    const email = await this.identity.getVerifiedEmail(member.user_id);
    if (email !== null && email.toLowerCase() !== heldEmail.toLowerCase()) {
      await this.dataSource.query(
        `UPDATE "news_subscriptions" SET "sync_due_at" = now()
         WHERE "id" = $1 AND "subscribed" = true`,
        [member.id],
      );
    }
  }

  /**
   * Twelve months after someone left, Resend forgets the address. A website row goes with it (the
   * delete trigger queues the contact); an account holder's record stays until the account goes.
   */
  private async purgeLeavers(): Promise<void> {
    const left = `"subscribed" = false AND "unsubscribed_at" < now() - interval '12 months'`;
    await this.dataSource.query(
      `DELETE FROM "news_subscriptions" WHERE "user_id" IS NULL AND ${left}`,
    );
    await this.dataSource.query(
      `WITH "old" AS (
         SELECT "id", "contact_id" FROM "news_subscriptions"
         WHERE "contact_id" IS NOT NULL AND ${left} FOR UPDATE
       ), "queued" AS (
         INSERT INTO "resend_contact_deletions" ("contact_id", "due_at")
         SELECT "contact_id", now() FROM "old" ON CONFLICT ("contact_id") DO NOTHING
       )
       UPDATE "news_subscriptions" AS n
       SET "contact_id" = NULL, "sync_due_at" = NULL, "updated_at" = now()
       FROM "old" WHERE n."id" = "old"."id"`,
    );
  }
}
