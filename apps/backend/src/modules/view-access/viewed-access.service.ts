import type {
  OpenViewAccessResponse,
  ViewAccessDoneResponse,
  ViewedAccessListResponse,
  ViewedAccessResponse,
} from "@flump/api-contract";
import { Currency } from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/format";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { DataSource, In, IsNull, MoreThanOrEqual } from "typeorm";
import type { EntityManager } from "typeorm";
import { recordAuditEvent } from "../../audit/audit-events";
import { hashInviteToken } from "../../common/invite-token";
import { safeErrorSummary } from "../../common/log-safe";
import { UserProfile } from "../../entities/user-profile.entity";
import { ViewAccess } from "../../entities/view-access.entity";
import { USER_IDENTITY_ADAPTER } from "../../identity/identity.adapter";
import type { UserIdentityAdapter } from "../../identity/identity.adapter";
import { AccountDeletionService } from "../privacy/account-deletion.service";
import { lockUserDataShared } from "../privacy/user-data-lock";
import { ViewAccessFigures } from "./view-access-figures";
import {
  emailCheckUnavailable,
  isOpen,
  isWaiting,
  linkUnusable,
  sameValues,
  viewAccessNotFound,
  wrongEmail,
} from "./view-access-rules";

/**
 * A to Z only. Lower-casing everything would turn some other letters into plain ones (the Kelvin sign
 * into "k"), and so one address into somebody else's.
 */
const plainLowerCase = (address: string): string =>
  address.trim().replaceAll(/[A-Z]/g, (letter) => letter.toLowerCase());

const sameAddress = (a: string | null, b: string | null): boolean =>
  a !== null && b !== null && plainLowerCase(a) === plainLowerCase(b);

/**
 * View-only access, the viewer's side. Everything starts from the access row whose viewer is the
 * caller: without one that works today there is no way to name another person, let alone read
 * anything of theirs. No answer holds the giver's id or address.
 *
 * Logs carry event names only: never an address, a token, its hash or a user id.
 */
@Injectable()
export class ViewedAccessService {
  private readonly logger = new Logger(ViewedAccessService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly figures: ViewAccessFigures,
    private readonly deletion: AccountDeletionService,
    @Inject(USER_IDENTITY_ADAPTER) private readonly identity: UserIdentityAdapter,
  ) {}

  /** The people whose finances the caller can look at today: first name and last day only. */
  async list(userId: string, now: Date = new Date()): Promise<ViewedAccessListResponse> {
    const rows = await this.dataSource.getRepository(ViewAccess).find({
      where: {
        viewerUserId: userId,
        endedOn: IsNull(),
        endsOn: MoreThanOrEqual(getUkCalendarDate(now)),
      },
      order: { createdAt: "DESC", id: "DESC" },
    });
    if (rows.length === 0) {
      return { items: [] };
    }
    const profiles = await this.dataSource.getRepository(UserProfile).find({
      where: { userId: In(rows.map((row) => row.giverUserId)) },
      select: { id: true, userId: true, firstName: true },
    });
    const names = new Map(profiles.map((p) => [p.userId, p.firstName?.trim() || null]));
    return {
      items: rows.map((row) => ({
        id: row.id,
        name: names.get(row.giverUserId) ?? null,
        endsOn: row.endsOn,
      })),
    };
  }

