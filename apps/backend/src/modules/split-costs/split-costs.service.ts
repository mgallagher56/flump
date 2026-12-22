import { isDeepStrictEqual } from "node:util";
import { SPLIT_ACTIVITY_LIMIT, SPLIT_COSTS_LIMITS } from "@flump/api-contract";
import type {
  AddSplitCostRequest,
  AddSplitPaymentRequest,
  CreateSplitGroupRequest,
  LeaveSplitGroupRequest,
  LeaveSplitGroupResponse,
  SplitActivityResponse,
  SplitCostChange,
  SplitCostDto,
  SplitGroupListResponse,
  SplitGroupResponse,
  SplitPaymentDto,
  SplitPersonDto,
  SplitPersonRequest,
  SplitRemovedResponse,
  UpdateSplitCostRequest,
  UpdateSplitGroupRequest,
  UpdateSplitPersonRequest,
} from "@flump/api-contract";
import { convertCost, splitCost } from "@flump/finance-engine/split-costs";
import type { SplitProblem } from "@flump/finance-engine/split-costs";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { DataSource, In, IsNull } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { isUniqueViolation } from "../../changes/dry-run";
import { parseRows } from "../../common/parse-rows";
import { personCurrency } from "../../common/person-currency";
import { preconditionFailed } from "../../contract/etag";
import { SplitActivity } from "../../entities/split-activity.entity";
import { SplitCostPart } from "../../entities/split-cost-part.entity";
import { SplitCost } from "../../entities/split-cost.entity";
import { SplitGroup } from "../../entities/split-group.entity";
import { SplitPayment } from "../../entities/split-payment.entity";
import { SplitPerson } from "../../entities/split-person.entity";
import { UserProfile } from "../../entities/user-profile.entity";

const notFound = (what: string) =>
  new NotFoundException({ code: "not_found", message: `${what} not found.` });
const badRequest = (message: string) => new BadRequestException({ code: "bad_request", message });
const conflict = (message: string) => new ConflictException({ code: "conflict", message });
/**
 * Sending the same thing twice reads back the first one. The same id with other details is a retry
 * that was corrected after its answer was lost: answering "saved" would drop the correction.
 */
const savedDifferently = () =>
  conflict("This was already saved with other details. Read it again and change it.");
const idTaken = () => conflict("That id is already used. Make a new one and try again.");

/** Why the engine refused a split. The apps check first, so a person rarely sees these. */
const PROBLEM: Record<SplitProblem["code"], string> = {
  amount: "The amount must be above zero, with at most 2 decimal places.",
  nobody: "Choose at least one person to split it between.",
  duplicate: "The same person is in the split twice.",
  shares: "Shares must be whole numbers from 1 to 1,000.",
  part: "Each person's part must be zero or more, with at most 2 decimal places.",
  total: "The parts must add up to the amount.",
};

/** A group with its lock held, for one request. */
interface OpenGroup {
  em: EntityManager;
  group: SplitGroup;
  people: Array<SplitPerson>;
  /** The caller's own row. */
  me: SplitPerson;
}

type CostFields = Pick<
  SplitCost,
  | "what"
  | "amount"
  | "paidById"
  | "spentOn"
  | "method"
  | "originalAmount"
  | "originalCurrency"
  | "rate"
>;
type Part = Pick<SplitCostPart, "personId" | "amount" | "shares">;

const SummaryRow = z.object({
  group_id: z.string(),
  people: z.number(),
  costs: z.number(),
  your_cost: z.string(),
  your_balance: z.string(),
  all_zero: z.boolean(),
});

/** Now, but always later than `before`, so every change gives a row a version of its own. */
const versionAfter = (before: Date): Date => new Date(Math.max(Date.now(), before.getTime() + 1));

const personDto = (row: SplitPerson): SplitPersonDto => ({
  id: row.id,
  name: row.name,
  hasFlump: row.memberUserId !== null,
  hasLeft: row.hasLeft,
  updatedAt: row.updatedAt.toISOString(),
});

