import "reflect-metadata";
import type { CreatePayHoursRequest, PayHoursListResponse } from "@flump/api-contract";
import { ConflictException, NotFoundException } from "@nestjs/common";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { cliDataSourceOptions } from "../../data-source.options";
import { PayHoursEntry } from "../../entities/pay-hours-entry.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { must } from "../../testing/must";
import { PayHoursService } from "./pay-hours.service";

// The hours log against real Postgres: the column types, the checks and the profile lock. Same
// throwaway-database rules as migrations.integration.spec.ts (this suite DROPs the public schema):
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:56330/flump_hours_test \
//     bunx vitest run src/modules/profile/pay-hours.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PERSON = ["user", "hours", String(Date.now())].join("_");
const OTHER = `${PERSON}_other`;
/** Every stretch below has ended by then (create refuses one still to come). */
const NOW = new Date("2027-03-01T12:00:00Z");

describe.skipIf(resolveDbTestMode(process.env) === "skip")("hours log (real Postgres)", () => {
  let ds: DataSource;
  let service: PayHoursService;
  let add: (body: CreatePayHoursRequest) => Promise<PayHoursListResponse>;
  const logTwoWeeks = async () => {
    await add({ periodStart: "2026-12-07", periodEnd: "2026-12-13", hours: 30 });
    return add({ periodStart: "2026-12-14", periodEnd: "2026-12-20", hours: 40.5 });
  };

  beforeAll(async () => {
    assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
    ds = new DataSource({
      ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL }),
      migrations: [],
      synchronize: false,
      migrationsRun: false,
    });
    await ds.initialize();
    await resetToMigrated(ds);
    service = new PayHoursService(ds);
    add = (body) => service.create(PERSON, body, NOW);
  });

  beforeEach(async () => {
    await ds.getRepository(PayHoursEntry).delete({ userId: PERSON });
    await ds.getRepository(UserProfile).delete({ userId: PERSON });
    // £15 an hour, 20 usual hours: £15 x 20 x 52 = £15,600, with a typed take-home.
    await ds.getRepository(UserProfile).save(
      ds.getRepository(UserProfile).create({
        userId: PERSON,
        payBasis: "hourly",
        hourlyRate: 15,
        usualHoursAWeek: 20,
        annualSalary: 15_600,
        monthlyTakeHome: 1100,
      }),
    );
  });

  afterAll(async () => {
    if (ds?.isInitialized) {
      await ds.destroy();
    }
  });

  it("logs two weeks, then saves the average, the salary and clears the take-home", async () => {
    const result = await logTwoWeeks();
    // 70.5 hours over 14 days x 7 = 35.25 hours a week; £15 x 35.25 x 52 = £27,495.
    expect(result.loggedHoursAWeek).toBe(35.25);
    expect(result.entries.map((e) => [e.periodStart, e.periodEnd, e.hours])).toEqual([
      ["2026-12-14", "2026-12-20", 40.5],
      ["2026-12-07", "2026-12-13", 30],
    ]);
    const profile = await ds.getRepository(UserProfile).findOneByOrFail({ userId: PERSON });
    expect(profile.loggedHoursAWeek).toBe(35.25);
    expect(profile.annualSalary).toBe(27_495);
    expect(profile.monthlyTakeHome).toBeNull();
  });

  it("refuses a stretch that overlaps one already logged, by a single day", async () => {
    await logTwoWeeks();
    await expect(
      add({ periodStart: "2026-12-20", periodEnd: "2026-12-26", hours: 1 }),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      add({ periodStart: "2026-12-01", periodEnd: "2026-12-07", hours: 1 }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(await ds.getRepository(PayHoursEntry).countBy({ userId: PERSON })).toBe(2);
  });

  it("two adds of the same week at once: one is saved, the other refused", async () => {
    await logTwoWeeks();
    const results = await Promise.allSettled([
      add({ periodStart: "2026-12-21", periodEnd: "2026-12-27", hours: 10 }),
      add({ periodStart: "2026-12-21", periodEnd: "2026-12-27", hours: 12 }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    const refused = results.find((r) => r.status === "rejected");
    // A 409 from the overlap check (the profile lock queues the second add), never a 500.
    expect(refused?.status === "rejected" && refused.reason).toBeInstanceOf(ConflictException);
    expect(await ds.getRepository(PayHoursEntry).countBy({ userId: PERSON })).toBe(3);
  });

  it("the database refuses a stretch over 31 days or more hours than its days hold", async () => {
    const repo = ds.getRepository(PayHoursEntry);
    await expect(
      repo.insert({ userId: PERSON, periodStart: "2027-01-01", periodEnd: "2027-02-01", hours: 1 }),
    ).rejects.toThrow(/CHK_pay_hours_bounds/);
    await expect(
      repo.insert({
        userId: PERSON,
        periodStart: "2027-01-01",
        periodEnd: "2027-01-01",
        hours: 24.01,
      }),
    ).rejects.toThrow(/CHK_pay_hours_bounds/);
  });

  it("never removes another person's stretch", async () => {
    await ds
      .getRepository(UserProfile)
      .save(ds.getRepository(UserProfile).create({ userId: OTHER, payBasis: "salary" }));
    const { entries } = await service.create(
      OTHER,
      { periodStart: "2026-11-02", periodEnd: "2026-11-08", hours: 9 },
      NOW,
    );
    const theirs = must(entries[0], "the other person's stretch");
    await expect(service.remove(PERSON, theirs.id)).rejects.toBeInstanceOf(NotFoundException);
    expect(await ds.getRepository(PayHoursEntry).countBy({ id: theirs.id })).toBe(1);
  });

  it("removing every stretch goes back to the usual hours", async () => {
    await logTwoWeeks();
    const { entries } = await service.list(PERSON);
    let last = { entries, loggedHoursAWeek: 1 as number | null };
    for (const entry of entries) {
      last = await service.remove(PERSON, entry.id);
    }
    expect(last).toEqual({ entries: [], loggedHoursAWeek: null });
    const profile = await ds.getRepository(UserProfile).findOneByOrFail({ userId: PERSON });
    // Usual 20 hours: £15,600.
    expect(profile.annualSalary).toBe(15_600);
    expect(profile.loggedHoursAWeek).toBeNull();
  });
});
