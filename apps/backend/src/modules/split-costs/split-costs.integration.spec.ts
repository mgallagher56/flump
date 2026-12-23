import "reflect-metadata";
import { randomUUID } from "node:crypto";
import {
  DEFAULT_ENABLED_PAGES,
  NAME_CIPHERTEXT_PATTERN,
  SPLIT_COSTS_LIMITS,
} from "@flump/api-contract";
import type { AddSplitCostRequest, SplitGroupResponse } from "@flump/api-contract";
import { groupBalances, settleUp } from "@flump/finance-engine/split-costs";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { cliDataSourceOptions } from "../../data-source.options";
import { UserProfile } from "../../entities/user-profile.entity";
import {
  AddSplitCosts1798430000000,
  SPLIT_COSTS_DOWN_REFUSAL,
} from "../../migrations/AddSplitCosts1798430000000";
import { AddSplitLinks1798475300000 } from "../../migrations/AddSplitLinks1798475300000";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { must } from "../../testing/must";
import { forgetSplitCosts } from "../privacy/split-costs-leave";
import { splitCostsNotes } from "../privacy/split-costs-notes";
import { SplitCostsService } from "./split-costs.service";

// Group expenses against real Postgres. Same throwaway-database rules as
// migrations.integration.spec.ts (this suite DROPs the public schema):
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/flump_test \
//     bunx vp test run src/modules/split-costs
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const SAM = `sam_${randomUUID()}`;
const PRIYA = `priya_${randomUUID()}`;
const STRANGER = `stranger_${randomUUID()}`;

const cost = (
  paidBy: string,
  amount: number,
  people: Array<string>,
  more: Partial<AddSplitCostRequest> = {},
): AddSplitCostRequest => ({
  id: randomUUID(),
  what: "Dinner",
  amount,
  paidBy,
  date: "2026-12-20",
  method: "equal",
  people: people.map((personId) => ({ personId })),
  ...more,
});
const balancesOf = (group: SplitGroupResponse) =>
  groupBalances(
    group.people.map((p) => p.id),
    group.costs,
    group.payments,
  );
const version = (iso: string) => new Date(iso);

