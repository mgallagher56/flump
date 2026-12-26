import { randomUUID } from "node:crypto";
import {
  BUSINESS_INVITATION_TTL_DAYS,
  BUSINESS_PEOPLE_MAX,
  BusinessInvitationToken,
} from "@flump/api-contract";
import type {
  BusinessAccess,
  BusinessDoneResponse,
  BusinessInvitationPreviewResponse,
  BusinessPersonDto,
  BusinessPersonRemovedResponse,
  BusinessPersonResponse,
  CreateBusinessInvitationResponse,
  SaveBusinessPersonRequest,
} from "@flump/api-contract";
import { ConflictException, GoneException, Injectable } from "@nestjs/common";
import { DataSource, IsNull, MoreThan, Not } from "typeorm";
import type { EntityManager } from "typeorm";
import { recordAuditEvent } from "../../audit/audit-events";
import { hashInviteToken, newInviteToken } from "../../common/invite-token";
import { JoinedAreas } from "../../common/joined-areas";
import { personCurrency } from "../../common/person-currency";
import { assertVersion, versionAfter } from "../../contract/etag";
import { BusinessMember } from "../../entities/business-member.entity";
import { Business } from "../../entities/business.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { ReceiptCleanup } from "../../receipts/receipt-cleanup";
import { forgetLeavers, leaveBusiness, removeFromBusiness } from "../privacy/business-leave";
import { isErasedIn } from "../privacy/erased-in";
import { lockUserDataShared } from "../privacy/user-data-lock";
import {
  businessFor,
  businessPlace,
  conflict,
  lockBusinessPlaces,
  notFound,
} from "./business-access";

const DAY_MS = 86_400_000;
const DONE: BusinessDoneResponse = { success: true };

const inviteUnusable = () =>
  new GoneException({ code: "invite_unusable", message: "This link cannot be used." });

const alreadyInBusiness = () =>
  new ConflictException({
    code: "already_in_business",
    message: "You already have a business or are in one.",
  });

