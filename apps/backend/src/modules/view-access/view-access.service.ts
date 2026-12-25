import { VIEW_ACCESS_LINK_TTL_DAYS, VIEW_ACCESS_MAX_OPEN } from "@flump/api-contract";
import type {
  GiveViewAccessRequest,
  GiveViewAccessResponse,
  PreviewViewAccessRequest,
  UpdateViewAccessRequest,
  ViewAccessDoneResponse,
  ViewAccessDto,
  ViewAccessFiguresDto,
  ViewAccessListResponse,
} from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/format";
import { BadRequestException, ConflictException, Injectable, Logger } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { EntityManager } from "typeorm";
import { recordAuditEvent } from "../../audit/audit-events";
import { assertRecentLogin } from "../../auth/recent-login";
import type { AuthenticatedUser } from "../../auth/token-verifier";
import { hashInviteToken, newInviteToken } from "../../common/invite-token";
import { ViewAccess } from "../../entities/view-access.entity";
import { taxYearsWithRecords, ViewAccessFigures } from "./view-access-figures";
import {
  added,
  isInForce,
  isWaiting,
  sameValues,
  viewAccessDto,
  viewAccessEnd,
  viewAccessNotFound,
} from "./view-access-rules";

/**
 * First key of the two-key advisory lock on what one person gives ("VIEW" in ASCII): two requests
 * at once must not both take the last place.
 */
const VIEW_ACCESS_LOCK_NAMESPACE = 0x56_49_45_57;
const DAY_MS = 24 * 60 * 60 * 1000;

const tooManyOpen = () =>
  new ConflictException({
    statusCode: 409,
    error: "too_many_open",
    message: "You have shared with as many people as you can. Stop one to share with another.",
  });

const nothingLeft = () =>
  new ConflictException({
    statusCode: 409,
    error: "nothing_left",
    message: "That would leave nothing to see. Stop the access instead.",
  });

const taxYearWithoutRecords = () =>
  new BadRequestException({
    statusCode: 400,
    error: "tax_year_without_records",
    message: "You have no records in a tax year you chose.",
  });

/**
 * View-only access, the giver's side: every method reads and changes the caller's own access only,
 * and another person's id is the same 404 as one that never existed.
 *
 * Logs carry event names only: never an address, a token, its hash or a user id.
 */
@Injectable()
export class ViewAccessService {
  private readonly logger = new Logger(ViewAccessService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly figures: ViewAccessFigures,
  ) {}

  /** Everything the caller has given, newest first, without the links nobody opened in time. */
  async list(userId: string, now: Date = new Date()): Promise<ViewAccessListResponse> {
    return this.figures.inOneView(async (m) => {
      const rows = await m.getRepository(ViewAccess).find({
        where: { giverUserId: userId },
        order: { createdAt: "DESC", id: "DESC" },
      });
      return {
        items: rows
          .filter((row) => row.linkExpiresAt === null || isWaiting(row, now))
          .map((row) => viewAccessDto(row, now)),
        taxYears: await taxYearsWithRecords(m, userId, now),
      };
    });
  }

  /** A new access and its link. The raw token is in this answer only: its hash alone is stored. */
  async give(
    userId: string,
    body: GiveViewAccessRequest,
    now: Date = new Date(),
  ): Promise<GiveViewAccessResponse> {
    const token = newInviteToken();
    const access = await this.dataSource.transaction(async (m) => {
      await m.query("SELECT pg_advisory_xact_lock($1, hashtext($2))", [
        VIEW_ACCESS_LOCK_NAMESPACE,
        userId,
      ]);
      const repo = m.getRepository(ViewAccess);
      const given = await repo.find({ where: { giverUserId: userId } });
      if (given.filter((row) => isInForce(row, now)).length >= VIEW_ACCESS_MAX_OPEN) {
        throw tooManyOpen();
      }
      await this.assertHasRecords(m, userId, body.taxYears, now);
      const row = await repo.save(
        repo.create({
          giverUserId: userId,
          viewerUserId: null,
          email: body.email,
          kind: body.kind,
          parts: body.parts,
          taxYears: body.taxYears,
          endsOn: viewAccessEnd(now, body.months),
          tokenHash: hashInviteToken(token),
          linkExpiresAt: new Date(now.getTime() + VIEW_ACCESS_LINK_TTL_DAYS * DAY_MS),
          firstLookedOn: null,
          lastLookedOn: null,
          endedOn: null,
          createdAt: now,
          updatedAt: now,
        }),
      );
      await recordAuditEvent(m, { userId, action: "view_access.given", targetId: row.id });
      return viewAccessDto(row, now);
    });
    this.logger.log("view_access_given");
    return { access, token };
  }

