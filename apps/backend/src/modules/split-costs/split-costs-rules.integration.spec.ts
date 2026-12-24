import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { SPLIT_ACTIVITY_LIMIT, SPLIT_COSTS_LIMITS } from "@flump/api-contract";
import type { AddSplitCostRequest, UpdateSplitCostRequest } from "@flump/api-contract";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { cliDataSourceOptions } from "../../data-source.options";
import { UserProfile } from "../../entities/user-profile.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { must } from "../../testing/must";
import { SplitCostsService } from "./split-costs.service";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const SAM = `sam_${randomUUID()}`;
const PRIYA = `priya_${randomUUID()}`;
const TOM = `tom_${randomUUID()}`;

const refusal = (status: number, code: string, message: string) => ({
  status,
  response: { code, message },
});
const bad = (message: string) => refusal(400, "bad_request", message);
const clash = (message: string) => refusal(409, "conflict", message);
const missing = (what: string) => refusal(404, "not_found", `${what} not found.`);
const STALE = refusal(
  412,
  "precondition_failed",
  "This was changed somewhere else since you loaded it. Reload it and try again.",
);
const DIFFERENT = clash("This was already saved with other details. Read it again and change it.");
const TAKEN = clash("That id is already used. Make a new one and try again.");
const OWN_ACCOUNT = clash("They have their own Flump account, so only they can change this.");
const IN_USE = clash("They are part of a cost or a payment, so they cannot be removed.");

const at = (second: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, second));
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const body = (
  paidBy: string,
  people: Array<string>,
  more: Partial<UpdateSplitCostRequest> = {},
): UpdateSplitCostRequest => ({
  what: "Dinner",
  amount: 10,
  paidBy,
  date: "2026-12-20",
  method: "equal",
  people: people.map((personId) => ({ personId })),
  ...more,
});
const add = (
  paidBy: string,
  people: Array<string>,
  more: Partial<AddSplitCostRequest> = {},
): AddSplitCostRequest => ({ id: randomUUID(), ...body(paidBy, people), ...more });
const pay = (from: string, to: string, amount = 5) => ({
  id: randomUUID(),
  from,
  to,
  amount,
  date: "2026-12-21",
});