describe.skipIf(resolveDbTestMode(process.env) === "skip")("split costs (real Postgres)", () => {
  let ds: DataSource;
  let service: SplitCostsService;

  beforeAll(async () => {
    assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
    ds = new DataSource({
      ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL }),
      migrations: await discoverMigrations(),
      synchronize: false,
      migrationsRun: false,
    });
    await ds.initialize();
    await ds.query("DROP SCHEMA public CASCADE");
    await ds.query("CREATE SCHEMA public");
    await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await ds.runMigrations();
    service = new SplitCostsService(ds);
  });

  beforeEach(async () => {
    vi.unstubAllEnvs();
    await ds.query(`DELETE FROM "split_groups"`);
    await ds.query(`DELETE FROM "user_profiles"`);
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    if (ds?.isInitialized) {
      await ds.destroy();
    }
  });

  const forget = (userId: string) => ds.transaction((m) => forgetSplitCosts(m, userId));

  /** Sam's group "Lisbon" with Priya, Tom and Jo, added by name. */
  const lisbon = async () => {
    const id = randomUUID();
    const [sam, priya, tom, jo] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    const group = await service.create(SAM, {
      id,
      name: "Lisbon",
      me: { id: sam, name: "Sam" },
      people: [
        { id: priya, name: "Priya" },
        { id: tom, name: "Tom" },
        { id: jo, name: "Jo" },
      ],
    });
    return { id, sam, priya, tom, jo, group };
  };
  const linkOf = async (groupId: string) => {
    const { link } = await service.turnOnLink(SAM, groupId);
    return must(link, "link").token;
  };
  /** A guest looks at the group while Group expenses is open to these people. */
  const look = (token: string, openTo = [SAM, PRIYA]) =>
    service.openLink(token, async (userId) => openTo.includes(userId));
  /** Open, once the database has been asked, as it is when the server has not looked lately. */
  const openAfterRead = async () => {
    await ds.query("SELECT 1");
    return true;
  };
  /** Priya joins with her own account, without the group's link. */
  const joinPriya = (personId: string) =>
    ds.query(
      `UPDATE "split_people" SET "member_user_id" = $1, "joined_at" = now() WHERE "id" = $2`,
      [PRIYA, personId],
    );
  describe("a group", () => {
    it("starts with the caller and the people they typed, in that order", async () => {
      const { group, sam, priya, tom, jo } = await lisbon();
      expect(group).toMatchObject({ name: "Lisbon", currency: "GBP", you: sam });
      expect(group.people.map((p) => [p.id, p.name, p.hasFlump, p.hasLeft])).toEqual([
        [sam, "Sam", true, false],
        [priya, "Priya", false, false],
        [tom, "Tom", false, false],
        [jo, "Jo", false, false],
      ]);
      expect(group.costs).toEqual([]);
      expect(JSON.stringify(group)).not.toContain(SAM);
    });

    it("uses the caller's own currency unless they choose one", async () => {
      await ds.getRepository(UserProfile).save({ userId: SAM, currency: "EUR" });
      const body = { name: "A", me: { id: randomUUID(), name: "Sam" }, people: [] };
      expect((await service.create(SAM, { ...body, id: randomUUID() })).currency).toBe("EUR");
      const chosen = { ...body, id: randomUUID(), me: { id: randomUUID(), name: "Sam" } };
      expect((await service.create(SAM, { ...chosen, currency: "USD" })).currency).toBe("USD");
    });

    it("sent twice makes one group, and somebody else's id is refused", async () => {
      const body = {
        id: randomUUID(),
        name: "Flat",
        me: { id: randomUUID(), name: "Sam" },
        people: [],
      };
      const first = await service.create(SAM, body);
      expect(await service.create(SAM, body)).toEqual(first);
      // Corrected after a lost answer: never answered as saved with the correction missing.
      const corrected = [
        { ...body, name: "Other" },
        { ...body, currency: "USD" },
        { ...body, me: { ...body.me, name: "Samuel" } },
        { ...body, people: [{ id: randomUUID(), name: "Priya" }] },
      ];
      for (const other of corrected) {
        await expect(service.create(SAM, other)).rejects.toMatchObject({ status: 409 });
      }
      expect(await service.get(SAM, body.id)).toEqual(first);
      await expect(
        service.create(STRANGER, { ...body, me: { id: randomUUID(), name: "Eve" } }),
      ).rejects.toMatchObject({ status: 409 });
      // A new group cannot take over a person of another group either.
      await expect(service.create(STRANGER, { ...body, id: randomUUID() })).rejects.toMatchObject({
        status: 409,
      });
      expect((await service.list(STRANGER)).groups).toEqual([]);
    });

    it("sent twice at once, as a double tap does, answers both with the one group", async () => {
      const body = {
        id: randomUUID(),
        name: "Flat",
        me: { id: randomUUID(), name: "Sam" },
        people: [{ id: randomUUID(), name: "Priya" }],
      };
      const [first, second, third] = await Promise.all([
        service.create(SAM, body),
        service.create(SAM, body),
        service.create(SAM, body),
      ]);
      expect(second).toEqual(first);
      expect(third).toEqual(first);
      expect(first.people).toHaveLength(2);
      expect((await service.list(SAM)).groups).toHaveLength(1);
    });

    it("is refused past the ceiling, which is the same for everyone", async () => {
      await ds.query(
        `WITH g AS (
           INSERT INTO "split_groups" ("id", "name", "currency")
           SELECT gen_random_uuid(), 'G', 'GBP' FROM generate_series(1, $2::int) RETURNING "id"
         )
         INSERT INTO "split_people" ("id", "group_id", "member_user_id", "name")
         SELECT gen_random_uuid(), "id", $1, 'Sam' FROM g`,
        [SAM, SPLIT_COSTS_LIMITS.groups],
      );
      await expect(lisbon()).rejects.toMatchObject({ status: 409 });
    });

    it("can be renamed, and changes currency only before the first cost", async () => {
      const { id, sam, group } = await lisbon();
      const renamed = await service.updateGroup(
        SAM,
        id,
        { name: "Porto", currency: "EUR" },
        version(group.updatedAt),
      );
      expect(renamed).toMatchObject({ name: "Porto", currency: "EUR" });
      // The version Sam's other device still holds is out of date.
      await expect(
        service.updateGroup(SAM, id, { name: "Faro" }, version(group.updatedAt)),
      ).rejects.toMatchObject({ status: 412 });
      await service.addCost(SAM, id, cost(sam, 10, [sam]));
      await expect(
        service.updateGroup(SAM, id, { currency: "GBP" }, undefined),
      ).rejects.toMatchObject({ status: 409 });
      expect(
        await service.updateGroup(SAM, id, { name: "Faro", currency: "EUR" }, undefined),
      ).toMatchObject({ name: "Faro" });
    });
  });

  describe("who may see it", () => {
    it("answers anyone outside the group as if it did not exist, on every route", async () => {
      const { id, sam, priya } = await lisbon();
      const { cost: dinner } = await service.addCost(SAM, id, cost(sam, 10, [sam, priya]));
      const payment = { id: randomUUID(), from: priya, to: sam, amount: 5, date: "2026-12-21" };
      await service.addPayment(SAM, id, payment);
      const before = await service.get(SAM, id);
      const { id: costId, ...body } = cost(sam, 99, [sam]);
      const tries: Array<() => Promise<object>> = [
        () => service.get(STRANGER, id),
        () => service.updateGroup(STRANGER, id, { name: "Mine" }, undefined),
        () => service.leave(STRANGER, id, { deletesGroup: true }),
        () => service.activity(STRANGER, id),
        () => service.addPerson(STRANGER, id, { id: randomUUID(), name: "Eve" }),
        () => service.updatePerson(STRANGER, id, priya, { name: "Eve" }, undefined),
        () => service.removePerson(STRANGER, id, priya),
        () => service.addCost(STRANGER, id, { id: costId, ...body }),
        () => service.updateCost(STRANGER, id, dinner.id, body, undefined),
        () => service.deleteCost(STRANGER, id, dinner.id),
        () => service.restoreCost(STRANGER, id, dinner.id),
        () => service.addPayment(STRANGER, id, { ...payment, id: randomUUID() }),
        () => service.deletePayment(STRANGER, id, payment.id),
      ];
      for (const attempt of tries) {
        await expect(attempt()).rejects.toMatchObject({ status: 404 });
      }
      expect(await service.get(SAM, id)).toEqual(before);
      expect((await service.list(STRANGER)).groups).toEqual([]);
    });

    it("never reaches a cost, person or payment of another group through one's own", async () => {
      const theirs = await lisbon();
      const { cost: dinner } = await service.addCost(
        SAM,
        theirs.id,
        cost(theirs.sam, 10, [theirs.sam]),
      );
      const paid = {
        id: randomUUID(),
        from: theirs.tom,
        to: theirs.sam,
        amount: 5,
        date: "2026-12-21",
      };
      await service.addPayment(SAM, theirs.id, paid);
      const own = randomUUID();
      const eve = randomUUID();
      await service.create(STRANGER, {
        id: own,
        name: "Own",
        me: { id: eve, name: "Eve" },
        people: [],
      });
      const { id: _, ...body } = cost(eve, 1, [eve]);
      const refused: Array<[number, () => Promise<object>]> = [
        [404, () => service.updateCost(STRANGER, own, dinner.id, body, undefined)],
        [404, () => service.deleteCost(STRANGER, own, dinner.id)],
        [404, () => service.restoreCost(STRANGER, own, dinner.id)],
        [404, () => service.deletePayment(STRANGER, own, paid.id)],
        [404, () => service.updatePerson(STRANGER, own, theirs.tom, { name: "X" }, undefined)],
        [404, () => service.removePerson(STRANGER, own, theirs.jo)],
        [409, () => service.addCost(STRANGER, own, { ...cost(eve, 1, [eve]), id: dinner.id })],
        [400, () => service.addCost(STRANGER, own, cost(theirs.sam, 1, [eve]))],
        [400, () => service.addCost(STRANGER, own, cost(eve, 1, [eve, theirs.sam]))],
        [400, () => service.addPayment(STRANGER, own, { ...paid, id: randomUUID(), from: eve })],
      ];
      for (const [status, attempt] of refused) {
        await expect(attempt()).rejects.toMatchObject({ status });
      }
      expect((await service.get(SAM, theirs.id)).costs).toHaveLength(1);
    });
  });

  describe("costs", () => {
    it("the worked trip: parts, balances and settling up are right to the penny", async () => {
      const { id, sam, priya, tom, jo } = await lisbon();
      const all = [sam, priya, tom, jo];
      // Sam's flat: 480 / 4 = 120.00 each.
      await service.addCost(SAM, id, cost(sam, 480, all, { what: "Flat" }));
      // Priya's dinner, not for Jo: 90 / 3 = 30.00 each.
      await service.addCost(SAM, id, cost(priya, 90, [sam, priya, tom]));
      const group = await service.get(SAM, id);
      const by = new Map(balancesOf(group).map((b) => [b.personId, b]));
      // Sam: paid 480, cost 150, owed 330. Priya: 90 - 150 = -60. Tom: -150. Jo: -120.
      expect(all.map((p) => by.get(p)?.balance)).toEqual([330, -60, -150, -120]);
      expect(by.get(sam)?.cost).toBe(150);
      expect((await service.list(SAM)).groups).toEqual([
        expect.objectContaining({
          id,
          peopleCount: 4,
          costCount: 2,
          yourCost: 150,
          yourBalance: 330,
          allSettled: false,
        }),
      ]);
      // Paying each suggested amount brings everyone to zero.
      for (const p of settleUp(balancesOf(group))) {
        await service.addPayment(SAM, id, { id: randomUUID(), date: "2026-12-22", ...p });
      }
      expect((await service.list(SAM)).groups[0]).toMatchObject({
        yourCost: 150,
        yourBalance: 0,
        allSettled: true,
      });
    });

    it("the list's figures match the engine's for uneven splits, payments and a deleted cost", async () => {
      const { id, sam, priya, tom, jo } = await lisbon();
      await service.addCost(SAM, id, cost(sam, 10, [sam, priya, tom]));
      await service.addCost(
        SAM,
        id,
        cost(tom, 100, [], {
          method: "shares",
          people: [
            { personId: sam, shares: 2 },
            { personId: jo, shares: 1 },
          ],
        }),
      );
      await service.addCost(
        SAM,
        id,
        cost(jo, 25.5, [], {
          method: "exact",
          people: [
            { personId: sam, amount: 5.25 },
            { personId: jo, amount: 20.25 },
          ],
        }),
      );
      const { cost: gone } = await service.addCost(SAM, id, cost(sam, 70, [sam, jo]));
      await service.deleteCost(SAM, id, gone.id);
      await service.addPayment(SAM, id, {
        id: randomUUID(),
        from: sam,
        to: tom,
        amount: 7.77,
        date: "2026-12-21",
      });
      await service.addPayment(SAM, id, {
        id: randomUUID(),
        from: jo,
        to: sam,
        amount: 1.01,
        date: "2026-12-21",
      });
      const group = await service.get(SAM, id);
      const mine = balancesOf(group).find((b) => b.personId === sam);
      const [line] = (await service.list(SAM)).groups;
      expect(line).toMatchObject({
        costCount: 3,
        yourCost: mine?.cost,
        yourBalance: mine?.balance,
      });
      // By hand: Sam's part of the shares cost is 2/3 of 100 and of the exact cost 5.25.
      expect(line?.yourCost).toBeGreaterThanOrEqual(3.33 + 66.66 + 5.25);
      expect(line?.yourCost).toBeLessThanOrEqual(3.34 + 66.67 + 5.25);
      const sum = balancesOf(group).reduce((t, b) => t + Math.round(b.balance * 100), 0);
      expect(sum).toBe(0);
    });

    it("sent twice is added once", async () => {
      const { id, sam, priya } = await lisbon();
      const dinner = cost(sam, 10, [sam, priya]);
      const [first, second] = await Promise.all([
        service.addCost(SAM, id, dinner),
        service.addCost(SAM, id, dinner),
      ]);
      expect(second).toEqual(first);
      expect((await service.get(SAM, id)).costs).toHaveLength(1);
      expect((await service.activity(SAM, id)).activity).toHaveLength(1);
      // Corrected after a lost answer: refused, so the app can say so and change the saved one.
      const corrected = [{ amount: 12 }, { what: "Lunch" }, { people: [{ personId: sam }] }];
      for (const change of corrected) {
        await expect(service.addCost(SAM, id, { ...dinner, ...change })).rejects.toMatchObject({
          status: 409,
        });
      }
      expect((await service.get(SAM, id)).costs).toEqual([first.cost]);
      await service.deleteCost(SAM, id, dinner.id);
      await expect(service.addCost(SAM, id, dinner)).rejects.toMatchObject({ status: 409 });
    });

    it("keeps what was paid in another currency, and checks the rate", async () => {
      const { id, sam, priya } = await lisbon();
      // 58.00 EUR at 1.16 EUR to the pound is 50.00.
      const original = { amount: 58, currency: "EUR", rate: 1.16 };
      const { cost: saved } = await service.addCost(
        SAM,
        id,
        cost(sam, 50, [sam, priya], { original }),
      );
      expect(saved).toMatchObject({ amount: 50, original });
      // What the bank charged, with no rate, is taken as typed.
      const typed = { amount: 58, currency: "EUR", rate: null };
      expect(
        (await service.addCost(SAM, id, cost(sam, 51.2, [sam], { original: typed }))).cost.original,
      ).toEqual(typed);
      await expect(
        service.addCost(SAM, id, cost(sam, 50.01, [sam], { original })),
      ).rejects.toMatchObject({ status: 400 });
      await expect(
        service.addCost(SAM, id, cost(sam, 58, [sam], { original: { ...typed, currency: "GBP" } })),
      ).rejects.toMatchObject({ status: 400 });
    });

    it("refuses parts that do not add up", async () => {
      const { id, sam, priya } = await lisbon();
      const people = [
        { personId: sam, amount: 6 },
        { personId: priya, amount: 3.99 },
      ];
      await expect(
        service.addCost(SAM, id, cost(sam, 10, [], { method: "exact", people })),
      ).rejects.toMatchObject({ status: 400 });
      expect((await service.get(SAM, id)).costs).toEqual([]);
    });

    it("an edit replaces the whole cost, says what it was, and refuses an older version", async () => {
      const { id, sam, priya, tom } = await lisbon();
      const { cost: added } = await service.addCost(SAM, id, cost(sam, 30, [sam, priya, tom]));
      const { id: _, ...edit } = cost(priya, 40, [sam, priya], {
        what: "Late dinner",
        date: "2026-12-19",
      });
      const { cost: saved } = await service.updateCost(
        SAM,
        id,
        added.id,
        edit,
        version(added.updatedAt),
      );
      // The apps tell a cost nobody has touched since it was added by its two times being the same.
      expect(added.updatedAt).toBe(added.createdAt);
      expect(saved.updatedAt).not.toBe(saved.createdAt);
      expect(saved).toMatchObject({
        what: "Late dinner",
        amount: 40,
        paidBy: priya,
        date: "2026-12-19",
      });
      expect(saved.parts.map((p) => p.amount)).toEqual([20, 20]);
      expect((await service.get(SAM, id)).costs).toEqual([saved]);
      await expect(
        service.updateCost(SAM, id, added.id, { ...edit, amount: 50 }, version(added.updatedAt)),
      ).rejects.toMatchObject({ status: 412 });
      expect((await service.activity(SAM, id)).activity[0]).toMatchObject({
        kind: "costChanged",
        by: sam,
        what: "Dinner",
        amount: 30,
        changed: ["what", "amount", "paidBy", "date", "split"],
      });
    });

    it("names only what really changed, and an edit that changes nothing adds no line", async () => {
      const { id, sam, priya } = await lisbon();
      const first = cost(sam, 30, [sam, priya]);
      const { cost: added } = await service.addCost(SAM, id, first);
      const { id: costId, ...same } = first;
      expect((await service.updateCost(SAM, id, costId, same, undefined)).cost).toEqual(added);
      await service.updateCost(SAM, id, costId, { ...same, amount: 32 }, undefined);
      await service.updateCost(
        SAM,
        id,
        costId,
        {
          ...same,
          amount: 32,
          method: "exact",
          people: [
            { personId: sam, amount: 12 },
            { personId: priya, amount: 20 },
          ],
        },
        undefined,
      );
      const lines = (await service.activity(SAM, id)).activity;
      expect(lines.map((l) => [l.kind, l.changed])).toEqual([
        ["costChanged", ["split"]],
        ["costChanged", ["amount"]],
        ["costAdded", []],
      ]);
    });

    it("deleted costs leave the sums and can be put back once", async () => {
      const { id, sam, priya } = await lisbon();
      const { cost: added } = await service.addCost(SAM, id, cost(sam, 30, [sam, priya]));
      await service.deleteCost(SAM, id, added.id);
      await service.deleteCost(SAM, id, added.id);
      expect((await service.get(SAM, id)).costs).toEqual([]);
      const { id: _, ...edit } = cost(sam, 31, [sam]);
      await expect(service.updateCost(SAM, id, added.id, edit, undefined)).rejects.toMatchObject({
        status: 404,
      });
      const deleted = (await service.activity(SAM, id)).activity;
      expect(deleted.map((l) => [l.kind, l.canRestore])).toEqual([
        ["costDeleted", true],
        ["costAdded", false],
      ]);
      const { cost: back } = await service.restoreCost(SAM, id, added.id);
      expect(back).toMatchObject({ amount: 30, parts: added.parts });
      expect((await service.activity(SAM, id)).activity.map((l) => [l.kind, l.canRestore])).toEqual(
        [
          ["costRestored", false],
          ["costDeleted", false],
          ["costAdded", false],
        ],
      );
    });

    it("stops at the ceiling", async () => {
      const { id, sam } = await lisbon();
      await ds.query(
        `INSERT INTO "split_costs" ("id", "group_id", "what", "amount", "paid_by_id", "spent_on", "method")
         SELECT gen_random_uuid(), $1, 'X', 1, $2, '2026-12-01', 'equal' FROM generate_series(1, $3::int)`,
        [id, sam, SPLIT_COSTS_LIMITS.costs - 1],
      );
      await service.addCost(SAM, id, cost(sam, 1, [sam]));
      await expect(service.addCost(SAM, id, cost(sam, 1, [sam]))).rejects.toMatchObject({
        status: 409,
      });
    });
  });

  describe("payments", () => {
    it("are added once, can be taken back, and both show in the activity", async () => {
      const { id, sam, tom } = await lisbon();
      const payment = { id: randomUUID(), from: tom, to: sam, amount: 12.5, date: "2026-12-21" };
      const first = await service.addPayment(SAM, id, payment);
      expect(await service.addPayment(SAM, id, payment)).toEqual(first);
      await expect(
        service.addPayment(SAM, id, { ...payment, amount: payment.amount + 1 }),
      ).rejects.toMatchObject({ status: 409 });
      expect(first.payment).toMatchObject(payment);
      expect(balancesOf(await service.get(SAM, id)).map((b) => b.balance)).toEqual([
        -12.5, 0, 12.5, 0,
      ]);
      await service.deletePayment(SAM, id, payment.id);
      expect((await service.get(SAM, id)).payments).toEqual([]);
      await expect(service.deletePayment(SAM, id, payment.id)).rejects.toMatchObject({
        status: 404,
      });
      expect((await service.activity(SAM, id)).activity.map((l) => [l.kind, l.amount])).toEqual([
        ["paymentDeleted", 12.5],
        ["paymentAdded", 12.5],
      ]);
    });
  });

  describe("people", () => {
    it("someone added later joins new costs only, and the ceiling holds", async () => {
      const { id, sam } = await lisbon();
      const { cost: before } = await service.addCost(SAM, id, cost(sam, 30, [sam]));
      const late = { id: randomUUID(), name: "Ali" };
      const added = await service.addPerson(SAM, id, late);
      expect(added.person).toMatchObject({ ...late, hasFlump: false, hasLeft: false });
      expect(await service.addPerson(SAM, id, late)).toEqual(added);
      await expect(service.addPerson(SAM, id, { ...late, name: "Eve" })).rejects.toMatchObject({
        status: 409,
      });
      const group = await service.get(SAM, id);
      expect(group.people.at(-1)?.id).toBe(late.id);
      expect(group.costs).toEqual([before]);
      for (let n = group.people.length; n < SPLIT_COSTS_LIMITS.people; n += 1) {
        await service.addPerson(SAM, id, { id: randomUUID(), name: `P${n}` });
      }
      await expect(
        service.addPerson(SAM, id, { id: randomUUID(), name: "One more" }),
      ).rejects.toMatchObject({ status: 409 });
    });

    it("a name can be put right or taken out until it is part of a cost or payment", async () => {
      const { id, sam, priya, tom, jo } = await lisbon();
      const renamed = await service.updatePerson(
        SAM,
        id,
        tom,
        { name: "Thomas", hasLeft: true },
        undefined,
      );
      expect(renamed.person).toMatchObject({ name: "Thomas", hasLeft: true });
      await service.addCost(SAM, id, cost(sam, 30, [sam, tom]));
      await service.addPayment(SAM, id, {
        id: randomUUID(),
        from: priya,
        to: sam,
        amount: 1,
        date: "2026-12-21",
      });
      for (const person of [tom, priya]) {
        await expect(service.removePerson(SAM, id, person)).rejects.toMatchObject({ status: 409 });
      }
      expect(await service.removePerson(SAM, id, jo)).toEqual({ id: jo });
      expect((await service.get(SAM, id)).people.map((p) => p.id)).toEqual([sam, priya, tom]);
    });

    it("nobody else can rename or remove someone with their own account", async () => {
      const { id, priya, sam } = await lisbon();
      await joinPriya(priya);
      await expect(
        service.updatePerson(SAM, id, priya, { name: "P" }, undefined),
      ).rejects.toMatchObject({ status: 409 });
      await expect(service.removePerson(SAM, id, priya)).rejects.toMatchObject({ status: 409 });
      await expect(service.removePerson(PRIYA, id, sam)).rejects.toMatchObject({ status: 409 });
      expect(
        (await service.updatePerson(PRIYA, id, priya, { name: "Pri" }, undefined)).person.name,
      ).toBe("Pri");
    });
  });

  describe("leaving", () => {
    it("the group carries on for the others, and the person who left cannot open it", async () => {
      const { id, sam, priya } = await lisbon();
      await joinPriya(priya);
      await service.addCost(SAM, id, cost(sam, 30, [sam, priya]));
      expect(await service.leave(SAM, id, { deletesGroup: false })).toEqual({
        groupDeleted: false,
      });
      await expect(service.get(SAM, id)).rejects.toMatchObject({ status: 404 });
      const group = await service.get(PRIYA, id);
      expect(group.people[0]).toMatchObject({ name: "Sam", hasFlump: false, hasLeft: true });
      expect(group.costs).toHaveLength(1);
      expect((await service.activity(PRIYA, id)).activity[0]).toMatchObject({
        kind: "personLeft",
        personId: sam,
      });
    });

    it("the last person with an account takes the group with them, only once told", async () => {
      const { id, sam, priya } = await lisbon();
      await service.addCost(SAM, id, cost(sam, 30, [sam, priya]));
      await service.addPayment(SAM, id, {
        id: randomUUID(),
        from: priya,
        to: sam,
        amount: 1,
        date: "2026-12-21",
      });
      await expect(service.leave(SAM, id, { deletesGroup: false })).rejects.toMatchObject({
        status: 409,
      });
      expect((await service.get(SAM, id)).costs).toHaveLength(1);
      expect(await service.leave(SAM, id, { deletesGroup: true })).toEqual({ groupDeleted: true });
      for (const table of [
        "split_groups",
        "split_people",
        "split_costs",
        "split_cost_parts",
        "split_payments",
        "split_activity",
      ]) {
        expect(await ds.query(`SELECT 1 FROM "${table}"`), table).toEqual([]);
      }
    });

    it("when the last two leave at once, nobody is told a lie and no group is left behind", async () => {
      for (let round = 0; round < 5; round += 1) {
        const { id, priya } = await lisbon();
        await joinPriya(priya);
        const left = await Promise.allSettled([
          service.leave(SAM, id, { deletesGroup: false }),
          service.leave(PRIYA, id, { deletesGroup: false }),
        ]);
        // One leaves. The other is now the last, was not told so, and is asked again.
        expect(left.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
      }
    });
  });

  describe("deleting a Flump account", () => {
    it("clears the person's name and link and leaves the others' sums alone", async () => {
      const { id, sam, priya } = await lisbon();
      await joinPriya(priya);
      await service.addCost(SAM, id, cost(sam, 30, [sam, priya]));
      const before = balancesOf(await service.get(PRIYA, id));
      expect(await forget(SAM)).toEqual({ groupsDeleted: 0, groupsLeft: 1 });
      const group = await service.get(PRIYA, id);
      expect(group.people[0]).toMatchObject({
        id: sam,
        name: null,
        hasFlump: false,
        hasLeft: true,
      });
      expect(balancesOf(group)).toEqual(before);
      // The name they had cannot be typed back in over the top.
      await expect(
        service.updatePerson(PRIYA, id, sam, { name: "Sam" }, undefined),
      ).rejects.toMatchObject({ status: 409 });
      expect(await forget(SAM)).toEqual({ groupsDeleted: 0, groupsLeft: 0 });
    });

    it("deletes a group nobody could open any more, and no other", async () => {
      const mine = await lisbon();
      const shared = await lisbon();
      await joinPriya(shared.priya);
      await service.addCost(SAM, mine.id, cost(mine.sam, 30, [mine.sam, mine.tom]));
      expect(await forget(SAM)).toEqual({ groupsDeleted: 1, groupsLeft: 1 });
      expect((await service.list(PRIYA)).groups.map((g) => g.id)).toEqual([shared.id]);
      expect(await ds.query(`SELECT "id" FROM "split_groups"`)).toEqual([{ id: shared.id }]);
    });

    it("two people deleting their accounts at once leave no group behind", async () => {
      for (let round = 0; round < 5; round += 1) {
        const { priya } = await lisbon();
        await joinPriya(priya);
        await Promise.all([forget(SAM), forget(PRIYA)]);
        expect(await ds.query(`SELECT "id" FROM "split_groups"`)).toEqual([]);
      }
    });
  });

  it("the data download names the person's own costs and payments, and nobody else", async () => {
    const { id, sam, priya, tom, jo } = await lisbon();
    await joinPriya(priya);
    await service.addCost(
      SAM,
      id,
      cost(sam, 30, [sam, priya], { what: "Flat", date: "2026-12-18" }),
    );
    await service.addCost(
      SAM,
      id,
      cost(priya, 50, [sam, priya], {
        what: "Tapas",
        date: "2026-12-19",
        original: { amount: 58, currency: "EUR", rate: 1.16 },
      }),
    );
    await service.addCost(SAM, id, cost(tom, 8, [tom, jo], { what: "Not Sam's" }));
    const { cost: gone } = await service.addCost(SAM, id, cost(sam, 4, [sam], { what: "Mistake" }));
    await service.deleteCost(SAM, id, gone.id);
    await service.addPayment(SAM, id, {
      id: randomUUID(),
      from: priya,
      to: sam,
      amount: 3,
      date: "2026-12-21",
    });
    await service.addPayment(SAM, id, {
      id: randomUUID(),
      from: sam,
      to: tom,
      amount: 2,
      date: "2026-12-22",
    });
    // The day Sam came in, which is not the day the name was added.
    await ds.query(
      `UPDATE "split_people" SET "joined_at" = '2027-01-05T12:00:00Z' WHERE "id" = $1`,
      [sam],
    );
    const notes = await splitCostsNotes(ds.manager, SAM);
    expect(notes).toEqual([
      `Group expenses: you are "Sam" in the group "Lisbon", which you have been in since 2027-01-05.`,
      `Group expenses, "Lisbon", 2026-12-18: "Flat", 30.00 GBP, paid by you. Your part was 15.00 GBP.`,
      `Group expenses, "Lisbon", 2026-12-19: "Tapas", 50.00 GBP (58.00 EUR), paid by someone else. Your part was 25.00 GBP.`,
      `Group expenses, "Lisbon", 2026-12-20: "Mistake", 4.00 GBP, paid by you. Your part was 4.00 GBP. This cost was deleted.`,
      `Group expenses, "Lisbon", 2026-12-21: someone else in the group paid you 3.00 GBP.`,
      `Group expenses, "Lisbon", 2026-12-22: you paid 2.00 GBP to someone else in the group.`,
    ]);
    expect(await splitCostsNotes(ds.manager, STRANGER)).toEqual([]);
  });

  it("stores names and descriptions encrypted when name encryption is on, and reads them back", async () => {
    vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
    vi.stubEnv("NAME_ENCRYPTION_KEY", "k".repeat(40));
    const { id, sam, priya } = await lisbon();
    const { cost: added } = await service.addCost(SAM, id, cost(sam, 30, [sam, priya]));
    const { id: _, ...edit } = cost(sam, 31, [sam, priya], { what: "Lunch" });
    expect((await service.updateCost(SAM, id, added.id, edit, undefined)).cost.what).toBe("Lunch");
    await service.updatePerson(SAM, id, priya, { name: "Pri" }, undefined);
    await service.updateGroup(SAM, id, { name: "Porto" }, undefined);
    const stored: Array<{ value: string }> = await ds.query(
      `SELECT "name" AS "value" FROM "split_groups" UNION ALL SELECT "name" FROM "split_people"
       UNION ALL SELECT "what" FROM "split_costs" UNION ALL SELECT "what" FROM "split_activity"`,
    );
    expect(stored).toHaveLength(8);
    expect(stored.filter((r) => !NAME_CIPHERTEXT_PATTERN.test(r.value))).toEqual([]);
    const group = await service.get(SAM, id);
    expect([group.name, group.costs[0]?.what, group.people[1]?.name]).toEqual([
      "Porto",
      "Lunch",
      "Pri",
    ]);
    expect((await service.list(SAM)).groups[0]?.name).toBe("Porto");
    expect((await service.activity(SAM, id)).activity.map((l) => l.what)).toEqual([
      "Dinner",
      "Dinner",
    ]);
  });

  it("the migration refuses to go back while a group exists, and goes back and forth when none does", async () => {
    const migration = new AddSplitCosts1798430000000();
    const { id } = await lisbon();
    await expect(
      ds.transaction((m) => migration.down(must(m.queryRunner, "runner"))),
    ).rejects.toThrow(SPLIT_COSTS_DOWN_REFUSAL);
    await service.leave(SAM, id, { deletesGroup: true });
    // Newest first, as TypeORM reverts them.
    const links = new AddSplitLinks1798475300000();
    await ds.transaction((m) => links.down(must(m.queryRunner, "runner")));
    await ds.transaction((m) => migration.down(must(m.queryRunner, "runner")));
    expect(await ds.query(`SELECT to_regclass('split_people') AS "t"`)).toEqual([{ t: null }]);
    await ds.transaction((m) => migration.up(must(m.queryRunner, "runner")));
    await ds.transaction((m) => links.up(must(m.queryRunner, "runner")));
    expect((await lisbon()).group.people).toHaveLength(4);
  });

  it("the link migration dates everyone who already has an account in a group", async () => {
    const { sam } = await lisbon();
    await ds.query(`UPDATE "split_people" SET "joined_at" = NULL`);
    const links = new AddSplitLinks1798475300000();
    await ds.transaction((m) => links.up(must(m.queryRunner, "runner")));
    expect(
      await ds.query(`SELECT "id" FROM "split_people" WHERE "joined_at" = "created_at"`),
    ).toEqual([{ id: sam }]);
  });

  const kinds = async (groupId: string) =>
    (await service.activity(SAM, groupId)).activity.map((a) => a.kind);

  describe("the share link", () => {
    it("answers more guests at once than there are connections, each asking if the area is open", async () => {
      const { id } = await lisbon();
      const token = await linkOf(id);
      const guests = Array.from({ length: 20 }, () => service.openLink(token, openAfterRead));
      expect(await Promise.all(guests)).toHaveLength(20);
    });

    it("is off until somebody turns it on, and is then the same for everyone", async () => {
      const { id, priya } = await lisbon();
      expect(await service.getLink(SAM, id)).toEqual({ link: null });
      const token = await linkOf(id);
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      await joinPriya(priya);
      expect(await service.getLink(PRIYA, id)).toEqual({ link: { token } });
      expect(await service.turnOnLink(PRIYA, id)).toEqual({ link: { token } });
      expect(await kinds(id)).toEqual(["linkOn"]);
      await expect(service.getLink(STRANGER, id)).rejects.toMatchObject({ status: 404 });
    });

    it("two people turning it on at once get one link", async () => {
      const { id, priya } = await lisbon();
      await joinPriya(priya);
      const [one, two] = await Promise.all([
        service.turnOnLink(SAM, id),
        service.turnOnLink(PRIYA, id),
      ]);
      expect(one).toEqual(two);
    });

    it("turned off never works again, and a new one is different", async () => {
      const { id } = await lisbon();
      const old = await linkOf(id);
      expect(await service.turnOffLink(SAM, id)).toEqual({ link: null });
      await service.turnOffLink(SAM, id);
      const next = await linkOf(id);
      expect(next).not.toBe(old);
      await expect(look(old)).rejects.toMatchObject({ status: 404 });
      expect((await look(next)).name).toBe("Lisbon");
      // Turning off what is off is not a change.
      expect(await kinds(id)).toEqual(["linkOn", "linkOff", "linkOn"]);
    });

    it("keeps the secret encrypted and finds it by its hash", async () => {
      vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
      vi.stubEnv("NAME_ENCRYPTION_KEY", "k".repeat(40));
      const { id } = await lisbon();
      const token = await linkOf(id);
      const [row] = await ds.query(`SELECT "token", "token_hash" FROM "split_links"`);
      expect(row.token).toMatch(NAME_CIPHERTEXT_PATTERN);
      expect(JSON.stringify(row)).not.toContain(token);
      expect((await look(token)).name).toBe("Lisbon");
      expect(await service.getLink(SAM, id)).toEqual({ link: { token } });
    });

    it("shows a guest the same balances, without what was deleted", async () => {
      const { id, sam, priya, tom, jo } = await lisbon();
      const all = [sam, priya, tom, jo];
      await service.addCost(SAM, id, cost(sam, 100, all));
      const gone = cost(priya, 40, all, { what: "Taxi" });
      await service.addCost(SAM, id, gone);
      await service.deleteCost(SAM, id, gone.id);
      const seen = await look(await linkOf(id));
      expect(JSON.stringify(seen)).not.toContain("Taxi");
      const guest = groupBalances(
        seen.people.map((p) => p.id),
        seen.costs,
        seen.payments,
      );
      expect(guest).toEqual(balancesOf(await service.get(SAM, id)));
      expect(guest[0]).toMatchObject({ personId: sam, balance: 75 });
    });

    it("stops working once nobody in the group can reach the page that turns it off", async () => {
      const { id, priya } = await lisbon();
      const token = await linkOf(id);
      await expect(look(token, [PRIYA])).rejects.toMatchObject({ status: 404 });
      await joinPriya(priya);
      expect((await look(token, [PRIYA])).name).toBe("Lisbon");
    });

    it("goes with the group", async () => {
      const { id } = await lisbon();
      const token = await linkOf(id);
      await service.leave(SAM, id, { deletesGroup: true });
      await expect(look(token)).rejects.toMatchObject({ status: 404 });
      expect(await ds.query(`SELECT 1 FROM "split_links"`)).toEqual([]);
    });
  });

  describe("joining by the link", () => {
    it("takes the place of a name, with its costs", async () => {
      const { id, sam, priya } = await lisbon();
      await service.addCost(SAM, id, cost(sam, 30, [sam, priya]));
      await service.updatePerson(SAM, id, priya, { hasLeft: true }, undefined);
      const token = await linkOf(id);
      expect(await service.join(PRIYA, { token, personId: priya })).toEqual({ groupId: id });
      const { groups } = await service.list(PRIYA);
      expect(groups).toMatchObject([{ id, yourBalance: -15 }]);
      const mine = await service.get(PRIYA, id);
      expect(mine.you).toBe(priya);
      expect(mine.people[1]).toMatchObject({ name: "Priya", hasFlump: true, hasLeft: false });
      const [line] = (await service.activity(SAM, id)).activity;
      expect(line).toMatchObject({ kind: "personJoined", by: priya, personId: priya });
    });

    it("a second try answers with the group and takes no second place", async () => {
      const { id, priya, tom } = await lisbon();
      const token = await linkOf(id);
      await service.join(PRIYA, { token, personId: priya });
      expect(await service.join(PRIYA, { token, personId: tom })).toEqual({ groupId: id });
      const { people } = await service.get(SAM, id);
      expect(people.map((p) => p.hasFlump)).toEqual([true, true, false, false]);
    });

    it("refuses a place somebody has, a former member's and one that is not there", async () => {
      const { id, sam, priya } = await lisbon();
      const token = await linkOf(id);
      await expect(service.join(PRIYA, { token, personId: sam })).rejects.toMatchObject({
        status: 409,
      });
      await service.join(PRIYA, { token, personId: priya });
      await forget(PRIYA);
      for (const personId of [priya, randomUUID()]) {
        await expect(service.join(STRANGER, { token, personId })).rejects.toMatchObject({
          status: 404,
        });
      }
      expect((await service.list(STRANGER)).groups).toEqual([]);
    });

    it("says so when they are in as many groups as they can be", async () => {
      const { id, priya } = await lisbon();
      const token = await linkOf(id);
      await ds.query(
        `WITH "made" AS (
           INSERT INTO "split_groups" ("id", "name", "currency")
           SELECT gen_random_uuid(), 'Trip', 'GBP' FROM generate_series(1, $1::int) RETURNING "id")
         INSERT INTO "split_people" ("id", "group_id", "name", "member_user_id", "joined_at")
         SELECT gen_random_uuid(), "id", 'Priya', $2, now() FROM "made"`,
        [SPLIT_COSTS_LIMITS.groups, PRIYA],
      );
      await expect(service.join(PRIYA, { token, personId: priya })).rejects.toMatchObject({
        status: 409,
        response: { code: "split_group_limit" },
      });
    });

    it("lets nobody in by a link turned off while they were waiting", async () => {
      const { id, priya } = await lisbon();
      const token = await linkOf(id);
      const joined = await ds.transaction(async (em) => {
        await em.query(`SELECT 1 FROM "split_groups" WHERE "id" = $1 FOR UPDATE`, [id]);
        const join = Promise.allSettled([service.join(PRIYA, { token, personId: priya })]);
        // Until it waits for the group, so it has found the link.
        await vi.waitFor(async () => {
          const [{ waiting }] = await ds.query(
            `SELECT count(*)::int AS "waiting" FROM "pg_locks" "l"
             JOIN "pg_stat_activity" "a" USING ("pid")
             WHERE NOT "l"."granted" AND "a"."datname" = current_database()`,
          );
          expect(waiting).toBeGreaterThan(0);
        });
        await em.query(`DELETE FROM "split_links" WHERE "group_id" = $1`, [id]);
        return { join };
      });
      expect(await joined.join).toMatchObject([{ status: "rejected", reason: { status: 404 } }]);
      expect((await service.get(SAM, id)).people.filter((p) => p.hasFlump)).toHaveLength(1);
    });

    it("switches the area on for whoever joins, and leaves their other pages as they were", async () => {
      const { id, priya, tom } = await lisbon();
      const token = await linkOf(id);
      const profiles = ds.getRepository(UserProfile);
      const pages = async (userId: string) =>
        (await profiles.findOneByOrFail({ userId })).enabledPages;
      await profiles.save({ userId: PRIYA, enabledPages: ["accounts", "tax"], currency: "EUR" });
      await service.join(PRIYA, { token, personId: priya });
      expect(await pages(PRIYA)).toEqual(["accounts", "tax", "splitCosts"]);
      // An account so new that it has no profile yet starts with the usual pages.
      await service.join(STRANGER, { token, personId: tom });
      expect(await pages(STRANGER)).toEqual([...DEFAULT_ENABLED_PAGES, "splitCosts"]);
      // Switched off since: opening the link again joins nothing, so it stays off.
      await profiles.update({ userId: PRIYA }, { enabledPages: ["accounts"] });
      await service.join(PRIYA, { token, personId: priya });
      expect(await pages(PRIYA)).toEqual(["accounts"]);
    });

    it("switches nothing on for somebody who could not join", async () => {
      const { id, sam } = await lisbon();
      const token = await linkOf(id);
      await expect(service.join(PRIYA, { token, personId: sam })).rejects.toThrow();
      expect(await ds.getRepository(UserProfile).countBy({ userId: PRIYA })).toBe(0);
    });

    it("gives one place to one of two people asking at once", async () => {
      const { id, priya } = await lisbon();
      const token = await linkOf(id);
      const both = await Promise.allSettled(
        [PRIYA, STRANGER].map((user) => service.join(user, { token, personId: priya })),
      );
      expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    });
  });

  describe("ending somebody's access", () => {
    it("puts out who joined later, keeps their name and costs, and turns the link off", async () => {
      const { id, sam, priya } = await lisbon();
      await service.addCost(SAM, id, cost(sam, 30, [sam, priya]));
      const token = await linkOf(id);
      await service.join(STRANGER, { token, personId: priya });
      const { people } = await service.get(SAM, id);
      expect(people.map((p) => p.canEndAccess)).toEqual([false, true, false, false]);
      const { person } = await service.endAccess(SAM, id, priya, undefined);
      expect(person).toMatchObject({ name: "Priya", hasFlump: false, canEndAccess: false });
      await expect(service.get(STRANGER, id)).rejects.toMatchObject({ status: 404 });
      await expect(service.join(STRANGER, { token, personId: priya })).rejects.toMatchObject({
        status: 404,
      });
      expect((await service.get(SAM, id)).costs).toHaveLength(1);
      const [line] = (await service.activity(SAM, id)).activity;
      expect(line).toMatchObject({ kind: "accessEnded", by: sam, personId: priya });
      expect(await kinds(id)).toEqual(expect.arrayContaining(["linkOff"]));
      // Again, after a lost answer: nothing more to do.
      await service.endAccess(SAM, id, priya, undefined);
      // The real Priya can then come in with a new link.
      await service.join(PRIYA, { token: await linkOf(id), personId: priya });
    });

    it("is refused from a page read before somebody else took the name", async () => {
      const { id, priya } = await lisbon();
      await service.join(STRANGER, { token: await linkOf(id), personId: priya });
      const seen = new Date(must((await service.get(SAM, id)).people[1], "Priya").updatedAt);
      await service.endAccess(SAM, id, priya, seen);
      await service.join(PRIYA, { token: await linkOf(id), personId: priya });
      await expect(service.endAccess(SAM, id, priya, seen)).rejects.toMatchObject({ status: 412 });
      expect((await service.get(PRIYA, id)).you).toBe(priya);
    });

    it("cannot be put off by whoever is being put out changing their name", async () => {
      const { id, priya } = await lisbon();
      await service.join(STRANGER, { token: await linkOf(id), personId: priya });
      const seen = new Date(must((await service.get(SAM, id)).people[1], "Priya").updatedAt);
      await service.updatePerson(STRANGER, id, priya, { name: "Not Priya" }, undefined);
      const { person } = await service.endAccess(SAM, id, priya, seen);
      expect(person.hasFlump).toBe(false);
    });

    it("has nothing to end once somebody left or deleted their account", async () => {
      const { id, priya, tom } = await lisbon();
      const token = await linkOf(id);
      await service.join(PRIYA, { token, personId: priya });
      await service.join(STRANGER, { token, personId: tom });
      await service.leave(PRIYA, id, { deletesGroup: false });
      await forget(STRANGER);
      const { people } = await service.get(SAM, id);
      expect(people.map((p) => p.canEndAccess)).toEqual([false, false, false, false]);
      expect(
        await ds.query(
          `SELECT 1 FROM "split_people" WHERE "member_user_id" IS NULL AND "joined_at" IS NOT NULL`,
        ),
      ).toEqual([]);
    });

    it("is refused to somebody who came later, and to a stranger", async () => {
      const { id, sam, priya } = await lisbon();
      await service.join(PRIYA, { token: await linkOf(id), personId: priya });
      for (const personId of [sam, priya]) {
        await expect(service.endAccess(PRIYA, id, personId, undefined)).rejects.toMatchObject({
          status: 409,
        });
      }
      await expect(service.endAccess(STRANGER, id, priya, undefined)).rejects.toMatchObject({
        status: 404,
      });
      expect((await service.get(SAM, id)).people.filter((p) => p.hasFlump)).toHaveLength(2);
    });

    it("someone who left and came back is the newest again", async () => {
      const { id, sam, priya } = await lisbon();
      const token = await linkOf(id);
      await service.join(PRIYA, { token, personId: priya });
      await service.leave(SAM, id, { deletesGroup: false });
      await service.join(SAM, { token, personId: sam });
      const { people } = await service.get(PRIYA, id);
      expect(people[0]).toMatchObject({ hasLeft: false, canEndAccess: true });
    });
  });
});