  /**
   * Changes what one person can see, or until when. Showing more, or choosing a new end, needs a
   * recent sign-in, because somebody at an unlocked screen must not be able to widen it. Showing
   * less never does.
   */
  async update(
    user: Pick<AuthenticatedUser, "id" | "authTime">,
    id: string,
    body: UpdateViewAccessRequest,
    now: Date = new Date(),
  ): Promise<ViewAccessDto> {
    return this.dataSource.transaction(async (m) => {
      const repo = m.getRepository(ViewAccess);
      const row = await lockGiven(m, user.id, id);
      if (!row || !isInForce(row, now)) {
        throw viewAccessNotFound();
      }
      // Worked out from the row as it is now, not as the page that sent this last saw it.
      const newParts = added(row.parts, body.add?.parts ?? []);
      const newYears = added(row.taxYears, body.add?.taxYears ?? []);
      if (body.months !== undefined || newYears.length > 0 || newParts.length > 0) {
        assertRecentLogin(user);
      }
      const parts = added(body.remove?.parts ?? [], [...row.parts, ...newParts]);
      const taxYears = added(body.remove?.taxYears ?? [], [...row.taxYears, ...newYears]);
      if (parts.length + taxYears.length === 0) {
        throw nothingLeft();
      }
      await this.assertHasRecords(m, user.id, newYears, now);
      const endsOn = body.months === undefined ? row.endsOn : viewAccessEnd(now, body.months);
      if (
        endsOn === row.endsOn &&
        sameValues(row.parts, parts) &&
        sameValues(row.taxYears, taxYears)
      ) {
        return viewAccessDto(row, now);
      }
      const change = {
        parts,
        taxYears,
        endsOn,
        updatedAt: now,
      };
      await repo.update({ id: row.id }, change);
      await recordAuditEvent(m, {
        userId: user.id,
        action: "view_access.changed",
        targetId: row.id,
      });
      return viewAccessDto(Object.assign(row, change), now);
    });
  }

  /**
   * Ends it at once. A link nobody opened leaves nothing worth keeping, so its row goes, address
   * and all; one that was opened stays as the giver's record of who looked. The same answer when
   * there was nothing left to stop, and nobody is told.
   */
  async stop(userId: string, id: string, now: Date = new Date()): Promise<ViewAccessDoneResponse> {
    await this.dataSource.transaction(async (m) => {
      const repo = m.getRepository(ViewAccess);
      const row = await lockGiven(m, userId, id);
      if (!row || !isInForce(row, now)) {
        return;
      }
      if (isWaiting(row, now)) {
        await repo.delete({ id: row.id });
      } else {
        await repo.update(
          { id: row.id },
          {
            endedOn: getUkCalendarDate(now),
            tokenHash: null,
            updatedAt: now,
          },
        );
      }
      await recordAuditEvent(m, { userId, action: "view_access.stopped", targetId: row.id });
    });
    return { success: true };
  }

  /** The caller's own figures, through the same reader as a viewer's look. */
  async preview(
    userId: string,
    choice: PreviewViewAccessRequest,
    now: Date = new Date(),
  ): Promise<ViewAccessFiguresDto> {
    const { figures } = await this.figures.inOneView((m) =>
      this.figures.read(m, userId, choice, now),
    );
    return figures;
  }

  private async assertHasRecords(
    m: EntityManager,
    userId: string,
    taxYears: ReadonlyArray<string>,
    now: Date,
  ): Promise<void> {
    if (taxYears.length === 0) {
      return;
    }
    if (added(await taxYearsWithRecords(m, userId, now), taxYears).length > 0) {
      throw taxYearWithoutRecords();
    }
  }
}

/** One access of the caller's own, held until the transaction ends. */
const lockGiven = (m: EntityManager, giverUserId: string, id: string) =>
  m
    .getRepository(ViewAccess)
    .findOne({ where: { id, giverUserId }, lock: { mode: "pessimistic_write" } });