  /**
   * Opens a link. It works once, for the address the giver typed, compared with the one the caller
   * has confirmed at WorkOS: a claim in the caller's token would be enough to pass for somebody
   * else, so it is never read here.
   *
   * WorkOS is asked before any lock is taken, so a slow answer holds nothing up. Everything read
   * before then is read again under the locks.
   */
  async open(
    userId: string,
    token: string,
    now: Date = new Date(),
  ): Promise<OpenViewAccessResponse> {
    const tokenHash = hashInviteToken(token);
    const found = await this.dataSource.getRepository(ViewAccess).findOneBy({ tokenHash });
    if (!found) {
      throw linkUnusable();
    }
    if (found.viewerUserId === userId && isOpen(found, now)) {
      return { id: found.id };
    }
    if (!isWaiting(found, now) || found.giverUserId === userId) {
      throw linkUnusable();
    }
    const confirmed = await this.confirmedEmail(userId);
    if (!sameAddress(confirmed, found.email)) {
      this.logger.warn("view_access_open_refused reason=wrong_email");
      throw wrongEmail();
    }
    const id = await this.dataSource.transaction(async (m) => {
      // Both people, in one order everywhere: an erasure or reset of either waits for this to
      // commit and then ends it, or has committed and is seen below.
      for (const person of [found.giverUserId, userId].sort()) {
        await lockUserDataShared(m, person);
      }
      const row = await m
        .getRepository(ViewAccess)
        .findOne({ where: { tokenHash }, lock: { mode: "pessimistic_write" } });
      if (row?.viewerUserId === userId && isOpen(row, now)) {
        return row.id;
      }
      if (
        !row ||
        !isWaiting(row, now) ||
        (await this.deletion.isErasedForWrite(row.giverUserId, m)) ||
        (await this.deletion.isErasedForWrite(userId, m))
      ) {
        throw linkUnusable();
      }
      // `updated_at` stays: it would keep the moment the link was opened.
      await m
        .getRepository(ViewAccess)
        .update({ id: row.id }, { viewerUserId: userId, linkExpiresAt: null });
      // The viewer's own trail, with no target: an id shared with the giver's would tie the two.
      await recordAuditEvent(m, { userId, action: "view_access.opened" });
      return row.id;
    });
    this.logger.log("view_access_opened");
    return { id };
  }

  /**
   * One look. The access and the giver's rows are read in one view of the database, and the day is
   * recorded before anything is sent: the giver is promised they can see when somebody looked, so a
   * look that cannot be recorded is not given.
   */
  async look(userId: string, id: string, now: Date = new Date()): Promise<ViewedAccessResponse> {
    const { row, person } = await this.figures.inOneView(async (m) => {
      const row = await m.getRepository(ViewAccess).findOneBy({ id, viewerUserId: userId });
      if (!row || !isOpen(row, now)) {
        throw viewAccessNotFound();
      }
      const choice = { parts: row.parts, taxYears: row.taxYears };
      return { row, person: await this.figures.read(m, row.giverUserId, choice, now) };
    });
    if (!(await this.dataSource.transaction((m) => this.recordLook(m, row, now)))) {
      // The giver changed what can be seen while the figures were read, so they are read again.
      return this.look(userId, id, now);
    }
    return {
      access: { id: row.id, name: person.firstName, endsOn: row.endsOn },
      currency: Currency.parse(person.currency),
      figures: person.figures,
    };
  }

  /**
   * The day, written only when it is a new one. Ended while the figures were read: nothing sent.
   * False when the giver has since changed what `read` allowed.
   */
  private async recordLook(m: EntityManager, read: ViewAccess, now: Date): Promise<boolean> {
    const { id, viewerUserId } = read;
    const repo = m.getRepository(ViewAccess);
    const row = await repo.findOne({
      where: { id, viewerUserId: viewerUserId ?? undefined },
      lock: { mode: "pessimistic_write" },
    });
    if (!row || !isOpen(row, now)) {
      throw viewAccessNotFound();
    }
    if (!sameValues(row.parts, read.parts) || !sameValues(row.taxYears, read.taxYears)) {
      return false;
    }
    const today = getUkCalendarDate(now);
    if (row.lastLookedOn === null || row.lastLookedOn < today) {
      await repo.update({ id }, { firstLookedOn: row.firstLookedOn ?? today, lastLookedOn: today });
    }
    return true;
  }

  /** The viewer ends it. The same answer when there was nothing left to end. */
  async leave(userId: string, id: string, now: Date = new Date()): Promise<ViewAccessDoneResponse> {
    await this.dataSource.transaction(async (m) => {
      const repo = m.getRepository(ViewAccess);
      const row = await repo.findOne({
        where: { id, viewerUserId: userId },
        lock: { mode: "pessimistic_write" },
      });
      if (!row || !isOpen(row, now)) {
        return;
      }
      await repo.update({ id }, { endedOn: getUkCalendarDate(now), tokenHash: null });
      await recordAuditEvent(m, { userId, action: "view_access.left" });
    });
    return { success: true };
  }

  private async confirmedEmail(userId: string): Promise<string | null> {
    try {
      return await this.identity.getVerifiedEmail(userId);
    } catch (error) {
      this.logger.error(`view_access_email_check_failed ${safeErrorSummary(error)}`);
      throw emailCheckUnavailable();
    }
  }
}
