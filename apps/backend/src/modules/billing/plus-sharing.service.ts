import {
  BillingPlan,
  PLUS_INVITATION_TTL_DAYS,
  PLUS_REMOVAL_NOTICE_DAYS,
  PlusInvitationToken,
} from "@flump/api-contract";
import type {
  AcceptPlusInvitationResponse,
  CreatePlusInvitationResponse,
  PlusInvitationPreviewResponse,
  PlusSharingDoneResponse,
  PlusSharingResponse,
} from "@flump/api-contract";
import { ConflictException, GoneException, Injectable, Logger } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { PlanService } from "../../billing/plan.service";
import { plansForTwoFrom, SINGLE_STRIPE_PLAN_SQL } from "../../billing/plus-products";
import { hashInviteToken, newInviteToken } from "../../common/invite-token";
import { parseRows } from "../../common/parse-rows";
import { isErasedIn } from "../privacy/erased-in";
import { lockUserDataShared } from "../privacy/user-data-lock";

/**
 * First key of the two-key advisory lock taken per person while a plan for two changes ("PLU2" in
 * ASCII): making and accepting a link (both people, in sorted order), removing and leaving.
 */
const PLUS_SHARING_LOCK_NAMESPACE = 0x50_4c_55_32;

/** Whether the person in `userColumn` pays for two now: a live grant of their own for two. */
const paysForTwoSql = (userColumn: string) => `EXISTS (
  SELECT 1 FROM "entitlement_grants" g
  WHERE g."user_id" = ${userColumn} AND g."people" = 2 AND g."status" = 'active'
    AND g."current_period_end" > now())`;

const PayerRow = z.object({ payer_user_id: z.string() });
const ExpiresRow = z.object({ expires_at: z.date() });
const PlanRow = z.object({ plan: BillingPlan });
const FoundRow = z.object({ found: z.boolean() });
const PlaceRow = z.object({ joined_at: z.date(), ends_at: z.date().nullable() });

/** One 410 for every link that cannot be used, saying nothing of why. */
const inviteUnusable = () =>
  new GoneException({
    code: "invite_unusable",
    message: "This link cannot be used.",
  });

const notPayingForTwo = () =>
  new ConflictException({
    code: "not_paying_for_two",
    message: "You do not pay for Flump Plus for two.",
  });

const secondPersonAlreadyJoined = () =>
  new ConflictException({
    code: "second_person_already_joined",
    message: "Somebody already has the second place on your plan.",
  });

/** The caller's own state, so it tells them nothing new. */
const alreadyOnPlanForTwo = () =>
  new ConflictException({
    code: "already_on_plan_for_two",
    message: "Somebody already pays for your Flump Plus.",
  });

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === "object" && error !== null && "code" in error && error.code === "23505";

/**
 * The second place on a Flump Plus plan for two (docs/audit/plans/plus-for-two-plan.md). One person
 * pays, a second person joins with a link that works once, and the two accounts share nothing else:
 * no answer and no log line here names the other person. The second person's Plus is never written
 * down: PlanService works it out from the payer's grant.
 *
 * Every write takes the per-person lock, so making a link, joining, removing and leaving happen one
 * at a time for the same people. Joining writes a row that names the payer, so it also takes the
 * payer's shared user-data lock and checks they are not erased: an erasure can never be followed by
 * a row that names the person again.
 */
@Injectable()
export class PlusSharingService {
  private readonly logger = new Logger(PlusSharingService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly planService: PlanService,
  ) {}

  /** The caller's own side, as the payer and as the second person. */
  async get(userId: string): Promise<PlusSharingResponse> {
    return this.dataSource.transaction(async (m) => {
      const paysForTwo = await this.paysForTwo(m, userId);
      const [single] = parseRows(
        "plus-sharing.single-plan",
        PlanRow,
        await m.query(SINGLE_STRIPE_PLAN_SQL, [userId]),
      );
      const [second] = parseRows(
        "plus-sharing.second-person",
        PlaceRow,
        await m.query(
          `SELECT "joined_at", "ends_at" FROM "plus_members"
           WHERE "payer_user_id" = $1 AND ("ends_at" IS NULL OR "ends_at" > now())`,
          [userId],
        ),
      );
      const [invitation] = parseRows(
        "plus-sharing.invitation",
        ExpiresRow,
        await m.query(
          `SELECT "expires_at" FROM "plus_invitations"
           WHERE "payer_user_id" = $1 AND "expires_at" > now()`,
          [userId],
        ),
      );
      const place = await this.livePlace(m, userId);
      return {
        paysForTwo,
        canMoveTo: paysForTwo || !single ? [] : plansForTwoFrom(single.plan),
        secondPerson: second
          ? {
              joinedAt: second.joined_at.toISOString(),
              endsAt: second.ends_at?.toISOString() ?? null,
            }
          : null,
        invitation: invitation ? { expiresAt: invitation.expires_at.toISOString() } : null,
        paidForByOther: place ? { endsAt: place.ends_at?.toISOString() ?? null } : null,
      };
    });
  }