const costDto = (row: SplitCost, parts: ReadonlyArray<Part>): SplitCostDto => ({
  id: row.id,
  what: row.what,
  amount: row.amount,
  paidBy: row.paidById,
  date: row.spentOn,
  method: row.method,
  parts: parts.map(({ personId, amount, shares }) => ({ personId, amount, shares })),
  original:
    row.originalAmount !== null && row.originalCurrency !== null
      ? { amount: row.originalAmount, currency: row.originalCurrency, rate: row.rate }
      : null,
  addedBy: row.addedById,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const paymentDto = (row: SplitPayment): SplitPaymentDto => ({
  id: row.id,
  from: row.fromId,
  to: row.toId,
  amount: row.amount,
  date: row.paidOn,
  createdAt: row.createdAt.toISOString(),
});

const partKey = (parts: ReadonlyArray<Part>): string =>
  JSON.stringify(
    parts
      .map((p) => [p.personId, p.amount, p.shares] as const)
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );

/** What an edit changed, for the group's activity list. */
function costChanges(
  before: CostFields,
  beforeParts: ReadonlyArray<Part>,
  after: CostFields,
  afterParts: ReadonlyArray<Part>,
): Array<SplitCostChange> {
  const amount =
    before.amount !== after.amount ||
    before.originalAmount !== after.originalAmount ||
    before.originalCurrency !== after.originalCurrency ||
    before.rate !== after.rate;
  // New parts that only follow from a new amount are not a change to how it is split.
  const samePeople =
    before.method === after.method &&
    partKey(beforeParts.map((p) => ({ ...p, amount: 0 }))) ===
      partKey(afterParts.map((p) => ({ ...p, amount: 0 })));
  const split =
    !samePeople || (after.method === "exact" && partKey(beforeParts) !== partKey(afterParts));
  return [
    ...(before.what === after.what ? [] : (["what"] as const)),
    ...(amount ? (["amount"] as const) : []),
    ...(before.paidById === after.paidById ? [] : (["paidBy"] as const)),
    ...(before.spentOn === after.spentOn ? [] : (["date"] as const)),
    ...(split ? (["split"] as const) : []),
  ];
}

/**
 * Checks a cost against its group and works out each person's part. The sums are the finance
 * engine's, from the cost's own id, so they are the ones the app showed before saving.
 */
function readCost(
  { group, people }: Pick<OpenGroup, "group" | "people">,
  costId: string,
  body: UpdateSplitCostRequest,
): { fields: CostFields; parts: Array<Part> } {
  const known = new Set(people.map((p) => p.id));
  if (!known.has(body.paidBy) || body.people.some((p) => !known.has(p.personId))) {
    throw badRequest("Everyone in a cost must be in the group.");
  }
  const original = body.original ?? null;
  if (original?.currency === group.currency) {
    throw badRequest("The other currency is the same as the group's.");
  }
  if (
    original &&
    original.rate !== null &&
    convertCost(original.amount, original.rate) !== body.amount
  ) {
    throw badRequest("The amount does not match the exchange rate.");
  }
  const split = splitCost({
    costId,
    amount: body.amount,
    method: body.method,
    people: body.people,
  });
  if (!split.ok) {
    throw badRequest(PROBLEM[split.problem.code]);
  }
  const shares = new Map(body.people.map((p) => [p.personId, p.shares ?? null]));
  return {
    fields: {
      what: body.what,
      amount: body.amount,
      paidById: body.paidBy,
      spentOn: body.date,
      method: body.method,
      originalAmount: original?.amount ?? null,
      originalCurrency: original?.currency ?? null,
      rate: original?.rate ?? null,
    },
    parts: split.parts.map(({ personId, amount }) => ({
      personId,
      amount,
      shares: body.method === "shares" ? (shares.get(personId) ?? null) : null,
    })),
  };
}

/**
 * Split costs (owner, 22 Dec 2026). Free for everyone: nothing here may ask about Flump Plus
 * (split-costs-free.spec.ts holds that).
 *
 * Every read and write goes through `open`, the one place that decides who may see a group: the
 * caller must be one of its people with their own Flump account. Anyone else gets the same 404 as
 * for a group that does not exist. `open` also locks the group, so its changes happen one at a time
 * and the ceilings and the last-person rule hold.
 */
@Injectable()
export class SplitCostsService {
  constructor(private readonly dataSource: DataSource) {}

  async list(userId: string): Promise<SplitGroupListResponse> {
    const rows = parseRows(
      "split-costs.list",
      SummaryRow,
      await this.dataSource.query(
        `WITH people AS (
           SELECT p."id", p."group_id", mine."id" AS "me"
           FROM "split_people" mine JOIN "split_people" p ON p."group_id" = mine."group_id"
           WHERE mine."member_user_id" = $1
         ), live AS (
           SELECT c.* FROM "split_costs" c
           WHERE c."deleted_at" IS NULL AND c."group_id" IN (SELECT "group_id" FROM people)
         ), costs AS (
           SELECT "group_id", COUNT(*)::int AS "n" FROM live GROUP BY 1
         ), paid AS (
           SELECT "paid_by_id" AS "id", SUM("amount") AS "sum" FROM live GROUP BY 1
         ), parts AS (
           SELECT part."person_id" AS "id", SUM(part."amount") AS "sum"
           FROM live JOIN "split_cost_parts" part ON part."cost_id" = live."id" GROUP BY 1
         ), settled AS (
           SELECT moved."id", SUM(moved."amount") AS "sum" FROM (
             SELECT "from_id" AS "id", "amount" FROM "split_payments"
             WHERE "group_id" IN (SELECT "group_id" FROM people)
             UNION ALL
             SELECT "to_id", -"amount" FROM "split_payments"
             WHERE "group_id" IN (SELECT "group_id" FROM people)
           ) moved GROUP BY 1
         ), balances AS (
           SELECT p.*, COALESCE(parts."sum", 0) AS "cost",
             COALESCE(paid."sum", 0) - COALESCE(parts."sum", 0) + COALESCE(settled."sum", 0)
               AS "balance"
           FROM people p
           LEFT JOIN paid ON paid."id" = p."id"
           LEFT JOIN parts ON parts."id" = p."id"
           LEFT JOIN settled ON settled."id" = p."id"
         )
         SELECT b."group_id", COUNT(*)::int AS "people", COALESCE(MAX(costs."n"), 0) AS "costs",
           (SUM(b."cost") FILTER (WHERE b."id" = b."me"))::text AS "your_cost",
           (SUM(b."balance") FILTER (WHERE b."id" = b."me"))::text AS "your_balance",
           BOOL_AND(b."balance" = 0) AS "all_zero"
         FROM balances b LEFT JOIN costs ON costs."group_id" = b."group_id"
         GROUP BY b."group_id"`,
        [userId],
      ),
    );
    const groups = await this.dataSource.getRepository(SplitGroup).find({
      where: { id: In(rows.map((r) => r.group_id)) },
      order: { lastUsedAt: "DESC", id: "ASC" },
    });
    const byId = new Map(rows.map((r) => [r.group_id, r]));
    return {
      groups: groups.flatMap((g) => {
        const row = byId.get(g.id);
        return row
          ? [
              {
                id: g.id,
                name: g.name,
                currency: g.currency,
                peopleCount: row.people,
                costCount: row.costs,
                yourCost: Number(row.your_cost),
                yourBalance: Number(row.your_balance),
                allSettled: row.costs > 0 && row.all_zero,
                lastUsedAt: g.lastUsedAt.toISOString(),
              },
            ]
          : [];
      }),
    };
  }

  async create(userId: string, body: CreateSplitGroupRequest): Promise<SplitGroupResponse> {
    const insert = this.dataSource.transaction(async (em) => {
      if (await em.getRepository(SplitGroup).exists({ where: { id: body.id } })) {
        return;
      }
      const own = await em.getRepository(SplitPerson).count({ where: { memberUserId: userId } });
      if (own >= SPLIT_COSTS_LIMITS.groups) {
        throw conflict(`You can be in up to ${SPLIT_COSTS_LIMITS.groups} groups.`);
      }
      const currency =
        body.currency ?? (await personCurrency(em.getRepository(UserProfile), userId));
      await em.getRepository(SplitGroup).insert({ id: body.id, name: body.name, currency });
      const start = Date.now();
      // A millisecond apart, so the people keep the order they were typed in.
      const people = [body.me, ...body.people].map(({ id, name }, i) =>
        em.getRepository(SplitPerson).create({
          id,
          name,
          groupId: body.id,
          memberUserId: i === 0 ? userId : null,
          createdAt: new Date(start + i),
        }),
      );
      await em.getRepository(SplitPerson).insert(people);
    });
    await insert.catch((error: unknown) => {
      // Two copies arriving together: the second finds the first one's ids, and reads it back below.
      if (!isUniqueViolation(error)) {
        throw error;
      }
    });
    // The same group sent twice reads back the first one. Somebody else's id reads as missing.
    const group = await this.get(userId, body.id).catch((error: unknown) => {
      throw error instanceof NotFoundException ? idTaken() : error;
    });
    const names = new Map(group.people.map((p) => [p.id, p.name]));
    const sent = [body.me, ...body.people];
    if (
      group.name !== body.name ||
      group.currency !== (body.currency ?? group.currency) ||
      names.size !== sent.length ||
      sent.some((p) => names.get(p.id) !== p.name)
    ) {
      throw savedDifferently();
    }
    return group;
  }

  get(userId: string, groupId: string): Promise<SplitGroupResponse> {
    return this.open(userId, groupId, async (open) => this.read(open), "read");
  }

  updateGroup(
    userId: string,
    groupId: string,
    body: UpdateSplitGroupRequest,
    expected: Date | undefined,
  ): Promise<SplitGroupResponse> {
    return this.open(userId, groupId, async (open) => {
      const { em, group } = open;
      assertVersion(group.updatedAt, expected);
      if (body.currency !== undefined && body.currency !== group.currency) {
        const used =
          (await em.getRepository(SplitCost).exists({ where: { groupId } })) ||
          (await em.getRepository(SplitPayment).exists({ where: { groupId } }));
        if (used) {
          throw conflict("The currency can change only before the first cost.");
        }
        group.currency = body.currency;
      }
      group.name = body.name ?? group.name;
      group.updatedAt = versionAfter(group.updatedAt);
      return this.read(open);
    });
  }

  /**
   * The caller leaves. Their name stays, as the group typed or chose it, and they are left out of
   * new costs. The last person with an account to leave takes the group with them, since nobody
   * could open it again, but only when they were told so.
   */
  leave(
    userId: string,
    groupId: string,
    body: LeaveSplitGroupRequest,
  ): Promise<LeaveSplitGroupResponse> {
    return this.open(userId, groupId, async (open) => {
      const { em, group, people, me } = open;
      if (people.some((p) => p.memberUserId !== null && p.id !== me.id)) {
        me.memberUserId = null;
        me.hasLeft = true;
        me.updatedAt = versionAfter(me.updatedAt);
        await em.getRepository(SplitPerson).save(me);
        await this.record(open, { kind: "personLeft", personId: me.id });
        return { groupDeleted: false };
      }
      if (!body.deletesGroup) {
        throw conflict(
          "You are the last person here with a Flump account. Leaving deletes the group.",
        );
      }
      await em.getRepository(SplitGroup).delete({ id: group.id });
      return { groupDeleted: true };
    });
  }

  activity(userId: string, groupId: string): Promise<SplitActivityResponse> {
    return this.open(
      userId,
      groupId,
      async ({ em }) => {
        const rows = await em.getRepository(SplitActivity).find({
          where: { groupId },
          order: { createdAt: "DESC", id: "ASC" },
          take: SPLIT_ACTIVITY_LIMIT,
        });
        const costIds = [...new Set(rows.flatMap((r) => r.costId ?? []))];
        const costs = await em.getRepository(SplitCost).find({ where: { id: In(costIds) } });
        // Only the newest line about a deleted cost can put it back.
        const restorable = new Set(costs.flatMap((c) => (c.deletedAt === null ? [] : c.id)));
        return {
          activity: rows.map((r) => ({
            id: r.id,
            kind: r.kind,
            by: r.byId,
            costId: r.costId,
            personId: r.personId,
            what: r.what,
            amount: r.amount,
            changed: r.changed,
            canRestore: r.costId !== null && restorable.delete(r.costId),
            at: r.createdAt.toISOString(),
          })),
        };
      },
      "read",
    );
  }

  addPerson(
    userId: string,
    groupId: string,
    body: SplitPersonRequest,
  ): Promise<{ person: SplitPersonDto }> {
    return this.open(userId, groupId, async (open) => {
      const { em, people } = open;
      const existing = people.find((p) => p.id === body.id);
      if (existing) {
        if (existing.name !== body.name) {
          throw savedDifferently();
        }
        return { person: personDto(existing) };
      }
      if (people.length >= SPLIT_COSTS_LIMITS.people) {
        throw conflict(`A group can have up to ${SPLIT_COSTS_LIMITS.people} people.`);
      }
      const repo = em.getRepository(SplitPerson);
      const person = repo.create({ ...body, groupId, memberUserId: null });
      await repo.insert(person);
      await this.record(open, { kind: "personAdded", personId: person.id });
      return { person: personDto(await repo.findOneByOrFail({ id: person.id })) };
    });
  }

  updatePerson(
    userId: string,
    groupId: string,
    personId: string,
    body: UpdateSplitPersonRequest,
    expected: Date | undefined,
  ): Promise<{ person: SplitPersonDto }> {
    return this.open(userId, groupId, async ({ em, people, me }) => {
      const person = people.find((p) => p.id === personId);
      if (!person) {
        throw notFound("Person");
      }
      if (person.memberUserId !== null && person.id !== me.id) {
        throw conflict("They have their own Flump account, so only they can change this.");
      }
      if (person.name === null) {
        throw conflict("They deleted their Flump account, so this cannot be changed.");
      }
      assertVersion(person.updatedAt, expected);
      person.name = body.name ?? person.name;
      person.hasLeft = body.hasLeft ?? person.hasLeft;
      person.updatedAt = versionAfter(person.updatedAt);
      await em.getRepository(SplitPerson).save(person);
      return { person: personDto(person) };
    });
  }

  /** Takes out a name added by mistake. Someone in a cost stays, and can be marked as left. */
  removePerson(userId: string, groupId: string, personId: string): Promise<SplitRemovedResponse> {
    return this.open(userId, groupId, async ({ em, people }) => {
      const person = people.find((p) => p.id === personId);
      if (!person) {
        throw notFound("Person");
      }
      if (person.memberUserId !== null) {
        throw conflict("They have their own Flump account, so only they can leave the group.");
      }
      const used =
        (await em.getRepository(SplitCost).exists({ where: { paidById: personId } })) ||
        (await em.getRepository(SplitCostPart).exists({ where: { personId } })) ||
        (await em
          .getRepository(SplitPayment)
          .exists({ where: [{ fromId: personId }, { toId: personId }] }));
      if (used) {
        throw conflict("They are part of a cost or a payment, so they cannot be removed.");
      }
      await em.getRepository(SplitPerson).delete({ id: personId });
      return { id: personId };
    });
  }

  addCost(
    userId: string,
    groupId: string,
    { id, ...body }: AddSplitCostRequest,
  ): Promise<{ cost: SplitCostDto }> {
    return this.open(userId, groupId, async (open) => {
      const { em, me } = open;
      const repo = em.getRepository(SplitCost);
      const existing = await repo.findOne({ where: { id, groupId } });
      if (existing) {
        const saved = await this.partsOf(em, id);
        const { fields, parts } = readCost(open, id, body);
        // Deleted since it was saved: never "added" when it is not there.
        if (existing.deletedAt || costChanges(existing, saved, fields, parts).length > 0) {
          throw savedDifferently();
        }
        return { cost: costDto(existing, saved) };
      }
      if ((await repo.count({ where: { groupId } })) >= SPLIT_COSTS_LIMITS.costs) {
        throw conflict(
          `A group can have up to ${SPLIT_COSTS_LIMITS.costs.toLocaleString("en-GB")} costs. Start a new group to add more.`,
        );
      }
      const { fields, parts } = readCost(open, id, body);
      await repo.insert(repo.create({ id, groupId, addedById: me.id, ...fields }));
      await em.getRepository(SplitCostPart).insert(parts.map((p) => ({ costId: id, ...p })));
      const cost = await repo.findOneByOrFail({ id });
      await this.recordCost(open, "costAdded", cost);
      return { cost: costDto(cost, parts) };
    });
  }

  updateCost(
    userId: string,
    groupId: string,
    costId: string,
    body: UpdateSplitCostRequest,
    expected: Date | undefined,
  ): Promise<{ cost: SplitCostDto }> {
    return this.open(userId, groupId, async (open) => {
      const { em } = open;
      const cost = await em
        .getRepository(SplitCost)
        .findOne({ where: { id: costId, groupId, deletedAt: IsNull() } });
      if (!cost) {
        throw notFound("Cost");
      }
      assertVersion(cost.updatedAt, expected);
      const before = await this.partsOf(em, costId);
      const { fields, parts } = readCost(open, cost.id, body);
      const changed = costChanges(cost, before, fields, parts);
      if (changed.length === 0) {
        return { cost: costDto(cost, before) };
      }
      await this.recordCost(open, "costChanged", cost, changed);
      Object.assign(cost, fields, { updatedAt: versionAfter(cost.updatedAt) });
      await em.getRepository(SplitCost).save(cost);
      await em.getRepository(SplitCostPart).delete({ costId });
      await em.getRepository(SplitCostPart).insert(parts.map((p) => ({ costId, ...p })));
      return { cost: costDto(cost, parts) };
    });
  }

  /** Deleting twice is the same as once, so a phone that lost its signal can send it again. */
  deleteCost(userId: string, groupId: string, costId: string): Promise<SplitRemovedResponse> {
    return this.open(userId, groupId, async (open) => {
      await this.setDeleted(open, costId, true);
      return { id: costId };
    });
  }

  restoreCost(userId: string, groupId: string, costId: string): Promise<{ cost: SplitCostDto }> {
    return this.open(userId, groupId, async (open) => {
      const cost = await this.setDeleted(open, costId, false);
      return { cost: costDto(cost, await this.partsOf(open.em, costId)) };
    });
  }

  addPayment(
    userId: string,
    groupId: string,
    body: AddSplitPaymentRequest,
  ): Promise<{ payment: SplitPaymentDto }> {
    return this.open(userId, groupId, async (open) => {
      const { em, people } = open;
      const repo = em.getRepository(SplitPayment);
      const existing = await repo.findOne({ where: { id: body.id, groupId } });
      if (existing) {
        const { createdAt: _, ...saved } = paymentDto(existing);
        const { id, from, to, amount, date } = body;
        if (!isDeepStrictEqual(saved, { id, from, to, amount, date })) {
          throw savedDifferently();
        }
        return { payment: paymentDto(existing) };
      }
      const known = new Set(people.map((p) => p.id));
      if (!known.has(body.from) || !known.has(body.to)) {
        throw badRequest("Both people must be in the group.");
      }
      if ((await repo.count({ where: { groupId } })) >= SPLIT_COSTS_LIMITS.payments) {
        throw conflict(
          `A group can have up to ${SPLIT_COSTS_LIMITS.payments.toLocaleString("en-GB")} payments. Start a new group to add more.`,
        );
      }
      await repo.insert({
        id: body.id,
        groupId,
        fromId: body.from,
        toId: body.to,
        amount: body.amount,
        paidOn: body.date,
      });
      await this.record(open, { kind: "paymentAdded", amount: body.amount });
      return { payment: paymentDto(await repo.findOneByOrFail({ id: body.id })) };
    });
  }

  deletePayment(userId: string, groupId: string, paymentId: string): Promise<SplitRemovedResponse> {
    return this.open(userId, groupId, async (open) => {
      const repo = open.em.getRepository(SplitPayment);
      const payment = await repo.findOne({ where: { id: paymentId, groupId } });
      if (!payment) {
        throw notFound("Payment");
      }
      await repo.delete({ id: paymentId });
      await this.record(open, { kind: "paymentDeleted", amount: payment.amount });
      return { id: paymentId };
    });
  }

  /**
   * Opens a group for one of its people and holds its lock while `work` runs: `write` one at a
   * time, `read` alongside other reads, so a read never sees half a change. Someone outside the
   * group is refused before any lock is taken.
   */
  private open<T>(
    userId: string,
    groupId: string,
    work: (open: OpenGroup) => Promise<T>,
    mode: "read" | "write" = "write",
  ): Promise<T> {
    return this.unlessIdTaken(() =>
      this.dataSource.transaction(async (em) => {
        const peopleRepo = em.getRepository(SplitPerson);
        if (!(await peopleRepo.exists({ where: { groupId, memberUserId: userId } }))) {
          throw notFound("Group");
        }
        const group = await em.getRepository(SplitGroup).findOne({
          where: { id: groupId },
          lock: { mode: mode === "write" ? "pessimistic_write" : "pessimistic_read" },
        });
        // Read under the lock: the caller may have left on another device a moment ago.
        const people = await peopleRepo.find({
          where: { groupId },
          order: { createdAt: "ASC", id: "ASC" },
        });
        const me = people.find((p) => p.memberUserId === userId);
        if (!group || !me) {
          throw notFound("Group");
        }
        if (mode === "read") {
          return work({ em, group, people, me });
        }
        group.lastUsedAt = versionAfter(group.lastUsedAt);
        const result = await work({ em, group, people, me });
        // A group the caller has just deleted has nothing to save.
        if (await em.getRepository(SplitGroup).exists({ where: { id: groupId } })) {
          await em.getRepository(SplitGroup).save(group);
        }
        return result;
      }),
    );
  }

  /** An id the app made that belongs to something else is a 409, never a database error. */
  private async unlessIdTaken<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      throw isUniqueViolation(error) ? idTaken() : error;
    }
  }

  private async read({ em, group, people, me }: OpenGroup): Promise<SplitGroupResponse> {
    const groupId = group.id;
    const costs = await em.getRepository(SplitCost).find({
      where: { groupId, deletedAt: IsNull() },
      order: { spentOn: "DESC", createdAt: "DESC", id: "ASC" },
    });
    const payments = await em.getRepository(SplitPayment).find({
      where: { groupId },
      order: { paidOn: "DESC", createdAt: "DESC", id: "ASC" },
    });
    const parts = await em
      .getRepository(SplitCostPart)
      .createQueryBuilder("part")
      .innerJoin(SplitCost, "cost", "cost.id = part.costId")
      .where("cost.groupId = :groupId AND cost.deletedAt IS NULL", { groupId })
      .orderBy("part.personId")
      .getMany();
    const byCost = new Map<string, Array<SplitCostPart>>();
    for (const part of parts) {
      const list = byCost.get(part.costId) ?? [];
      list.push(part);
      byCost.set(part.costId, list);
    }
    return {
      id: group.id,
      name: group.name,
      currency: group.currency,
      you: me.id,
      people: people.map(personDto),
      costs: costs.map((c) => costDto(c, byCost.get(c.id) ?? [])),
      payments: payments.map(paymentDto),
      createdAt: group.createdAt.toISOString(),
      updatedAt: group.updatedAt.toISOString(),
    };
  }

  private partsOf(em: EntityManager, costId: string): Promise<Array<SplitCostPart>> {
    return em.getRepository(SplitCostPart).find({ where: { costId }, order: { personId: "ASC" } });
  }

  private async setDeleted(open: OpenGroup, costId: string, deleted: boolean): Promise<SplitCost> {
    const repo = open.em.getRepository(SplitCost);
    const cost = await repo.findOne({ where: { id: costId, groupId: open.group.id } });
    if (!cost) {
      throw notFound("Cost");
    }
    if ((cost.deletedAt !== null) === deleted) {
      return cost;
    }
    cost.deletedAt = deleted ? new Date() : null;
    cost.updatedAt = versionAfter(cost.updatedAt);
    await repo.save(cost);
    await this.recordCost(open, deleted ? "costDeleted" : "costRestored", cost);
    return cost;
  }

  /** A line about a cost, with what it was before the change. */
  private recordCost(
    open: OpenGroup,
    kind: SplitActivity["kind"],
    cost: SplitCost,
    changed: Array<SplitCostChange> = [],
  ): Promise<void> {
    const { id: costId, what, amount } = cost;
    return this.record(open, { kind, costId, what, amount, changed });
  }

  private async record(
    { em, group, me }: OpenGroup,
    line: Pick<SplitActivity, "kind"> & Partial<SplitActivity>,
  ): Promise<void> {
    const repo = em.getRepository(SplitActivity);
    // The group's own time for this change, taken under its lock, so the list is in the right order.
    const createdAt = group.lastUsedAt;
    await repo.insert(repo.create({ groupId: group.id, byId: me.id, createdAt, ...line }));
  }
}

/** Refuses an edit made from an older version than the one saved (412), when the app sent one. */
function assertVersion(current: Date, expected: Date | undefined): void {
  if (expected !== undefined && current.getTime() !== expected.getTime()) {
    throw preconditionFailed();
  }
}
