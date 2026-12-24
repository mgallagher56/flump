import "reflect-metadata";
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  PreconditionFailedException,
} from "@nestjs/common";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { cliDataSourceOptions } from "../../data-source.options";
import { PayHistoryEntry } from "../../entities/pay-history-entry.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { AddPayHistory1798590000000 } from "../../migrations/AddPayHistory1798590000000";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { must } from "../../testing/must";
import { undoPayChangeIn } from "./pay-history-writes";
import { PayHistoryService } from "./pay-history.service";
import { PayHoursService } from "./pay-hours.service";
import { updateProfileIn } from "./profile-writes";

// The pay history against real Postgres. Same throwaway-database rules as
// migrations.integration.spec.ts (this suite DROPs the public schema).
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PERSON = "user_pay_history";
const OTHER = "user_pay_history_other";

const monthIs = (month: string) => vi.setSystemTime(new Date(`${month}-15T12:00:00Z`));

describe.skipIf(resolveDbTestMode(process.env) === "skip")("pay history (real Postgres)", () => {
  let ds: DataSource;
  let service: PayHistoryService;

  const save = (body: Parameters<typeof updateProfileIn>[2]) =>
    ds.transaction((em) => updateProfileIn(em, PERSON, body));
  /** Saves an edit and undoes it, as a set of changes from an AI app is undone. */
  const saveThenUndo = async (edit: { annualSalary: number }, between = async () => {}) => {
    const { payHistory, before } = await save(edit);
    await between();
    await ds.transaction(async (em) => {
      const body = { annualSalary: before.annualSalary };
      await updateProfileIn(em, PERSON, body, undefined, { recordPay: false });
      if (payHistory) {
        await undoPayChangeIn(em, PERSON, payHistory);
      }
    });
  };
  const hasLine = async () =>
    service.hasLine(
      PERSON,
      await ds.getRepository(UserProfile).findOneByOrFail({ userId: PERSON }),
    );
  const history = async () =>
    (await service.list(PERSON)).entries.map((e) => [e.startMonth, e.kind, e.amount, e.current]);
  const seed = (profile: Partial<UserProfile>) =>
    ds
      .getRepository(UserProfile)
      .save(
        ds
          .getRepository(UserProfile)
          .create({ userId: PERSON, onboardingCompleted: true, ...profile }),
      );
  const putRight = async () => {
    const current = must((await service.list(PERSON)).entries.at(-1), "current row");
    return service.update(PERSON, current.id, { correction: true }, new Date(current.updatedAt));
  };
  const insert = (month: string | null, kind = "salary") =>
    ds.query(
      `INSERT INTO "pay_history" ("user_id", "start_month", "kind", "amount") VALUES ($1, $2, $3, 1)`,
      [PERSON, month, kind],
    );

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
    service = new PayHistoryService(ds);
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  beforeEach(async () => {
    monthIs("2026-12");
    await ds.query(`DELETE FROM "pay_history"`);
    await ds.query(`DELETE FROM "user_profiles" WHERE "user_id" IN ($1, $2)`, [PERSON, OTHER]);
  });

  afterAll(async () => {
    vi.useRealTimers();
    if (ds?.isInitialized) {
      await ds.destroy();
    }
  });

  it("keeps the old pay with the first change, then one row for each month pay changed", async () => {
    await seed({ annualSalary: 30_000 });
    await save({ annualSalary: 32_000 });
    expect(await history()).toEqual([
      [null, "salary", 30_000, false],
      ["2026-12", "salary", 32_000, true],
    ]);
    await save({ annualSalary: 32_500.5 });
    monthIs("2027-04");
    await save({ annualSalary: 34_000 });
    expect(await history()).toEqual([
      [null, "salary", 30_000, false],
      ["2026-12", "salary", 32_500.5, false],
      ["2027-04", "salary", 34_000, true],
    ]);
  });

  it("knows a line can be drawn once two months with the same kind of pay are saved", async () => {
    await seed({ annualSalary: 30_000 });
    expect(await hasLine()).toBe(false);
    await save({ annualSalary: 32_000 });
    expect(await hasLine()).toBe(false);
    monthIs("2027-04");
    await save({ annualSalary: 34_000 });
    expect(await hasLine()).toBe(true);
  });

  it("adds nothing for a save that leaves pay as it was", async () => {
    await seed({ annualSalary: 30_000 });
    await save({ annualSalary: 30_000, pensionPercent: 6 });
    expect(await history()).toEqual([]);
  });

  it("dates a change from the month sent, and refuses one to come or before the pay now", async () => {
    await seed({ annualSalary: 30_000 });
    await save({ annualSalary: 32_000, payPaidFrom: "2026-09" });
    await expect(save({ annualSalary: 33_000, payPaidFrom: "2026-08" })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(save({ annualSalary: 33_000, payPaidFrom: "2027-01" })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(await history()).toEqual([
      [null, "salary", 30_000, false],
      ["2026-09", "salary", 32_000, true],
    ]);
    // A refused month refuses the whole save.
    const profile = await ds.getRepository(UserProfile).findOneByOrFail({ userId: PERSON });
    expect(profile.annualSalary).toBe(32_000);
  });

  it("puts the row right for a correction, which takes no month", async () => {
    await seed({ annualSalary: 30_000 });
    await save({ annualSalary: 23_000, payPaidFrom: "2026-10" });
    await save({ annualSalary: 32_000, payCorrection: true });
    const corrected = [
      [null, "salary", 30_000, false],
      ["2026-10", "salary", 32_000, true],
    ];
    expect(await history()).toEqual(corrected);
    await expect(
      save({ annualSalary: 33_000, payCorrection: true, payPaidFrom: "2026-11" }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(await history()).toEqual(corrected);
  });

  it("puts the history back exactly when a change is undone", async () => {
    await seed({ annualSalary: 30_000 });
    // The first change of all.
    await saveThenUndo({ annualSalary: 31_000 });
    expect(await history()).toEqual([]);

    await save({ annualSalary: 32_000 });
    const before = await history();
    // Replaces December's row, takes it out by going back to the old pay, and changes nothing.
    for (const annualSalary of [40_000, 30_000, 32_000]) {
      await saveThenUndo({ annualSalary });
      expect(await history()).toEqual(before);
    }
    monthIs("2027-01");
    await saveThenUndo({ annualSalary: 35_000 });
    expect(await history()).toEqual(before);

    // Pay cleared, then the same pay proposed and undone: the row was there before the change.
    await save({ annualSalary: null });
    const cleared = await history();
    await saveThenUndo({ annualSalary: 32_000 });
    expect(await history()).toEqual(cleared);
    expect(cleared.map((row) => row[2])).toEqual([30_000, 32_000]);
  });

  it("keeps the months the person gave when a change is undone after them", async () => {
    await seed({ annualSalary: 30_000 });
    await saveThenUndo({ annualSalary: 40_000 }, async () => {
      const [before] = (await service.list(PERSON)).entries;
      await service.update(PERSON, must(before, "pay before").id, { startMonth: "2022-04" });
      await service.create(PERSON, { kind: "salary", amount: 20_000, startMonth: "2020-01" });
    });
    expect(await history()).toEqual([
      ["2020-01", "salary", 20_000, false],
      ["2022-04", "salary", 30_000, true],
    ]);
  });

  it("leaves no history when a change is undone after only the new pay was given a month", async () => {
    await seed({ annualSalary: 30_000 });
    await saveThenUndo({ annualSalary: 40_000 }, async () => {
      const added = (await service.list(PERSON)).entries.at(-1);
      await service.update(PERSON, must(added, "new pay").id, { startMonth: "2026-09" });
    });
    expect(await history()).toEqual([]);
  });

  it("gives the restored pay its month back when the change undone had put it right", async () => {
    await seed({ annualSalary: 30_000 });
    await service.create(PERSON, { kind: "salary", amount: 30_000, startMonth: "2024-04" });
    await saveThenUndo({ annualSalary: 40_000 }, async () => {
      await putRight();
    });
    expect(await history()).toEqual([["2024-04", "salary", 30_000, true]]);
  });

  it("drops the oldest pay when a change passes the most kept", async () => {
    await seed({ annualSalary: 30_000 });
    await ds.query(
      `INSERT INTO "pay_history" ("user_id", "start_month", "kind", "amount")
       SELECT $1, date '2010-01-01' + make_interval(months => n), 'salary', 29901 + n
       FROM generate_series(0, 99) n`,
      [PERSON],
    );
    await save({ annualSalary: 40_000 });
    const rows = await history();
    expect(rows).toHaveLength(100);
    expect(rows[0]).toEqual(["2010-02", "salary", 29_902, false]);
    expect(rows.at(-1)).toEqual(["2026-12", "salary", 40_000, true]);
  });

  it("stamps the row a save adds or changes with the profile's own time", async () => {
    await seed({ annualSalary: 30_000 });
    const added = (await save({ annualSalary: 40_000 })).saved;
    const row = must((await service.list(PERSON)).entries.at(-1), "row");
    expect([row.createdAt, row.updatedAt]).toEqual([
      added.updatedAt.toISOString(),
      added.updatedAt.toISOString(),
    ]);
    const changed = (await save({ annualSalary: 41_000 })).saved;
    const same = must((await service.list(PERSON)).entries.at(-1), "row");
    expect([same.createdAt, same.updatedAt]).toEqual([
      row.createdAt,
      changed.updatedAt.toISOString(),
    ]);
    // Put back as it was: the earlier row is current again, and this save did not touch it.
    const back = (await save({ annualSalary: 30_000 })).saved;
    const earlier = must((await service.list(PERSON)).entries.at(-1), "row");
    expect(earlier.updatedAt).not.toBe(back.updatedAt.toISOString());
  });

  it("keeps pay cleared before there was a history, and dates what comes next", async () => {
    await seed({ annualSalary: 30_000 });
    await save({ annualSalary: null });
    monthIs("2027-03");
    await save({ annualSalary: 35_000 });
    expect(await history()).toEqual([
      [null, "salary", 30_000, false],
      ["2027-03", "salary", 35_000, true],
    ]);
  });

  it("asks when the earlier pay with no month began before adding more", async () => {
    await seed({ annualSalary: 30_000 });
    await save({ annualSalary: 32_000 });
    const older = { startMonth: "2020-01", kind: "salary", amount: 28_000 } as const;
    await expect(service.create(PERSON, older)).rejects.toThrow(
      "Add the month your earlier pay began first.",
    );
    const undated = must((await service.list(PERSON)).entries[0], "undated row");
    await service.update(PERSON, undated.id, { startMonth: "2022-04" });
    await service.create(PERSON, older);
    expect((await history()).map((row) => row[0])).toEqual(["2020-01", "2022-04", "2026-12"]);
  });

  it("counts set-up as one answer", async () => {
    await seed({ onboardingCompleted: false });
    await save({ monthlyTakeHome: 2000 });
    monthIs("2027-01");
    await save({ annualSalary: 30_000 });
    expect(await history()).toEqual([[null, "salary", 30_000, true]]);
  });

  it("keeps each change of pay once set-up was left with Save and exit", async () => {
    await seed({ onboardingCompleted: false, introsSeen: [] });
    await save({ annualSalary: 30_000, introsSeen: ["setup"] });
    monthIs("2027-01");
    await save({ annualSalary: 40_000 });
    expect(await history()).toEqual([
      [null, "salary", 30_000, false],
      ["2027-01", "salary", 40_000, true],
    ]);
  });

  it("holds the hourly rate, and logged hours add nothing", async () => {
    await seed({ payBasis: "hourly", hourlyRate: 15, usualHoursAWeek: 20, annualSalary: 15_600 });
    await save({ hourlyRate: 16 });
    const before = await history();
    expect(before).toEqual([
      [null, "hourly", 15, false],
      ["2026-12", "hourly", 16, true],
    ]);
    await new PayHoursService(ds).create(PERSON, {
      periodStart: "2026-12-07",
      periodEnd: "2026-12-13",
      hours: 40,
    });
    // £16 x 40 x 52 = £33,280: the salary moved with the hours, the pay did not.
    const profile = await ds.getRepository(UserProfile).findOneByOrFail({ userId: PERSON });
    expect(profile.annualSalary).toBe(33_280);
    expect(await history()).toEqual(before);
  });

  it("takes the month pay now began, then earlier pay, for a profile with no history", async () => {
    await seed({ annualSalary: 30_000 });
    const earlier = { startMonth: "2023-04", kind: "salary", amount: 26_000 } as const;
    await expect(service.create(PERSON, earlier)).rejects.toBeInstanceOf(ConflictException);
    await service.create(PERSON, { startMonth: "2025-04", kind: "salary", amount: 30_000 });
    await service.create(PERSON, earlier);
    expect(await history()).toEqual([
      ["2023-04", "salary", 26_000, false],
      ["2025-04", "salary", 30_000, true],
    ]);
    await expect(
      service.create(PERSON, { ...earlier, startMonth: "2025-05" }),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(service.create(PERSON, earlier)).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.create(PERSON, { ...earlier, startMonth: "2027-01" }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("changes only the month of the pay held now, and removes only earlier pay", async () => {
    await seed({ annualSalary: 30_000 });
    await save({ annualSalary: 32_000 });
    const [first, current] = (await service.list(PERSON)).entries;
    const firstId = must(first, "first row").id;
    const currentId = must(current, "current row").id;
    await expect(service.update(PERSON, currentId, { amount: 1 })).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(service.remove(PERSON, currentId)).rejects.toBeInstanceOf(ConflictException);
    const readAt = new Date(must(current, "current row").updatedAt);
    await service.update(PERSON, currentId, { startMonth: "2026-10" }, readAt);
    await expect(
      service.update(PERSON, currentId, { startMonth: "2026-09" }, readAt),
    ).rejects.toBeInstanceOf(PreconditionFailedException);
    await service.update(PERSON, firstId, { startMonth: "2024-01", amount: 29_000 });
    await expect(service.update(PERSON, firstId, { startMonth: "2026-11" })).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(await history()).toEqual([
      ["2024-01", "salary", 29_000, false],
      ["2026-10", "salary", 32_000, true],
    ]);
    await expect(service.remove(OTHER, firstId)).rejects.toBeInstanceOf(NotFoundException);
    await service.remove(PERSON, firstId);
    expect(await history()).toEqual([["2026-10", "salary", 32_000, true]]);
  });

  it("joins a pay typed by mistake to the one that put it right", async () => {
    await seed({ annualSalary: 23_000 });
    await save({ annualSalary: 32_000 });
    await putRight();
    // 23,000 was the mistake and had no month, so neither has the pay that put it right.
    expect(await history()).toEqual([[null, "salary", 32_000, true]]);

    monthIs("2027-04");
    await save({ annualSalary: 330_000 });
    monthIs("2027-05");
    await save({ annualSalary: 32_000 });
    await putRight();
    // Back to the pay before the mistake: one row, as it was.
    expect(await history()).toEqual([[null, "salary", 32_000, true]]);
  });

  it("does not join pay a second change that month has already put right", async () => {
    await seed({ annualSalary: 30_000 });
    await save({ annualSalary: 23_000 });
    await save({ annualSalary: 32_000 });
    const [first, current] = (await service.list(PERSON)).entries;
    for (const row of [must(first, "first row"), must(current, "current row")]) {
      await expect(service.update(PERSON, row.id, { correction: true })).rejects.toBeInstanceOf(
        ConflictException,
      );
    }
    expect(await history()).toEqual([
      [null, "salary", 30_000, false],
      ["2026-12", "salary", 32_000, true],
    ]);
  });

  it("refuses a second row with no month, a part month and an unknown kind in the database", async () => {
    await insert(null);
    await expect(insert(null)).rejects.toThrow("IDX_pay_history_user_month");
    await expect(insert("2026-04-02")).rejects.toThrow("CHK_pay_history_month");
    await expect(insert("2026-04-01", "bonus")).rejects.toThrow("CHK_pay_history_kind");
  });

  it("holds one history when two changes are saved at once", async () => {
    await seed({ annualSalary: 30_000 });
    await Promise.all([
      save({ annualSalary: 31_000, payPaidFrom: "2026-11" }),
      save({ annualSalary: 32_000 }),
    ]).catch(() => undefined);
    const rows = await ds.getRepository(PayHistoryEntry).findBy({ userId: PERSON });
    expect(rows.filter((row) => row.startMonth === null).map((row) => row.amount)).toEqual([
      30_000,
    ]);
    const profile = await ds.getRepository(UserProfile).findOneByOrFail({ userId: PERSON });
    const last = must((await service.list(PERSON)).entries.at(-1), "last row");
    expect([last.current, last.amount]).toEqual([true, profile.annualSalary]);
  });

  it("waits for a save in progress, so the pay and its history agree", async () => {
    await seed({ annualSalary: 30_000 });
    let read: ReturnType<typeof history> | undefined;
    await ds.transaction(async (em) => {
      await updateProfileIn(em, PERSON, { annualSalary: 32_000 });
      read = history();
      await vi.waitFor(async () => {
        const waiting = await ds.query(
          `SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`,
        );
        expect(waiting).toHaveLength(1);
      });
    });
    expect(await read).toEqual([
      [null, "salary", 30_000, false],
      ["2026-12", "salary", 32_000, true],
    ]);
  });

  it("refuses to revert while a row exists, then reverts and applies again", async () => {
    await seed({ annualSalary: 30_000 });
    await save({ annualSalary: 32_000 });
    const migration = new AddPayHistory1798590000000();
    const run = (step: "up" | "down") =>
      ds.transaction(async (em) => migration[step](must(em.queryRunner, "query runner")));
    await expect(run("down")).rejects.toThrow("pay_history has rows");
    await ds.query(`DELETE FROM "pay_history"`);
    await run("down");
    await run("down");
    await run("up");
    await run("up");
    expect(await history()).toEqual([]);
  });
});
