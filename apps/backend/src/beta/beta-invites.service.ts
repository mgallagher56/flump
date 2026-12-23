import {
  BETA_INVITE_LABEL_MAX,
  BETA_INVITE_TTL_DAYS,
  BetaInviteStatus,
  BetaInviteToken,
} from "@flump/api-contract";
import type {
  BetaAdminDeleteResponse,
  BetaInviteDto,
  BetaInviteListResponse,
  BetaMemberListResponse,
  CreateBetaInviteResponse,
  RedeemBetaInviteResponse,
} from "@flump/api-contract";
import {
  BadRequestException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { DataSource } from "typeorm";
import { z } from "zod";
import { isBetaAdmin, isBetaInviteOnly, isBetaUserAllowedByEnv } from "../auth/beta-access";
import type { AuthenticatedUser } from "../auth/token-verifier";
import { parseRows } from "../common/parse-rows";
import type { UserContact } from "../identity/identity.adapter";
import { BetaPeopleService } from "./beta-people.service";
import { hashInviteToken, newInviteToken } from "./invite-token";

/** How long a closed invite (used, expired or cancelled) stays in the admin list and the table. */
const BETA_INVITE_CLOSED_DAYS = 30;

/**
 * First key of the two-key advisory lock taken per user while redeeming ("BETA" in ASCII), so two
 * links redeemed at once by the same person cannot both be used up.
 */
const REDEEM_LOCK_NAMESPACE = 0x42_45_54_41;

/** One 410 for every unusable link (used, cancelled, expired, unknown), saying nothing of which. */
const inviteUnusableException = () =>
  new GoneException({
    statusCode: 410,
    error: "invite_unusable",
    message: "This invite link cannot be used.",
  });

const iso = (value: Date): string => value.toISOString();

/** Row shapes of the raw queries below, as `pg` returns them (timestamptz as Date). */
const ActiveRow = z.object({ active: z.boolean() });
const IdRow = z.object({ id: z.string() });
const UserIdRow = z.object({ user_id: z.string() });
const CreatedInviteRow = z.object({
  id: z.string(),
  label: z.string().nullable(),
  created_at: z.date(),
  expires_at: z.date(),
});
const InviteRow = CreatedInviteRow.extend({
  status: BetaInviteStatus,
  redeemed_at: z.date().nullable(),
  redeemed_by_user_id: z.string().nullable(),
});
const MemberRow = z.object({
  user_id: z.string(),
  label: z.string().nullable(),
  added_at: z.date(),
});

/**
 * Invite links for the invite-only beta: redeeming one (any signed-in caller) and the admin's
 * create, list and cancel, plus the member list and removal. Logs carry ids and counts only, never
 * a token, its hash or a label.
 */
@Injectable()
export class BetaInvitesService {
  private readonly logger = new Logger(BetaInvitesService.name);

  /**
   * `people` fills in names and email addresses on the admin lists; without it (tests that only
   * check the SQL) they are null.
   */
  constructor(
    private readonly dataSource: DataSource,
    @Optional() private readonly people?: BetaPeopleService,
  ) {}

  private async contactsFor(userIds: Array<string | null>): Promise<Map<string, UserContact>> {
    const ids = userIds.filter((id): id is string => !!id);
    return this.people && ids.length > 0
      ? this.people.contactsFor(ids)
      : new Map<string, UserContact>();
  }

  /**
   * Redeems a link for the caller. Open beta, an admin or an active member: `already-member` and
   * the link is left unused, so it still works for someone else. Otherwise, in one transaction, the
   * link is claimed by a single conditional UPDATE (so two people racing for one link cannot both
   * win) and the caller's member row is written or re-activated.
   *
   * Someone on an env allow-list who opens a link uses it like anyone else, so the link reads as
   * used and they appear in the member list (the owner's report, 28 Nov 2026: such a person got
   * in and the link stayed "Not used yet"). If that link cannot be used they still have access
   * through the list, so they get `already-member`, not the 410.
   */
  async redeem(user: AuthenticatedUser, token: string): Promise<RedeemBetaInviteResponse> {
    if (!isBetaInviteOnly(process.env) || isBetaAdmin(process.env, user.id)) {
      this.logger.log("beta_invite_redeem_skipped reason=already-allowed");
      return { status: "already-member" };
    }
    const allowListed = isBetaUserAllowedByEnv(process.env, user);
    const outcome = await this.claim(user, token);
    if (outcome.status === "joined") {
      this.logger.log(`beta_invite_redeemed inviteId=${outcome.inviteId}`);
      return { status: "joined" };
    }
    if (outcome.status === "already-member") {
      this.logger.log("beta_invite_redeem_skipped reason=already-member");
      return { status: "already-member" };
    }
    if (allowListed) {
      this.logger.log("beta_invite_redeem_skipped reason=allow-listed-unusable");
      return { status: "already-member" };
    }
    this.logger.warn("beta_invite_redeem_refused reason=unusable");
    throw inviteUnusableException();
  }

  /** Whether a link could still be used, without using it. Says nothing of why not. */
  async isUsable(token: string): Promise<boolean> {
    const rows = parseRows(
      "beta.is-usable",
      IdRow,
      await this.dataSource.query(
        `SELECT "id" FROM "beta_invites"
         WHERE "token_hash" = $1 AND "redeemed_at" IS NULL AND "revoked_at" IS NULL
           AND "expires_at" > now()`,
        [hashInviteToken(token)],
      ),
    );
    return rows.length > 0;
  }

  /** The claim and the member row, in one transaction under a per-user advisory lock. */
  private async claim(
    user: AuthenticatedUser,
    token: string,
  ): Promise<{ status: "joined"; inviteId: string } | { status: "already-member" | "unusable" }> {
    // The contract already checks the shape; an odd token is simply one no link has.
    if (!BetaInviteToken.safeParse(token).success) {
      return { status: "unusable" };
    }
    const tokenHash = hashInviteToken(token);
    return this.dataSource.transaction(async (m) => {
      await m.query("SELECT pg_advisory_xact_lock($1, hashtext($2))", [
        REDEEM_LOCK_NAMESPACE,
        user.id,
      ]);
      const existing = parseRows(
        "beta.redeem.existing-member",
        ActiveRow,
        await m.query(
          `SELECT ("removed_at" IS NULL) AS "active" FROM "beta_members" WHERE "user_id" = $1`,
          [user.id],
        ),
      );
      if (existing[0]?.active) {
        return { status: "already-member" as const };
      }
      const claimed = parseRows(
        "beta.redeem.claim",
        IdRow,
        await m.query(
          `UPDATE "beta_invites" SET "redeemed_by_user_id" = $1, "redeemed_at" = now()
           WHERE "token_hash" = $2 AND "redeemed_at" IS NULL AND "revoked_at" IS NULL
             AND "expires_at" > now()
           RETURNING "id"`,
          [user.id, tokenHash],
        ),
      );
      const inviteId = claimed[0]?.id;
      if (!inviteId) {
        return { status: "unusable" as const };
      }
      // A removed member joins again with the new link: same row, re-activated.
      await m.query(
        `INSERT INTO "beta_members" ("user_id", "invite_id", "added_at", "removed_at")
         VALUES ($1, $2, now(), NULL)
         ON CONFLICT ("user_id") DO UPDATE
           SET "invite_id" = EXCLUDED."invite_id", "added_at" = EXCLUDED."added_at",
               "removed_at" = NULL`,
        [user.id, inviteId],
      );
      return { status: "joined" as const, inviteId };
    });
  }

  /** A new link: the raw token is returned here once and never stored. */
  async createInvite(adminId: string, rawLabel?: unknown): Promise<CreateBetaInviteResponse> {
    const label = normaliseLabel(rawLabel);
    const token = newInviteToken();
    // A transaction, so the insert takes the user-data write fence (created_by is the admin's id).
    const rows = parseRows(
      "beta.create-invite",
      CreatedInviteRow,
      await this.dataSource.transaction((m) =>
        m.query(
          `INSERT INTO "beta_invites" ("token_hash", "label", "created_by", "expires_at")
           VALUES ($1, $2, $3, now() + make_interval(days => $4))
           RETURNING "id", "label", "created_at", "expires_at"`,
          [hashInviteToken(token), label, adminId, BETA_INVITE_TTL_DAYS],
        ),
      ),
    );
    const row = rows[0];
    if (!row) {
      throw new Error("beta invite insert returned no row");
    }
    this.logger.log(`beta_invite_created inviteId=${row.id}`);
    return {
      id: row.id,
      token,
      label: row.label,
      createdAt: iso(row.created_at),
      expiresAt: iso(row.expires_at),
    };
  }

  /**
   * Unused links and those closed (used, expired or cancelled) in the last 30 days, newest first.
   * A link's closing time is when it was cancelled, used or expired, whichever applies. A used
   * link carries the name and email address of who used it, read from the provider.
   */
  async listInvites(): Promise<BetaInviteListResponse> {
    const rows = parseRows(
      "beta.list-invites",
      InviteRow,
      await this.dataSource.query(
        `SELECT "id", "label", "created_at", "expires_at", "redeemed_at", "redeemed_by_user_id",
                CASE WHEN "revoked_at" IS NOT NULL THEN 'cancelled'
                     WHEN "redeemed_at" IS NOT NULL THEN 'used'
                     WHEN "expires_at" <= now() THEN 'expired'
                     ELSE 'unused' END AS "status"
         FROM "beta_invites"
         WHERE COALESCE("revoked_at", "redeemed_at", "expires_at")
               > now() - make_interval(days => $1)
         ORDER BY "created_at" DESC, "id" DESC`,
        [BETA_INVITE_CLOSED_DAYS],
      ),
    );
    const contacts = await this.contactsFor(
      rows.map((r) => (r.status === "used" ? r.redeemed_by_user_id : null)),
    );
    const invites: Array<BetaInviteDto> = rows.map((r) => {
      const usedBy =
        r.status === "used" && r.redeemed_by_user_id ? contacts.get(r.redeemed_by_user_id) : null;
      return {
        id: r.id,
        label: r.label,
        status: r.status,
        createdAt: iso(r.created_at),
        expiresAt: iso(r.expires_at),
        usedAt: r.redeemed_at ? iso(r.redeemed_at) : null,
        usedByName: usedBy?.name ?? null,
        usedByEmail: usedBy?.email ?? null,
      };
    });
    return { invites };
  }

  /** Cancels an unused link. Used, expired, cancelled or unknown: the same 404. */
  async cancelInvite(id: string): Promise<BetaAdminDeleteResponse> {
    const rows = parseRows(
      "beta.cancel-invite",
      IdRow,
      await this.dataSource.query(
        `UPDATE "beta_invites" SET "revoked_at" = now()
         WHERE "id" = $1 AND "redeemed_at" IS NULL AND "revoked_at" IS NULL
           AND "expires_at" > now()
         RETURNING "id"`,
        [id],
      ),
    );
    if (rows.length === 0) {
      throw new NotFoundException("Invite not found.");
    }
    this.logger.log(`beta_invite_cancelled inviteId=${id}`);
    return { success: true };
  }

  /** Active members, newest first, with the label of the link they used and their contact. */
  async listMembers(): Promise<BetaMemberListResponse> {
    const rows = parseRows(
      "beta.list-members",
      MemberRow,
      await this.dataSource.query(
        `SELECT m."user_id", i."label", m."added_at"
         FROM "beta_members" m LEFT JOIN "beta_invites" i ON i."id" = m."invite_id"
         WHERE m."removed_at" IS NULL
         ORDER BY m."added_at" DESC, m."user_id" ASC`,
      ),
    );
    const contacts = await this.contactsFor(rows.map((r) => r.user_id));
    return {
      members: rows.map((r) => ({
        userId: r.user_id,
        label: r.label,
        addedAt: iso(r.added_at),
        name: contacts.get(r.user_id)?.name ?? null,
        email: contacts.get(r.user_id)?.email ?? null,
      })),
    };
  }

  /**
   * Removes a member (soft: removed_at). Their next request and their AI connection tokens are
   * refused at once. No active member with that id: 404.
   */
  async removeMember(userId: string): Promise<BetaAdminDeleteResponse> {
    const rows = parseRows(
      "beta.remove-member",
      UserIdRow,
      await this.dataSource.query(
        `UPDATE "beta_members" SET "removed_at" = now()
         WHERE "user_id" = $1 AND "removed_at" IS NULL
         RETURNING "user_id"`,
        [userId],
      ),
    );
    if (rows.length === 0) {
      throw new NotFoundException("Member not found.");
    }
    this.logger.log("beta_member_removed count=1");
    return { success: true };
  }
}

/** Trimmed; empty is no label. Longer than 60 characters or with control characters: 400. */
function normaliseLabel(raw: unknown): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  if (typeof raw !== "string") {
    throw new BadRequestException("Label must be text.");
  }
  const label = raw.normalize("NFC").trim();
  if (label.length === 0) {
    return null;
  }
  if (label.length > BETA_INVITE_LABEL_MAX) {
    throw new BadRequestException(`Label must be ${BETA_INVITE_LABEL_MAX} characters or fewer.`);
  }
  if (/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(label)) {
    throw new BadRequestException("Label must not contain control or invisible characters.");
  }
  return label;
}