describe.skipIf(resolveDbTestMode(process.env) === "skip")("split costs rules", () => {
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
    await ds.query(`DELETE FROM "split_groups"`);
    await ds.query(`DELETE FROM "user_profiles"`);
  });

  afterAll(async () => {
    if (ds?.isInitialized) {
      await ds.destroy();
    }
  });

  /** Sam's group with Priya and Tom, added by name. */
  const trip = async (owner = SAM) => {
    const id = randomUUID();
    const [sam, priya, tom] = [randomUUID(), randomUUID(), randomUUID()];
    await service.create(owner, {
      id,
      name: "Lisbon",
      me: { id: sam, name: "Sam" },
      people: [
        { id: priya, name: "Priya" },
        { id: tom, name: "Tom" },
      ],
    });
    return { id, sam, priya, tom };
  };
  const member = (personId: string, userId: string | null, joined: Date | null) =>
    ds.query(`UPDATE "split_people" SET "member_user_id" = $1, "joined_at" = $2 WHERE "id" = $3`, [
      userId,
      joined,
      personId,
    ]);
  const insertGroup = (id: string, lastUsedAt = at(0)) =>
    ds.query(
      `INSERT INTO "split_groups" ("id", "name", "currency", "created_at", "updated_at", "last_used_at")
       VALUES ($1, 'G', 'GBP', $2, $2, $3)`,
      [id, at(0), lastUsedAt],
    );
  const insertPerson = (id: string, groupId: string, userId: string | null, second = 1) =>
    ds.query(
      `INSERT INTO "split_people" ("id", "group_id", "member_user_id", "name", "created_at", "updated_at", "joined_at")
       VALUES ($1, $2, $3, 'P', $4, $4, $5)`,
      [id, groupId, userId, at(second), userId === null ? null : at(second)],
    );
  const groupsFor = (userId: string, n: number) =>
    ds.query(
      `WITH g AS (
         INSERT INTO "split_groups" ("id", "name", "currency")
         SELECT gen_random_uuid(), 'G', 'GBP' FROM generate_series(1, $2::int) RETURNING "id"
       )
       INSERT INTO "split_people" ("id", "group_id", "member_user_id", "name")
       SELECT gen_random_uuid(), "id", $1, 'P' FROM g`,
      [userId, n],
    );
  const count = async (table: string, groupId: string) => {
    const rows: Array<{ n: number }> = await ds.query(
      `SELECT COUNT(*)::int AS "n" FROM "${table}" WHERE "group_id" = $1`,
      [groupId],
    );
    return rows[0]?.n;
  };
  const linkOf = async (groupId: string, userId = SAM) =>
    must((await service.turnOnLink(userId, groupId)).link, "link").token;
  const lastUsed = async (groupId: string) => {
    const rows: Array<{ last_used_at: Date }> = await ds.query(
      `SELECT "last_used_at" FROM "split_groups" WHERE "id" = $1`,
      [groupId],
    );
    return must(rows[0], "group").last_used_at;
  };
  const kinds = async (groupId: string) =>
    (await service.activity(SAM, groupId)).activity.map((l) => l.kind);

  /**
   * Holds a lock in another transaction while `action` runs. Answers whether the action had to wait
   * for it, then runs `meanwhile` in the holding transaction and commits.
   */
  const whileLocked = async <T>(
    lock: string,
    params: Array<unknown>,
    action: () => Promise<T>,
    meanwhile: Array<[string, Array<unknown>]> = [],
  ) => {
    const holder = ds.createQueryRunner();
    await holder.connect();
    await holder.startTransaction();
    try {
      await holder.query(lock, params);
      let done = false;
      const result = action().then(
        (value) => ({ value, error: undefined }),
        (error: unknown) => ({ value: undefined, error }),
      );
      void result.then(() => {
        done = true;
      });
      let waited = false;
      while (!done && !waited) {
        const rows: Array<object> = await ds.query(
          `SELECT 1 FROM pg_stat_activity
           WHERE datname = current_database() AND wait_event_type = 'Lock'`,
        );
        waited = rows.length > 0;
      }
      for (const [sql, args] of meanwhile) {
        await holder.query(sql, args);
      }
      await holder.commitTransaction();
      return { waited, ...(await result) };
    } finally {
      if (holder.isTransactionActive) {
        await holder.rollbackTransaction();
      }
      await holder.release();
    }
  };
  const SHARE_GROUP = `SELECT 1 FROM "split_groups" WHERE "id" = $1 FOR SHARE`;
  const UPDATE_GROUP = `SELECT 1 FROM "split_groups" WHERE "id" = $1 FOR UPDATE`;

  describe("refusals", () => {
    it.each<[string, Partial<UpdateSplitCostRequest>, string]>([
      ["no amount", { amount: 0 }, "The amount must be above zero, with at most 2 decimal places."],
      ["nobody", { people: [] }, "Choose at least one person to split it between."],
    ])("refuses a cost with %s", async (_, change, message) => {
      const { id, sam } = await trip();
      await expect(
        service.addCost(SAM, id, { ...add(sam, [sam]), ...change }),
      ).rejects.toMatchObject(bad(message));
      expect(await count("split_costs", id)).toBe(0);
    });

    it("says why the engine refused each kind of split", async () => {
      const { id, sam, priya } = await trip();
      const cases: Array<[Partial<UpdateSplitCostRequest>, string]> = [
        [
          { people: [{ personId: sam }, { personId: sam }] },
          "The same person is in the split twice.",
        ],
        [
          { method: "shares", people: [{ personId: sam, shares: 0 }] },
          "Shares must be whole numbers from 1 to 1,000.",
        ],
        [
          { method: "exact", people: [{ personId: sam, amount: -1 }] },
          "Each person's part must be zero or more, with at most 2 decimal places.",
        ],
        [
          {
            method: "exact",
            people: [
              { personId: sam, amount: 6 },
              { personId: priya, amount: 3 },
            ],
          },
          "The parts must add up to the amount.",
        ],
        [
          { original: { amount: 58, currency: "GBP", rate: null } },
          "The other currency is the same as the group's.",
        ],
        [
          // 58.00 at 1.16 to the pound is 50.00, not 10.00.
          { original: { amount: 58, currency: "EUR", rate: 1.16 } },
          "The amount does not match the exchange rate.",
        ],
      ];
      for (const [change, message] of cases) {
        await expect(
          service.addCost(SAM, id, { ...add(sam, [sam]), ...change }),
        ).rejects.toMatchObject(bad(message));
      }
      expect(await count("split_costs", id)).toBe(0);
    });

    it("wants everyone in a cost or payment to be in the group", async () => {
      const { id, sam, priya } = await trip();
      const other = randomUUID();
      const everyone = bad("Everyone in a cost must be in the group.");
      await expect(service.addCost(SAM, id, add(other, [sam]))).rejects.toMatchObject(everyone);
      await expect(service.addCost(SAM, id, add(sam, [priya, other]))).rejects.toMatchObject(
        everyone,
      );
      const both = bad("Both people must be in the group.");
      await expect(service.addPayment(SAM, id, pay(other, sam))).rejects.toMatchObject(both);
      await expect(service.addPayment(SAM, id, pay(sam, other))).rejects.toMatchObject(both);
      expect(await count("split_costs", id)).toBe(0);
      expect(await count("split_payments", id)).toBe(0);
    });

    it("names what was not found", async () => {
      const { id } = await trip();
      const theirs = await trip(TOM);
      const { cost } = await service.addCost(TOM, theirs.id, add(theirs.sam, [theirs.sam]));
      const paid = pay(theirs.tom, theirs.sam);
      await service.addPayment(TOM, theirs.id, paid);
      const tries: Array<[() => Promise<object>, string]> = [
        [() => service.get(SAM, theirs.id), "Group"],
        [() => service.updatePerson(SAM, id, theirs.tom, { name: "X" }, undefined), "Person"],
        [() => service.removePerson(SAM, id, theirs.tom), "Person"],
        [() => service.endAccess(SAM, id, theirs.tom, undefined), "Person"],
        [() => service.updateCost(SAM, id, cost.id, body(theirs.sam, []), undefined), "Cost"],
        [() => service.deleteCost(SAM, id, cost.id), "Cost"],
        [() => service.restoreCost(SAM, id, cost.id), "Cost"],
        [() => service.deletePayment(SAM, id, paid.id), "Payment"],
        [() => service.openLink("nothing", async () => true), "Link"],
        [() => service.join(PRIYA, { token: "nothing", personId: theirs.tom }), "Link"],
      ];
      for (const [attempt, what] of tries) {
        await expect(attempt()).rejects.toMatchObject(missing(what));
      }
      expect(await count("split_costs", theirs.id)).toBe(1);
      expect(await count("split_payments", theirs.id)).toBe(1);
    });

    it("refuses the same id with other details, and ids that belong elsewhere", async () => {
      const mine = await trip();
      const theirs = await trip(TOM);
      const dinner = add(theirs.sam, [theirs.sam]);
      await service.addCost(TOM, theirs.id, dinner);
      await expect(
        service.addCost(SAM, mine.id, add(mine.sam, [mine.sam], { id: dinner.id })),
      ).rejects.toMatchObject(TAKEN);
      await expect(
        service.addPerson(SAM, mine.id, { id: theirs.tom, name: "Tom" }),
      ).rejects.toMatchObject(TAKEN);
      await expect(
        service.create(SAM, {
          id: theirs.id,
          name: "Lisbon",
          me: { id: randomUUID(), name: "Sam" },
          people: [],
        }),
      ).rejects.toMatchObject(TAKEN);
      await expect(
        service.addPerson(SAM, mine.id, { id: mine.tom, name: "Other" }),
      ).rejects.toMatchObject(DIFFERENT);
      const paid = pay(mine.tom, mine.sam);
      await service.addPayment(SAM, mine.id, paid);
      const changes = [
        { from: mine.priya },
        { to: mine.priya },
        { amount: 6 },
        { date: "2026-12-22" },
      ];
      for (const change of changes) {
        await expect(
          service.addPayment(SAM, mine.id, { ...paid, ...change }),
        ).rejects.toMatchObject(DIFFERENT);
      }
    });

    it("passes on a database error that is not about an id", async () => {
      const mine = await trip();
      // Twelve digits do not fit the column: numeric overflow, not a taken id.
      await expect(
        service.addPayment(SAM, mine.id, pay(mine.tom, mine.sam, 1e11)),
      ).rejects.toMatchObject({ code: "22003" });
      await expect(
        service.create(SAM, {
          id: randomUUID(),
          name: "Flat",
          me: { id: randomUUID(), name: "Sam" },
          people: [],
          currency: "POUNDS",
        }),
      ).rejects.toMatchObject({ code: "22001" });
    });

    it("keeps names with an account, names of deleted accounts and names in use", async () => {
      const { id, priya, tom } = await trip();
      await member(priya, PRIYA, new Date());
      await expect(
        service.updatePerson(SAM, id, priya, { name: "P" }, undefined),
      ).rejects.toMatchObject(OWN_ACCOUNT);
      await expect(service.removePerson(SAM, id, priya)).rejects.toMatchObject(
        clash("They have their own Flump account, so only they can leave the group."),
      );
      await ds.query(`UPDATE "split_people" SET "name" = NULL WHERE "id" = $1`, [tom]);
      await expect(
        service.updatePerson(SAM, id, tom, { name: "T" }, undefined),
      ).rejects.toMatchObject(
        clash("They deleted their Flump account, so this cannot be changed."),
      );
      expect((await service.get(SAM, id)).people.map((p) => p.name)).toEqual([
        "Sam",
        "Priya",
        null,
      ]);
    });

    it.each(["paid", "part", "from", "to"])(
      "keeps someone who is in the group's money as %s",
      async (role) => {
        const { id, sam, tom } = await trip();
        if (role === "paid") {
          await service.addCost(SAM, id, add(tom, [sam]));
        } else if (role === "part") {
          await service.addCost(SAM, id, add(sam, [tom]));
        } else {
          await service.addPayment(SAM, id, role === "from" ? pay(tom, sam) : pay(sam, tom));
        }
        await expect(service.removePerson(SAM, id, tom)).rejects.toMatchObject(IN_USE);
        expect(await count("split_people", id)).toBe(3);
      },
    );

    it("changes the currency until this group has money in it, whatever other groups have", async () => {
      const busy = await trip(TOM);
      await service.addCost(TOM, busy.id, add(busy.sam, [busy.sam]));
      await service.addPayment(TOM, busy.id, pay(busy.tom, busy.sam));
      const quiet = await trip();
      expect(
        (await service.updateGroup(SAM, quiet.id, { currency: "EUR" }, undefined)).currency,
      ).toBe("EUR");
      await service.addPayment(SAM, quiet.id, pay(quiet.tom, quiet.sam));
      await expect(
        service.updateGroup(SAM, quiet.id, { currency: "USD" }, undefined),
      ).rejects.toMatchObject(clash("The currency can change only before the first cost."));
      expect((await service.get(SAM, quiet.id)).currency).toBe("EUR");
    });

    it("asks before the last person with an account deletes the group", async () => {
      const { id } = await trip();
      await expect(service.leave(SAM, id, { deletesGroup: false })).rejects.toMatchObject(
        clash("You are the last person here with a Flump account. Leaving deletes the group."),
      );
      expect(await count("split_people", id)).toBe(3);
    });

    it("deletes only the group that was left, even with other groups there", async () => {
      const kept = await trip(TOM);
      const gone = await trip();
      expect(await service.leave(SAM, gone.id, { deletesGroup: true })).toEqual({
        groupDeleted: true,
      });
      const rows: Array<{ id: string }> = await ds.query(`SELECT "id" FROM "split_groups"`);
      expect(rows).toEqual([{ id: kept.id }]);
    });

    it("refuses an edit of an older version of a name", async () => {
      const { id, tom } = await trip();
      await expect(service.updatePerson(SAM, id, tom, { name: "T" }, at(0))).rejects.toMatchObject(
        STALE,
      );
      expect((await service.get(SAM, id)).people.at(-1)?.name).toBe("Tom");
    });
  });

  describe("ceilings", () => {
    const full = refusal(409, "split_group_limit", "You can be in up to 200 groups.");

    it("counts only the caller's groups, up to the ceiling", async () => {
      await groupsFor(TOM, SPLIT_COSTS_LIMITS.groups);
      await groupsFor(SAM, SPLIT_COSTS_LIMITS.groups - 1);
      await trip();
      await expect(trip()).rejects.toMatchObject(full);
      await groupsFor(SAM, 1);
      await expect(trip()).rejects.toMatchObject(full);
    });

    it("stops someone joining past the ceiling", async () => {
      const { id, priya } = await trip();
      const token = await linkOf(id);
      await groupsFor(PRIYA, SPLIT_COSTS_LIMITS.groups);
      await expect(service.join(PRIYA, { token, personId: priya })).rejects.toMatchObject(full);
      expect((await service.get(SAM, id)).people.map((p) => p.hasFlump)).toEqual([
        true,
        false,
        false,
      ]);
    });

    it("holds 50 people and no more", async () => {
      const { id } = await trip();
      const fill = (n: number) =>
        ds.query(
          `INSERT INTO "split_people" ("id", "group_id", "name")
           SELECT gen_random_uuid(), $1, 'P' FROM generate_series(1, $2::int)`,
          [id, n],
        );
      const message = clash("A group can have up to 50 people.");
      // 3 there already, 46 more is 49.
      await fill(46);
      await service.addPerson(SAM, id, { id: randomUUID(), name: "Fiftieth" });
      await expect(
        service.addPerson(SAM, id, { id: randomUUID(), name: "No" }),
      ).rejects.toMatchObject(message);
      await fill(1);
      await expect(
        service.addPerson(SAM, id, { id: randomUUID(), name: "No" }),
      ).rejects.toMatchObject(message);
      expect(await count("split_people", id)).toBe(51);
    });

    it("counts only this group's costs, up to the ceiling", async () => {
      const busy = await trip(TOM);
      await service.addCost(TOM, busy.id, add(busy.sam, [busy.sam]));
      const mine = await trip();
      await ds.query(
        `INSERT INTO "split_costs" ("id", "group_id", "what", "amount", "paid_by_id", "spent_on", "method")
         SELECT gen_random_uuid(), $1, 'X', 1, $2, '2026-12-01', 'equal' FROM generate_series(1, $3::int)`,
        [mine.id, mine.sam, SPLIT_COSTS_LIMITS.costs - 1],
      );
      await service.addCost(SAM, mine.id, add(mine.sam, [mine.sam]));
      await expect(service.addCost(SAM, mine.id, add(mine.sam, [mine.sam]))).rejects.toMatchObject(
        clash("A group can have up to 2,000 costs. Start a new group to add more."),
      );
      expect(await count("split_costs", mine.id)).toBe(2000);
    });

    it("counts only this group's payments, up to the ceiling", async () => {
      const busy = await trip(TOM);
      await service.addPayment(TOM, busy.id, pay(busy.tom, busy.sam));
      const mine = await trip();
      const fill = (n: number) =>
        ds.query(
          `INSERT INTO "split_payments" ("id", "group_id", "from_id", "to_id", "amount", "paid_on")
           SELECT gen_random_uuid(), $1, $2, $3, 1, '2026-12-01' FROM generate_series(1, $4::int)`,
          [mine.id, mine.tom, mine.sam, n],
        );
      const message = clash(
        "A group can have up to 2,000 payments. Start a new group to add more.",
      );
      await fill(SPLIT_COSTS_LIMITS.payments - 1);
      await service.addPayment(SAM, mine.id, pay(mine.tom, mine.sam));
      await expect(service.addPayment(SAM, mine.id, pay(mine.tom, mine.sam))).rejects.toMatchObject(
        message,
      );
      await fill(1);
      await expect(service.addPayment(SAM, mine.id, pay(mine.tom, mine.sam))).rejects.toMatchObject(
        message,
      );
      expect(await count("split_payments", mine.id)).toBe(2001);
    });
  });

  describe("what is read back", () => {
    it("gives every field of the group, its costs and payments, newest first", async () => {
      const [g, sam, priya, tom] = [uuid(1), uuid(11), uuid(12), uuid(13)];
      await insertGroup(g);
      await insertPerson(sam, g, SAM, 1);
      await insertPerson(priya, g, PRIYA, 2);
      await insertPerson(tom, g, null, 2);
      await ds.query(
        `UPDATE "split_people" SET "has_left" = true, "name" = 'Gone' WHERE "id" = $1`,
        [tom],
      );
      // [id, spent on, created second], saved out of the order they are read in.
      const costs: Array<[string, string, number]> = [
        [uuid(23), "2026-12-02", 5],
        [uuid(21), "2026-12-01", 9],
        [uuid(25), "2026-12-02", 7],
        [uuid(22), "2026-12-02", 5],
      ];
      for (const [id, day, second] of costs) {
        await ds.query(
          `INSERT INTO "split_costs" ("id", "group_id", "what", "amount", "paid_by_id", "spent_on",
             "method", "created_at", "updated_at")
           VALUES ($1, $2, 'Taxi', 3, $3, $4, 'equal', $5, $5)`,
          [id, g, sam, day, at(second)],
        );
      }
      await ds.query(
        `UPDATE "split_costs" SET "original_amount" = 58, "original_currency" = 'EUR', "rate" = 1.16,
           "amount" = 50, "added_by_id" = $2, "method" = 'shares', "updated_at" = $3 WHERE "id" = $1`,
        [uuid(25), priya, at(40)],
      );
      await ds.query(
        `UPDATE "split_costs" SET "original_amount" = 7, "original_currency" = 'USD' WHERE "id" = $1`,
        [uuid(22)],
      );
      // Parts saved last person first.
      await ds.query(
        `INSERT INTO "split_cost_parts" ("cost_id", "person_id", "amount", "shares")
         VALUES ($1, $3, 20, 2), ($1, $2, 30, 3), ($4, $2, 3, NULL)`,
        [uuid(25), sam, priya, uuid(21)],
      );
      const payments: Array<[string, string, number]> = [
        [uuid(33), "2026-12-04", 5],
        [uuid(31), "2026-12-03", 9],
        [uuid(34), "2026-12-04", 7],
        [uuid(32), "2026-12-04", 5],
      ];
      for (const [id, day, second] of payments) {
        await ds.query(
          `INSERT INTO "split_payments" ("id", "group_id", "from_id", "to_id", "amount", "paid_on", "created_at")
           VALUES ($1, $2, $3, $4, 4.5, $5, $6)`,
          [id, g, priya, sam, day, at(second)],
        );
      }
      const taxi = (id: string, date: string, second: number) => ({
        id,
        what: "Taxi",
        amount: 3,
        paidBy: sam,
        date,
        method: "equal",
        parts: [],
        original: null,
        addedBy: null,
        createdAt: at(second).toISOString(),
        updatedAt: at(second).toISOString(),
      });
      const paid = (id: string, date: string, second: number) => ({
        id,
        from: priya,
        to: sam,
        amount: 4.5,
        date,
        createdAt: at(second).toISOString(),
      });
      const person = (id: string, second: number) => ({
        id,
        name: "P",
        hasFlump: true,
        hasLeft: false,
        canEndAccess: false,
        updatedAt: at(second).toISOString(),
      });
      expect(await service.get(SAM, g)).toEqual({
        id: g,
        name: "G",
        currency: "GBP",
        you: sam,
        people: [
          person(sam, 1),
          { ...person(priya, 2), canEndAccess: true },
          { ...person(tom, 2), name: "Gone", hasFlump: false, hasLeft: true },
        ],
        costs: [
          {
            ...taxi(uuid(25), "2026-12-02", 7),
            amount: 50,
            method: "shares",
            parts: [
              { personId: sam, amount: 30, shares: 3 },
              { personId: priya, amount: 20, shares: 2 },
            ],
            original: { amount: 58, currency: "EUR", rate: 1.16 },
            addedBy: priya,
            updatedAt: at(40).toISOString(),
          },
          {
            ...taxi(uuid(22), "2026-12-02", 5),
            original: { amount: 7, currency: "USD", rate: null },
          },
          taxi(uuid(23), "2026-12-02", 5),
          {
            ...taxi(uuid(21), "2026-12-01", 9),
            parts: [{ personId: sam, amount: 3, shares: null }],
          },
        ],
        payments: [
          paid(uuid(34), "2026-12-04", 7),
          paid(uuid(32), "2026-12-04", 5),
          paid(uuid(33), "2026-12-04", 5),
          paid(uuid(31), "2026-12-03", 9),
        ],
        createdAt: at(0).toISOString(),
        updatedAt: at(0).toISOString(),
      });
    });

    it("lets only those who were here first end someone's access", async () => {
      const [g, sam, priya] = [uuid(1), uuid(11), uuid(12)];
      await insertGroup(g);
      await insertPerson(sam, g, SAM, 1);
      await insertPerson(priya, g, PRIYA, 2);
      const canEnd = async () => (await service.get(SAM, g)).people.map((p) => p.canEndAccess);
      const cases: Array<[string | null, Date | null, Date | null, boolean]> = [
        [PRIYA, at(20), at(10), true],
        [PRIYA, at(10), at(10), false],
        [PRIYA, at(5), at(10), false],
        [PRIYA, null, at(10), false],
        [PRIYA, at(20), null, false],
        [null, at(20), at(10), false],
      ];
      for (const [userId, theirs, mine, expected] of cases) {
        await member(priya, userId, theirs);
        await member(sam, SAM, mine);
        expect(await canEnd()).toEqual([false, expected]);
      }
    });

    it("orders the list by last use and then id, with each caller's own figures", async () => {
      const groups: Array<[string, number]> = [
        [uuid(3), 5],
        [uuid(4), 9],
        [uuid(2), 5],
        [uuid(1), 1],
      ];
      for (const [i, [id, second]] of groups.entries()) {
        await insertGroup(id, at(second));
        await insertPerson(uuid(10 + i), id, SAM);
      }
      await insertGroup(uuid(5), at(30));
      await insertPerson(uuid(50), uuid(5), TOM);
      // Sam paid 8.25 for Sam alone: cost 8.25, balance zero, so all settled.
      await ds.query(
        `INSERT INTO "split_costs" ("id", "group_id", "what", "amount", "paid_by_id", "spent_on", "method")
         VALUES ($1, $2, 'X', 8.25, $3, '2026-12-01', 'equal')`,
        [uuid(60), uuid(4), uuid(11)],
      );
      await ds.query(
        `INSERT INTO "split_cost_parts" ("cost_id", "person_id", "amount") VALUES ($1, $2, 8.25)`,
        [uuid(60), uuid(11)],
      );
      const line = (id: string, second: number) => ({
        id,
        name: "G",
        currency: "GBP",
        peopleCount: 1,
        costCount: 0,
        yourCost: 0,
        yourBalance: 0,
        allSettled: false,
        lastUsedAt: at(second).toISOString(),
      });
      expect(await service.list(SAM)).toEqual({
        groups: [
          { ...line(uuid(4), 9), costCount: 1, yourCost: 8.25, allSettled: true },
          line(uuid(2), 5),
          line(uuid(3), 5),
          line(uuid(1), 1),
        ],
      });
    });

    it("lists activity newest first then by id, and offers to restore a deleted cost once", async () => {
      const { id, sam } = await trip();
      const { cost } = await service.addCost(SAM, id, add(sam, [sam]));
      await ds.query(`DELETE FROM "split_activity"`);
      await ds.query(`UPDATE "split_costs" SET "deleted_at" = now() WHERE "id" = $1`, [cost.id]);
      const lines: Array<[string, number]> = [
        [uuid(73), 5],
        [uuid(71), 1],
        [uuid(74), 9],
        [uuid(72), 5],
      ];
      for (const [line, second] of lines) {
        await ds.query(
          `INSERT INTO "split_activity" ("id", "group_id", "kind", "by_id", "cost_id", "person_id",
             "what", "amount", "changed", "created_at")
           VALUES ($1, $2, 'costChanged', $3, $4, $3, 'Old', 12.34, '["what"]', $5)`,
          [line, id, sam, cost.id, at(second)],
        );
      }
      const line = (n: number, second: number) => ({
        id: uuid(n),
        kind: "costChanged",
        by: sam,
        costId: cost.id,
        personId: sam,
        what: "Old",
        amount: 12.34,
        changed: ["what"],
        canRestore: false,
        at: at(second).toISOString(),
      });
      expect(await service.activity(SAM, id)).toEqual({
        activity: [{ ...line(74, 9), canRestore: true }, line(72, 5), line(73, 5), line(71, 1)],
      });
    });

    it("lists the newest 200 changes and no more", async () => {
      const { id } = await trip();
      await ds.query(
        `INSERT INTO "split_activity" ("id", "group_id", "kind", "created_at")
         SELECT gen_random_uuid(), $1, 'linkOn', timestamptz '2026-01-01' + n * interval '1 second'
         FROM generate_series(0, $2::int) n`,
        [id, SPLIT_ACTIVITY_LIMIT],
      );
      const { activity } = await service.activity(SAM, id);
      expect(activity).toHaveLength(200);
      expect([activity[0]?.at, activity[199]?.at]).toEqual([
        at(200).toISOString(),
        at(1).toISOString(),
      ]);
    });

    it("shows a guest only what the link may show", async () => {
      const { id, sam, priya, tom } = await trip();
      await member(priya, PRIYA, new Date());
      const { cost } = await service.addCost(
        SAM,
        id,
        add(sam, [sam], {
          method: "shares",
          people: [{ personId: sam, shares: 2 }],
          original: { amount: 11.6, currency: "EUR", rate: 1.16 },
        }),
      );
      const paid = pay(tom, sam);
      await service.addPayment(SAM, id, paid);
      const token = await linkOf(id);
      const other = await trip(TOM);
      const otherToken = await linkOf(other.id, TOM);
      const asked: Array<string> = [];
      const openTo = (who: string) => async (userId: string) => {
        asked.push(userId);
        return userId === who;
      };
      expect(await service.openLink(token, openTo(PRIYA))).toEqual({
        name: "Lisbon",
        currency: "GBP",
        people: [
          { id: sam, name: "Sam", hasLeft: false },
          { id: priya, name: "Priya", hasLeft: false },
          { id: tom, name: "Tom", hasLeft: false },
        ],
        costs: [
          {
            id: cost.id,
            what: "Dinner",
            amount: 10,
            paidBy: sam,
            date: "2026-12-20",
            parts: [{ personId: sam, amount: 10 }],
            original: { amount: 11.6, currency: "EUR", rate: 1.16 },
          },
        ],
        payments: [paid],
      });
      expect(asked.sort()).toEqual([PRIYA, SAM].sort());
      expect((await service.openLink(otherToken, openTo(TOM))).people.map((p) => p.id)).toEqual([
        other.sam,
        other.priya,
        other.tom,
      ]);
      await expect(service.openLink(token, openTo(TOM))).rejects.toMatchObject(missing("Link"));
    });

    it("gives each group its own link, and none before one is made", async () => {
      const first = await trip();
      const second = await trip();
      expect(await service.getLink(SAM, first.id)).toEqual({ link: null });
      const one = await linkOf(first.id);
      expect(await service.getLink(SAM, second.id)).toEqual({ link: null });
      const two = await linkOf(second.id);
      expect(two).not.toBe(one);
      expect(await service.getLink(SAM, second.id)).toEqual({ link: { token: two } });
      expect(await service.turnOnLink(SAM, first.id)).toEqual({ link: { token: one } });
      expect(await service.turnOffLink(SAM, first.id)).toEqual({ link: null });
      expect(await service.turnOffLink(SAM, first.id)).toEqual({ link: null });
      expect(await kinds(first.id)).toEqual(["linkOff", "linkOn"]);
      expect(await service.getLink(SAM, second.id)).toEqual({ link: { token: two } });
    });
  });

  describe("costs that are saved", () => {
    it("keeps the other currency and shares only where they were given", async () => {
      const { id, sam, priya } = await trip();
      const people = [
        { personId: sam, shares: 3, amount: 6 },
        { personId: priya, shares: 1, amount: 4 },
      ];
      const saved = async (method: "equal" | "shares" | "exact") =>
        (await service.addCost(SAM, id, add(sam, [], { method, people }))).cost;
      for (const method of ["equal", "exact"] as const) {
        const cost = await saved(method);
        expect(cost.parts.map((p) => p.shares)).toEqual([null, null]);
        expect(cost.original).toBeNull();
      }
      const shares = await saved("shares");
      const byPerson = new Map(shares.parts.map((p) => [p.personId, p.shares]));
      expect([byPerson.get(sam), byPerson.get(priya)]).toEqual([3, 1]);
      expect(shares.addedBy).toBe(sam);
      const rows: Array<object> = await ds.query(
        `SELECT "original_amount", "original_currency", "rate" FROM "split_costs" WHERE "id" = $1`,
        [shares.id],
      );
      expect(rows).toEqual([{ original_amount: null, original_currency: null, rate: null }]);
    });

    const euros = { amount: 58, currency: "EUR", rate: null };
    it.each<
      [string, Partial<UpdateSplitCostRequest>, Partial<UpdateSplitCostRequest>, Array<string>]
    >([
      ["what it was for", {}, { what: "Lunch" }, ["what"]],
      ["the amount", {}, { amount: 11 }, ["amount"]],
      ["the date", {}, { date: "2026-12-19" }, ["date"]],
      ["the other amount", { original: euros }, { original: { ...euros, amount: 59 } }, ["amount"]],
      [
        "the other currency",
        { original: euros },
        { original: { ...euros, currency: "USD" } },
        ["amount"],
      ],
      [
        // 58.00 at 1.16 to the pound is 50.00.
        "the rate",
        { amount: 50, original: euros },
        { amount: 50, original: { ...euros, rate: 1.16 } },
        ["amount"],
      ],
    ])("says an edit changed %s", async (_, before, after, changed) => {
      const { id, sam, priya } = await trip();
      const first = add(sam, [sam, priya], before);
      await service.addCost(SAM, id, first);
      await service.updateCost(SAM, id, first.id, body(sam, [sam, priya], after), undefined);
      const { activity } = await service.activity(SAM, id);
      expect(activity[0]?.changed).toEqual(changed);
    });

    it("says the split changed when the people, method, shares or typed parts do", async () => {
      const { id, sam, priya, tom } = await trip();
      const first = add(sam, [sam, priya]);
      await service.addCost(SAM, id, first);
      const shares = (a: number, b: number) =>
        body(sam, [], {
          method: "shares",
          people: [
            { personId: sam, shares: a },
            { personId: tom, shares: b },
          ],
        });
      const exact = (a: number, b: number) =>
        body(sam, [], {
          method: "exact",
          people: [
            { personId: sam, amount: a },
            { personId: tom, amount: b },
          ],
        });
      const edits = [body(sam, [sam, tom]), shares(1, 1), shares(2, 1), exact(5, 5), exact(3, 7)];
      for (const edit of edits) {
        await service.updateCost(SAM, id, first.id, edit, undefined);
        expect((await service.activity(SAM, id)).activity[0]?.changed).toEqual(["split"]);
      }
      const before = await lastUsed(id);
      const same = await service.updateCost(SAM, id, first.id, exact(3, 7), undefined);
      expect(same.cost.parts.map((p) => p.amount).sort((a, b) => a - b)).toEqual([3, 7]);
      expect(await count("split_activity", id)).toBe(6);
      expect((await lastUsed(id)).getTime()).toBeGreaterThan(before.getTime());
    });

    it("reads a cost's own parts, by person, when it is put back", async () => {
      const { id } = await trip();
      const people = (await service.get(SAM, id)).people.map((p) => p.id).sort();
      const [low, mid, high] = [people[0] ?? "", people[1] ?? "", people[2] ?? ""];
      const { cost: other } = await service.addCost(SAM, id, add(low, [low, mid]));
      const { cost } = await service.addCost(SAM, id, add(low, [low]));
      await ds.query(`DELETE FROM "split_cost_parts" WHERE "cost_id" = $1`, [cost.id]);
      for (const [person, amount] of [
        [high, 5],
        [low, 2],
        [mid, 3],
      ]) {
        await ds.query(
          `INSERT INTO "split_cost_parts" ("cost_id", "person_id", "amount") VALUES ($1, $2, $3)`,
          [cost.id, person, amount],
        );
      }
      expect(await service.deleteCost(SAM, id, cost.id)).toEqual({ id: cost.id });
      const { cost: back } = await service.restoreCost(SAM, id, cost.id);
      expect(back.parts).toEqual([
        { personId: low, amount: 2, shares: null },
        { personId: mid, amount: 3, shares: null },
        { personId: high, amount: 5, shares: null },
      ]);
      expect(back.id).not.toBe(other.id);
      await service.restoreCost(SAM, id, cost.id);
      expect(await kinds(id)).toEqual(["costRestored", "costDeleted", "costAdded", "costAdded"]);
    });

    it("answers with the person and payment just added", async () => {
      const { id, sam, tom } = await trip();
      const late = { id: randomUUID(), name: "Ali" };
      const { person } = await service.addPerson(SAM, id, late);
      expect([person.id, person.name]).toEqual([late.id, "Ali"]);
      await service.addPayment(SAM, id, pay(tom, sam));
      const second = pay(sam, tom, 7);
      const { payment } = await service.addPayment(SAM, id, second);
      expect(payment).toMatchObject(second);
      expect(await service.deletePayment(SAM, id, second.id)).toEqual({ id: second.id });
    });

    it("compares the names sent again one by one", async () => {
      const sent = {
        id: randomUUID(),
        name: "Flat",
        me: { id: randomUUID(), name: "Sam" },
        people: [
          { id: randomUUID(), name: "Priya" },
          { id: randomUUID(), name: "Tom" },
        ],
      };
      await service.create(SAM, sent);
      const [priya, tom] = sent.people;
      const others = [
        [must(priya, "priya"), { ...must(tom, "tom"), name: "Thomas" }],
        [must(priya, "priya")],
        [must(priya, "priya"), must(tom, "tom"), { id: randomUUID(), name: "Jo" }],
      ];
      for (const people of others) {
        await expect(service.create(SAM, { ...sent, people })).rejects.toMatchObject(DIFFERENT);
      }
      const second = await service.create(SAM, {
        ...sent,
        id: randomUUID(),
        me: { id: randomUUID(), name: "Sam" },
        people: [],
      });
      expect(second.people).toHaveLength(1);
    });
  });

  describe("access and joining", () => {
    it("ends access only for a page read since they joined, and turns a link off if there is one", async () => {
      const { id, sam, priya, tom } = await trip();
      await member(sam, SAM, at(10));
      await member(priya, PRIYA, at(20));
      await member(tom, TOM, at(20));
      await expect(service.endAccess(TOM, id, sam, undefined)).rejects.toMatchObject(
        clash("Only someone who was in the group before them can do this."),
      );
      await expect(service.endAccess(SAM, id, priya, at(19))).rejects.toMatchObject(STALE);
      const { person } = await service.endAccess(SAM, id, priya, at(20));
      expect([person.hasFlump, person.canEndAccess]).toEqual([false, false]);
      expect(await kinds(id)).toEqual(["accessEnded"]);
      await linkOf(id);
      await service.endAccess(SAM, id, tom, at(21));
      expect(await kinds(id)).toEqual(["accessEnded", "linkOff", "linkOn", "accessEnded"]);
      const again = await service.endAccess(SAM, id, tom, undefined);
      expect(again.person.hasFlump).toBe(false);
      expect(await count("split_activity", id)).toBe(4);
    });

    it("lets a guest take a free name, once, and switches the area on", async () => {
      const { id, priya, tom } = await trip();
      const token = await linkOf(id);
      await ds.getRepository(UserProfile).save({ userId: SAM, currency: "EUR" });
      await ds.query(`UPDATE "split_people" SET "name" = NULL WHERE "id" = $1`, [tom]);
      await expect(service.join(PRIYA, { token, personId: tom })).rejects.toMatchObject(
        missing("Person"),
      );
      await expect(service.join(PRIYA, { token, personId: randomUUID() })).rejects.toMatchObject(
        missing("Person"),
      );
      expect(await service.join(PRIYA, { token, personId: priya })).toEqual({ groupId: id });
      await expect(service.join(TOM, { token, personId: priya })).rejects.toMatchObject(
        clash("Somebody with a Flump account already has this place."),
      );
      const profile = await ds.getRepository(UserProfile).findOneByOrFail({ userId: PRIYA });
      expect(profile.enabledPages).toContain("splitCosts");
      const owner = await ds.getRepository(UserProfile).findOneByOrFail({ userId: SAM });
      expect(owner.enabledPages ?? []).not.toContain("splitCosts");
    });

    it("leaves a profile alone when the area is already on, under the profile's lock", async () => {
      const { id, priya } = await trip();
      const token = await linkOf(id);
      await ds
        .getRepository(UserProfile)
        .save({ userId: PRIYA, enabledPages: ["budget", "splitCosts"] });
      const before = await ds.getRepository(UserProfile).findOneByOrFail({ userId: PRIYA });
      const joined = await whileLocked(
        `SELECT 1 FROM "user_profiles" WHERE "user_id" = $1 FOR SHARE`,
        [PRIYA],
        () => service.join(PRIYA, { token, personId: priya }),
      );
      expect(joined).toMatchObject({ waited: true, value: { groupId: id } });
      const after = await ds.getRepository(UserProfile).findOneByOrFail({ userId: PRIYA });
      expect(after.updatedAt).toEqual(before.updatedAt);
      expect(after.enabledPages).toEqual(["budget", "splitCosts"]);
    });

    it.each(["group", "person"])(
      "stamps a join after everything the %s has had",
      async (latest) => {
        const { id, priya } = await trip();
        const token = await linkOf(id);
        const early = new Date(Date.UTC(2090, 0, 1));
        const late = new Date(Date.UTC(2091, 0, 1));
        await ds.query(`UPDATE "split_groups" SET "last_used_at" = $1 WHERE "id" = $2`, [
          latest === "group" ? late : early,
          id,
        ]);
        await ds.query(`UPDATE "split_people" SET "updated_at" = $1 WHERE "id" = $2`, [
          latest === "person" ? late : early,
          priya,
        ]);
        await service.join(PRIYA, { token, personId: priya });
        const joined = new Date(late.getTime() + 1);
        const rows: Array<object> = await ds.query(
          `SELECT "joined_at", "updated_at", "has_left" FROM "split_people" WHERE "id" = $1`,
          [priya],
        );
        expect(rows).toEqual([{ joined_at: joined, updated_at: joined, has_left: false }]);
        expect((await service.activity(SAM, id)).activity[0]).toMatchObject({
          kind: "personJoined",
          at: joined.toISOString(),
        });
        expect(await lastUsed(id)).toEqual(joined);
      },
    );

    it("joins the group of the link used", async () => {
      const first = await trip();
      await linkOf(first.id);
      const second = await trip();
      const token = await linkOf(second.id);
      expect(await service.join(PRIYA, { token, personId: second.priya })).toEqual({
        groupId: second.id,
      });
      expect(await service.join(PRIYA, { token, personId: second.tom })).toEqual({
        groupId: second.id,
      });
    });
  });

  describe("locks", () => {
    it("reads alongside other readers without marking the group used", async () => {
      const { id } = await trip();
      const before = await lastUsed(id);
      const reads: Array<() => Promise<object>> = [
        () => service.get(SAM, id),
        () => service.activity(SAM, id),
        () => service.getLink(SAM, id),
      ];
      for (const read of reads) {
        const result = await whileLocked(SHARE_GROUP, [id], () => read());
        expect([result.waited, result.error]).toEqual([false, undefined]);
      }
      expect(await lastUsed(id)).toEqual(before);
    });

    it("makes a read wait for a change, and a change wait for a read", async () => {
      const { id } = await trip();
      const token = await linkOf(id);
      const read = await whileLocked(UPDATE_GROUP, [id], () => service.get(SAM, id));
      expect([read.waited, read.error]).toEqual([true, undefined]);
      const guest = await whileLocked(UPDATE_GROUP, [id], () =>
        service.openLink(token, async () => true),
      );
      expect([guest.waited, guest.error]).toEqual([true, undefined]);
      const write = await whileLocked(SHARE_GROUP, [id], () =>
        service.updateGroup(SAM, id, { name: "Porto" }, undefined),
      );
      expect([write.waited, write.value?.name]).toEqual([true, "Porto"]);
    });

    it("refuses someone who left, or a group that went, while they waited", async () => {
      const left = await trip();
      const gone = await trip();
      const out = await whileLocked(UPDATE_GROUP, [left.id], () => service.get(SAM, left.id), [
        [`UPDATE "split_people" SET "member_user_id" = NULL WHERE "id" = $1`, [left.sam]],
      ]);
      expect(out.error).toMatchObject(missing("Group"));
      const deleted = await whileLocked(UPDATE_GROUP, [gone.id], () => service.get(SAM, gone.id), [
        [`DELETE FROM "split_groups" WHERE "id" = $1`, [gone.id]],
      ]);
      expect(deleted.error).toMatchObject(missing("Group"));
    });

    it("refuses a link turned off while the guest waited", async () => {
      const { id, priya } = await trip();
      const token = await linkOf(id);
      const result = await whileLocked(
        UPDATE_GROUP,
        [id],
        () => service.join(PRIYA, { token, personId: priya }),
        [[`DELETE FROM "split_links" WHERE "group_id" = $1`, [id]]],
      );
      expect(result.error).toMatchObject(missing("Link"));
      expect((await service.get(SAM, id)).people[1]?.hasFlump).toBe(false);
    });
  });
});