  /**
   * A new link, replacing the caller's previous one. The raw token is returned here once and never
   * stored or logged: only its SHA-256 hash is kept.
   */
  async createInvitation(userId: string): Promise<CreatePlusInvitationResponse> {
    const token = newInviteToken();
    const expiresAt = await this.dataSource.transaction(async (m) => {
      await lockUserDataShared(m, userId);
      await this.lockSharing(m, [userId]);
      if (!(await this.paysForTwo(m, userId))) {
        throw notPayingForTwo();
      }
      if (await this.isSecondPlaceTaken(m, userId)) {
        throw secondPersonAlreadyJoined();
      }
      const [row] = parseRows(
        "plus-sharing.create-invitation",
        ExpiresRow,
        await m.query(
          `INSERT INTO "plus_invitations" ("payer_user_id", "token_hash", "expires_at")
           VALUES ($1, $2, now() + make_interval(days => $3))
           ON CONFLICT ("payer_user_id") DO UPDATE
             SET "token_hash" = EXCLUDED."token_hash", "created_at" = now(),
                 "expires_at" = EXCLUDED."expires_at"
           RETURNING "expires_at"`,
          [userId, hashInviteToken(token), PLUS_INVITATION_TTL_DAYS],
        ),
      );
      if (!row) {
        throw new Error("plus invitation insert returned no row");
      }
      return row.expires_at;
    });
    this.logger.log("plus_invitation_created");
    return { token, expiresAt: expiresAt.toISOString() };
  }

  /** Cancels the caller's open link. The same answer whether or not there was one. */
  async cancelInvitation(userId: string): Promise<PlusSharingDoneResponse> {
    await this.dataSource.transaction(async (m) => {
      await lockUserDataShared(m, userId);
      await this.lockSharing(m, [userId]);
      await m.query(`DELETE FROM "plus_invitations" WHERE "payer_user_id" = $1`, [userId]);
    });
    return { success: true };
  }

  /** The same checks as accepting, without using the link up. Says nothing about the payer. */
  async previewInvitation(userId: string, token: unknown): Promise<PlusInvitationPreviewResponse> {
    const usable = await this.dataSource.transaction(async (m) => {
      if (await this.livePlace(m, userId)) {
        throw alreadyOnPlanForTwo();
      }
      const payer = await this.payerOf(m, userId, token);
      return (
        payer !== null &&
        !(await isErasedIn(m, payer)) &&
        (await this.paysForTwo(m, payer)) &&
        !(await this.isSecondPlaceTaken(m, payer))
      );
    });
    if (!usable) {
      this.logger.warn("plus_invitation_preview_refused");
      throw inviteUnusable();
    }
    const entitlement = await this.planService.getEntitlement(userId);
    return { hasOwnPlus: entitlement.plus && !entitlement.shared };
  }

