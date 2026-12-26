import type { BusinessAccess, BusinessDto } from "@flump/api-contract";
import { ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import type { EntityManager, FindOneOptions } from "typeorm";
import { BusinessMember } from "../../entities/business-member.entity";
import { Business } from "../../entities/business.entity";

export const notFound = (what: string) =>
  new NotFoundException({ code: "not_found", message: `${what} not found.` });
export const conflict = (message: string) => new ConflictException({ code: "conflict", message });

export const businessDto = (row: Business): BusinessDto => ({
  id: row.id,
  name: row.name,
  balance:
    row.balanceAmount !== null && row.balanceDate !== null
      ? { amount: row.balanceAmount, date: row.balanceDate }
      : null,
  ownerName: row.ownerName,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

type Role = BusinessAccess["role"];

const MAY = {
  read: ["owner", "director", "bookkeeper"],
  record: ["owner", "director", "bookkeeper"],
  rename: ["owner", "director"],
  people: ["owner"],
} as const satisfies Record<string, ReadonlyArray<Role>>;
export type BusinessAction = keyof typeof MAY;

/** A person's place in the one business they may use, their own or one they joined. */
export type BusinessPlace = BusinessAccess & { business: Business };

type Lock = "pessimistic_write" | "pessimistic_read";

const placeOf = async (
  em: EntityManager,
  userId: string,
  lock?: Lock,
): Promise<BusinessPlace | null> =>
  (await findPlace(em, userId, lock)) ?? findPlace(em, userId, lock);

async function findPlace(
  em: EntityManager,
  userId: string,
  lock?: Lock,
): Promise<BusinessPlace | null> {
  const options: Pick<FindOneOptions<Business>, "lock"> = lock ? { lock: { mode: lock } } : {};
  const businesses = em.getRepository(Business);
  const own = await businesses.findOne({ where: { userId }, ...options });
  if (own) {
    return { business: own, role: "owner", memberId: null };
  }
  const members = em.getRepository(BusinessMember);
  const found = await members.findOneBy({ memberUserId: userId });
  if (!found) {
    return null;
  }
  const business = await businesses.findOne({ where: { id: found.businessId }, ...options });
  const member = lock ? await members.findOneBy({ id: found.id, memberUserId: userId }) : found;
  return business && member ? { business, role: member.role, memberId: member.id } : null;
}

export async function businessFor(
  em: EntityManager,
  userId: string,
  action: BusinessAction,
  what: string,
  lock: Lock | undefined = action === "read" ? undefined : "pessimistic_read",
): Promise<BusinessPlace> {
  const place = await placeOf(em, userId, lock);
  if (!place) {
    throw notFound(what);
  }
  assertMay(place, action);
  return place;
}

/** The same, for a caller to whom having no business is an answer. */
export const businessPlace = placeOf;

/** The business a person owns: the only one an AI app they connected may read or change. */
export const ownBusiness = (em: EntityManager, userId: string): Promise<Business | null> =>
  em.getRepository(Business).findOneBy({ userId });

export async function lockOwnBusiness(
  em: EntityManager,
  userId: string,
  what: string,
  id?: string,
): Promise<BusinessPlace> {
  const business = await em.getRepository(Business).findOne({
    where: { userId, ...(id !== undefined && { id }) },
    lock: { mode: "pessimistic_write" },
  });
  if (!business) {
    throw notFound(what);
  }
  return { business, role: "owner", memberId: null };
}

function assertMay({ role }: BusinessPlace, action: BusinessAction): void {
  const allowed: ReadonlyArray<Role> = MAY[action];
  if (!allowed.includes(role)) {
    throw new ForbiddenException({
      code: "forbidden",
      message: "Your role in this business does not allow that.",
    });
  }
}

const BUSINESS_PLACE_LOCK = 0x42_55_53_49;

export async function lockBusinessPlaces(
  em: EntityManager,
  userIds: ReadonlyArray<string>,
): Promise<void> {
  for (const id of [...userIds].sort()) {
    await em.query("SELECT pg_advisory_xact_lock($1, hashtext($2))", [BUSINESS_PLACE_LOCK, id]);
  }
}