export function businessPersonDto(
  row: BusinessMember,
  readBy: BusinessAccess["role"],
): BusinessPersonDto {
  const open = readBy === "owner" && row.inviteExpiresAt && row.inviteExpiresAt > new Date();
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    joinedAt: row.joinedAt?.toISOString() ?? null,
    left: row.leftAt !== null,
    invitedUntil: open ? (row.inviteExpiresAt?.toISOString() ?? null) : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class BusinessPeopleService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly receiptCleanup: ReceiptCleanup,
    private readonly areas: JoinedAreas,
  ) {}

  add(userId: string, body: SaveBusinessPersonRequest): Promise<BusinessPersonResponse> {
    return this.dataSource.transaction(async (em) => {
      const business = await ownBusiness(em, userId, "Business");
      const repo = em.getRepository(BusinessMember);
      if ((await repo.countBy({ businessId: business.id })) >= BUSINESS_PEOPLE_MAX) {
        throw conflict(`A business can have up to ${BUSINESS_PEOPLE_MAX} other people.`);
      }
      const { id } = await repo.save(
        repo.create({ ...body, id: randomUUID(), businessId: business.id }),
      );
      return { person: businessPersonDto(await repo.findOneByOrFail({ id }), "owner") };
    });
  }

  update(
    userId: string,
    id: string,
    { name, role }: SaveBusinessPersonRequest,
    expected: Date | undefined,
  ): Promise<BusinessPersonResponse> {
    return this.dataSource.transaction(async (em) => {
      const { person } = await personIn(em, userId, id);
      assertVersion(person.updatedAt, expected);
      Object.assign(person, { name, role, updatedAt: versionAfter(person.updatedAt) });
      await em.getRepository(BusinessMember).save(person);
      return { person: businessPersonDto(person, "owner") };
    });
  }

  remove(userId: string, id: string): Promise<BusinessPersonRemovedResponse> {
    return this.dataSource.transaction(async (em) => {
      const { person } = await personIn(em, userId, id);
      const kept = await removeFromBusiness(em, person.id);
      if (person.memberUserId !== null) {
        await recordAuditEvent(em, { userId, action: "business.person_removed" });
      }
      return { id, kept };
    });
  }

  createInvitation(userId: string, id: string): Promise<CreateBusinessInvitationResponse> {
    return this.dataSource.transaction(async (em) => {
      const { person } = await personIn(em, userId, id);
      if (person.memberUserId !== null) {
        throw conflict("This person has already joined.");
      }
      const token = newInviteToken();
      const expiresAt = new Date(Date.now() + BUSINESS_INVITATION_TTL_DAYS * DAY_MS);
      await setInvitation(em, person, hashInviteToken(token), expiresAt);
      return { token, expiresAt: expiresAt.toISOString() };
    });
  }

  cancelInvitation(userId: string, id: string): Promise<BusinessDoneResponse> {
    return this.dataSource.transaction(async (em) => {
      const { person } = await personIn(em, userId, id);
      await setInvitation(em, person, null, null);
      await forgetLeavers(em, person.businessId);
      return DONE;
    });
  }

  previewInvitation(userId: string, token: unknown): Promise<BusinessInvitationPreviewResponse> {
    return this.dataSource.transaction(async (em) => {
      if (await businessPlace(em, userId)) {
        throw alreadyInBusiness();
      }
      const { id, businessId } = await invited(em, token);
      const business = await em.getRepository(Business).findOneBy({ id: businessId });
      const person = await em.getRepository(BusinessMember).findOneBy({ id });
      if (!business || !person) {
        throw inviteUnusable();
      }
      return {
        business: business.name,
        ownerName: business.ownerName,
        name: person.name,
        role: person.role,
      };
    });
  }

  acceptInvitation(userId: string, token: unknown): Promise<BusinessDoneResponse> {
    return this.dataSource.transaction(async (em) => {
      await lockBusinessPlaces(em, [userId]);
      if (await businessPlace(em, userId)) {
        throw alreadyInBusiness();
      }
      const { businessId } = await invited(em, token);
      await em
        .getRepository(Business)
        .findOne({ where: { id: businessId }, lock: { mode: "pessimistic_write" } });
      const person = await invited(em, token);
      Object.assign(person, {
        memberUserId: userId,
        joinedAt: new Date(),
        leftAt: null,
        inviteTokenHash: null,
        inviteExpiresAt: null,
        updatedAt: versionAfter(person.updatedAt),
      });
      await em.getRepository(BusinessMember).save(person);
      await this.areas.show(em, userId, "business", { skipSetUp: true });
      await recordAuditEvent(em, { userId, action: "business.joined" });
      return DONE;
    });
  }

  leave(userId: string): Promise<BusinessDoneResponse> {
    return this.dataSource.transaction(async (em) => {
      if (!(await leaveBusiness(em, userId))) {
        const { role } = await businessFor(em, userId, "read", "Business");
        throw conflict(
          role === "owner"
            ? "You own this business. Hand it over or close it."
            : "Your place in this business has changed. Try again.",
        );
      }
      await recordAuditEvent(em, { userId, action: "business.left" });
      return DONE;
    });
  }

  handOver(userId: string, id: string): Promise<BusinessDoneResponse> {
    return this.dataSource.transaction(async (em) => {
      const members = em.getRepository(BusinessMember);
      const place = await businessPlace(em, userId);
      const next =
        place?.role === "owner"
          ? (await members.findOneBy({ id, businessId: place.business.id }))?.memberUserId
          : null;
      if (next) {
        await lockUserDataShared(em, next);
        await lockBusinessPlaces(em, [userId, next]);
      }
      const { business, person } = await personIn(em, userId, id);
      if (!next || person.memberUserId !== next || person.role !== "director") {
        throw conflict("Only a director who has joined can take over the business.");
      }
      if (await isErasedIn(em, next)) {
        throw conflict("Only a director who has joined can take over the business.");
      }
      if (business.ownerName === null) {
        throw conflict("Add your own name first, so the others know who you are.");
      }
      const profiles = em.getRepository(UserProfile);
      if ((await personCurrency(profiles, userId)) !== (await personCurrency(profiles, next))) {
        throw conflict("You and the new owner use different currencies.");
      }
      const former = await members.save(
        members.create({
          id: randomUUID(),
          businessId: business.id,
          memberUserId: userId,
          name: business.ownerName,
          role: "director",
          joinedAt: business.joinedAt ?? business.createdAt,
        }),
      );
      await swapWhoPaid(em, business.id, person.id, former.id);
      await members.delete({ id: person.id });
      await members.update(
        { businessId: business.id, inviteTokenHash: Not(IsNull()) },
        { inviteTokenHash: null, inviteExpiresAt: null },
      );
      await forgetLeavers(em, business.id);
      Object.assign(business, {
        userId: next,
        ownerName: person.name,
        joinedAt: person.joinedAt,
        updatedAt: versionAfter(business.updatedAt),
      });
      await em.getRepository(Business).save(business);
      await recordAuditEvent(em, { userId, action: "business.handed_over" });
      return DONE;
    });
  }

  async close(userId: string, name: string): Promise<BusinessDoneResponse> {
    await this.dataSource.transaction(async (em) => {
      const business = await ownBusiness(em, userId, "Business");
      if (business.name !== name) {
        throw conflict("The business has another name now.");
      }
      await em.getRepository(Business).delete({ id: business.id });
      await recordAuditEvent(em, { userId, action: "business.closed" });
    });
    this.receiptCleanup.kick();
    return DONE;
  }
}