  /**
   * Takes the second place: single use, bound to the caller's account. In one transaction: the
   * shared user-data lock on both people (the write fence already holds the caller's), the caller's own state (409), the link
   * claimed by one conditional DELETE (two people racing for it cannot both win), the payer checked
   * (not erased, still paying for two, place free), and the row written. A refusal rolls it all
   * back, so the link is not used up by it.
   */
  async acceptInvitation(userId: string, token: unknown): Promise<AcceptPlusInvitationResponse> {
    try {
      await this.dataSource.transaction(async (m) => {
        const payer = await this.payerOf(m, userId, token);
        const people = payer === null ? [userId] : [payer, userId].sort();
        for (const id of people) {
          await lockUserDataShared(m, id);
        }
        await this.lockSharing(m, people);
        if (await this.livePlace(m, userId)) {
          throw alreadyOnPlanForTwo();
        }
        if (payer === null || !(await this.claimInvitation(m, payer, token))) {
          throw inviteUnusable();
        }
        if (
          (await isErasedIn(m, payer)) ||
          !(await this.paysForTwo(m, payer)) ||
          (await this.isSecondPlaceTaken(m, payer))
        ) {
          throw inviteUnusable();
        }
        // Places that no longer count: the caller's own on a plan that has ended, and one on this
        // plan whose notice has run out.
        await m.query(
          `DELETE FROM "plus_members"
           WHERE "member_user_id" = $1 OR ("payer_user_id" = $2 AND "ends_at" <= now())`,
          [userId, payer],
        );
        await m.query(
          `INSERT INTO "plus_members" ("member_user_id", "payer_user_id") VALUES ($1, $2)`,
          [userId, payer],
        );
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        this.logger.warn("plus_invitation_accept_refused");
        throw inviteUnusable();
      }
      if (error instanceof GoneException || error instanceof ConflictException) {
        this.logger.warn("plus_invitation_accept_refused");
      }
      throw error;
    }
    this.logger.log("plus_invitation_accepted");
    return { status: "joined" };
  }

  /**
   * The payer ends the second place: the other person keeps Plus for PLUS_REMOVAL_NOTICE_DAYS, and
   * the place stays taken until then. Repeating it never moves the date.
   */
  async remove(userId: string): Promise<PlusSharingDoneResponse> {
    await this.dataSource.transaction(async (m) => {
      await lockUserDataShared(m, userId);
      await this.lockSharing(m, [userId]);
      await m.query(
        `UPDATE "plus_members" SET "ends_at" = now() + make_interval(days => $2)
         WHERE "payer_user_id" = $1 AND "ends_at" IS NULL`,
        [userId, PLUS_REMOVAL_NOTICE_DAYS],
      );
    });
    this.logger.log("plus_second_person_removed");
    return { success: true };
  }

  /** The second person gives up their place, at once. The payer is not told; they see it is free. */
  async leave(userId: string): Promise<PlusSharingDoneResponse> {
    await this.dataSource.transaction(async (m) => {
      await lockUserDataShared(m, userId);
      await this.lockSharing(m, [userId]);
      await m.query(`DELETE FROM "plus_members" WHERE "member_user_id" = $1`, [userId]);
    });
    this.logger.log("plus_second_person_left");
    return { success: true };
  }

  private async lockSharing(m: EntityManager, userIds: ReadonlyArray<string>): Promise<void> {
    for (const id of [...userIds].sort()) {
      await m.query("SELECT pg_advisory_xact_lock($1, hashtext($2))", [
        PLUS_SHARING_LOCK_NAMESPACE,
        id,
      ]);
    }
  }

  private async paysForTwo(m: EntityManager, userId: string): Promise<boolean> {
    const [row] = parseRows(
      "plus-sharing.pays-for-two",
      FoundRow,
      await m.query(`SELECT ${paysForTwoSql("$1")} AS "found"`, [userId]),
    );
    return row?.found === true;
  }

  private async isSecondPlaceTaken(m: EntityManager, payerId: string): Promise<boolean> {
    const [row] = parseRows(
      "plus-sharing.place-taken",
      FoundRow,
      await m.query(
        `SELECT EXISTS (
           SELECT 1 FROM "plus_members"
           WHERE "payer_user_id" = $1 AND ("ends_at" IS NULL OR "ends_at" > now())
         ) AS "found"`,
        [payerId],
      ),
    );
    return row?.found === true;
  }

  /** The caller's place on somebody else's plan, while it gives them Plus; else null. */
  private async livePlace(
    m: EntityManager,
    userId: string,
  ): Promise<z.infer<typeof PlaceRow> | null> {
    const rows = parseRows(
      "plus-sharing.live-place",
      PlaceRow,
      await m.query(
        `SELECT m."joined_at", m."ends_at" FROM "plus_members" m
         WHERE m."member_user_id" = $1 AND (m."ends_at" IS NULL OR m."ends_at" > now())
           AND ${paysForTwoSql('m."payer_user_id"')}`,
        [userId],
      ),
    );
    return rows[0] ?? null;
  }

  /** Whose open link this is, or null when malformed, unknown, expired or the caller's own. */
  private async payerOf(
    m: EntityManager,
    callerId: string,
    token: unknown,
  ): Promise<string | null> {
    const parsed = PlusInvitationToken.safeParse(token);
    if (!parsed.success) {
      return null;
    }
    const rows = parseRows(
      "plus-sharing.payer-of",
      PayerRow,
      await m.query(
        `SELECT "payer_user_id" FROM "plus_invitations"
         WHERE "token_hash" = $1 AND "expires_at" > now() AND "payer_user_id" <> $2`,
        [hashInviteToken(parsed.data), callerId],
      ),
    );
    return rows[0]?.payer_user_id ?? null;
  }

  /** Uses the link up. False when somebody else, or a newer link, got there first. */
  private async claimInvitation(m: EntityManager, payerId: string, token: unknown) {
    const rows = parseRows(
      "plus-sharing.claim",
      PayerRow,
      await m.query(
        `DELETE FROM "plus_invitations"
         WHERE "payer_user_id" = $1 AND "token_hash" = $2 AND "expires_at" > now()
         RETURNING "payer_user_id"`,
        [payerId, hashInviteToken(PlusInvitationToken.parse(token))],
      ),
    );
    return rows.length === 1;
  }
}