const ownBusiness = async (em: EntityManager, userId: string, what: string): Promise<Business> =>
  (await businessFor(em, userId, "people", what, "pessimistic_write")).business;

async function personIn(em: EntityManager, userId: string, id: string) {
  const business = await ownBusiness(em, userId, "Person");
  const person = await em.getRepository(BusinessMember).findOneBy({ id, businessId: business.id });
  if (!person) {
    throw notFound("Person");
  }
  return { business, person };
}

async function setInvitation(
  em: EntityManager,
  person: BusinessMember,
  inviteTokenHash: string | null,
  inviteExpiresAt: Date | null,
): Promise<void> {
  await em
    .getRepository(BusinessMember)
    .update({ id: person.id }, { inviteTokenHash, inviteExpiresAt });
}

async function invited(em: EntityManager, token: unknown): Promise<BusinessMember> {
  const parsed = BusinessInvitationToken.safeParse(token);
  const person =
    parsed.success &&
    (await em.getRepository(BusinessMember).findOneBy({
      inviteTokenHash: hashInviteToken(parsed.data),
      inviteExpiresAt: MoreThan(new Date()),
    }));
  if (!person) {
    throw inviteUnusable();
  }
  return person;
}

async function swapWhoPaid(
  em: EntityManager,
  businessId: string,
  newOwnersRow: string,
  oldOwnersRow: string,
): Promise<void> {
  const theirs = `"business_id" = $1 AND "paid_by" = 'owner'
    AND ("paid_by_member_id" IS NULL OR "paid_by_member_id" = $2)`;
  await em.query(`SELECT "id" FROM "business_payments" WHERE ${theirs} ORDER BY "id" FOR UPDATE`, [
    businessId,
    newOwnersRow,
  ]);
  await em.query(
    `UPDATE "business_payments"
     SET "paid_by_member_id" = CASE WHEN "paid_by_member_id" IS NULL THEN $3::uuid END,
         "updated_at" = GREATEST(now(), "updated_at" + interval '1 millisecond')
     WHERE ${theirs}`,
    [businessId, newOwnersRow, oldOwnersRow],
  );
}
