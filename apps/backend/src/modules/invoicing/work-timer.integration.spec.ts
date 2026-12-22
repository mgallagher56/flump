import "reflect-metadata";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { cliDataSourceOptions } from "../../data-source.options";
import { Invoice } from "../../entities/invoice.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { WorkTimer } from "../../entities/work-timer.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { must } from "../../testing/must";
import { WorkTimerService } from "./work-timer.service";

// The work timer against real Postgres: the one-timer index, the stop transaction and the entry
// link. Same throwaway-database rules as migrations.integration.spec.ts (this suite DROPs the
// public schema):
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/flump_test \
//     bunx vitest run src/modules/invoicing/work-timer.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PERSON = ["user", "timer", String(Date.now())].join("_");
const OTHER = `${PERSON}_other`;
// 23:30 UK time on 21 Dec (GMT): a timer started then and stopped after midnight is dated the 21st.
const NOW = new Date("2026-12-21T23:30:00Z");
const MINUTE = 60_000;
const at = (minutes: number) => new Date(NOW.getTime() + minutes * MINUTE);

describe.skipIf(resolveDbTestMode(process.env) === "skip")("work timer (real Postgres)", () => {
  let ds: DataSource;
  let service: WorkTimerService;

  const entries = () => ds.getRepository(WorkLogEntry);
  const timers = () => ds.getRepository(WorkTimer);
  const runningId = async (userId = PERSON) => (await timers().findOneByOrFail({ userId })).id;
  const addEntry = (fields: Partial<WorkLogEntry> = {}) =>
    entries().save(
      entries().create({
        userId: PERSON,
        date: "2026-12-20",
        description: "Logo design",
        hoursWorked: 1.5,
        hourlyRate: 36,
        amount: 54,
        clientName: "Acme",
        incomeSource: "self-employed",
        invoiceId: null,
        notes: null,
        ...fields,
      }),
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
    service = new WorkTimerService(ds);
  });

  beforeEach(async () => {
    await ds.query(`DELETE FROM "work_timers"`);
    await ds.query(`DELETE FROM "work_log_entries"`);
    await ds.query(`DELETE FROM "invoices"`);
  });

  afterAll(async () => {
    if (ds?.isInitialized) {
      await ds.destroy();
    }
  });

  it("starts, reads back and stops a new task into a new entry dated the UK start day", async () => {
    const started = await service.start(
      PERSON,
      { description: " Website copy ", clientName: " Acme ", hourlyRate: 36 },
      NOW,
    );
    expect(started.timer).toMatchObject({
      description: "Website copy",
      clientName: "Acme",
      hourlyRate: 36,
      workLogEntryId: null,
      startedAt: NOW.toISOString(),
    });
    expect((await service.get(PERSON)).timer?.id).toBe(started.timer?.id);
    expect((await service.get(OTHER)).timer).toBeNull();

    // 1 h 15 m = 1.25 h; 1.25 x £36 = £45.00. Stopped at 00:45 on the 22nd, dated the 21st.
    const stopped = await service.stop(PERSON, { id: await runningId() }, at(75));
    expect(stopped.savedAs).toBe("created");
    expect(stopped.hoursAdded).toBe(1.25);
    expect(stopped.entry).toMatchObject({
      date: "2026-12-21",
      description: "Website copy",
      clientName: "Acme",
      hoursWorked: 1.25,
      hourlyRate: 36,
      amount: 45,
      invoiceId: null,
    });
    expect(await timers().count()).toBe(0);
    expect((await service.get(PERSON)).timer).toBeNull();
  });

  it("allows one timer at a time per person, while another person runs their own", async () => {
    await service.start(PERSON, { description: "A", hourlyRate: 10 }, NOW);
    await expect(
      service.start(PERSON, { description: "B", hourlyRate: 10 }, NOW),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.start(OTHER, { description: "C", hourlyRate: 10 }, NOW),
    ).resolves.toMatchObject({ timer: { description: "C" } });
    await expect(
      Promise.all([
        service.start(`${PERSON}_race`, { description: "D", hourlyRate: 10 }, NOW),
        service.start(`${PERSON}_race`, { description: "E", hourlyRate: 10 }, NOW),
      ]),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(await timers().count({ where: { userId: `${PERSON}_race` } })).toBe(1);
  });

  it("adds the time to the entry it was started from", async () => {
    const entry = await addEntry();
    const started = await service.start(PERSON, { workLogEntryId: entry.id }, NOW);
    expect(started.timer).toMatchObject({
      description: "Logo design",
      clientName: "Acme",
      hourlyRate: 36,
      workLogEntryId: entry.id,
    });
    // 20 m = 0.33 h; 1.5 + 0.33 = 1.83 h; 1.83 x £36 = £65.88.
    const stopped = await service.stop(PERSON, { id: await runningId() }, at(20));
    expect(stopped.savedAs).toBe("added");
    expect(stopped.hoursAdded).toBe(0.33);
    expect(stopped.entry).toMatchObject({ id: entry.id, hoursWorked: 1.83, amount: 65.88 });
    expect(await entries().count()).toBe(1);
  });

  it("refuses to start from an entry on an issued invoice, or from someone else's", async () => {
    const invoice = await ds.getRepository(Invoice).save(
      ds.getRepository(Invoice).create({
        userId: PERSON,
        invoiceNumber: "INV-0001",
        status: "issued",
        clientName: "Acme",
        issueDate: "2026-12-20",
        dueDate: "2027-01-19",
        subtotal: 54,
        vatRatePct: null,
        vatAmount: 0,
        total: 54,
      }),
    );
    const billed = await addEntry({ invoiceId: invoice.id });
    await expect(service.start(PERSON, { workLogEntryId: billed.id }, NOW)).rejects.toBeInstanceOf(
      ConflictException,
    );
    const mine = await addEntry();
    await expect(service.start(OTHER, { workLogEntryId: mine.id }, NOW)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(await timers().count()).toBe(0);
  });

  it("saves a new entry when the chosen entry was invoiced or deleted while the timer ran", async () => {
    const entry = await addEntry();
    await service.start(PERSON, { workLogEntryId: entry.id }, NOW);
    const invoice = await ds.getRepository(Invoice).save(
      ds.getRepository(Invoice).create({
        userId: PERSON,
        invoiceNumber: "INV-0002",
        status: "issued",
        clientName: "Acme",
        issueDate: "2026-12-21",
        dueDate: "2027-01-20",
        subtotal: 54,
        vatRatePct: null,
        vatAmount: 0,
        total: 54,
      }),
    );
    await entries().update({ id: entry.id }, { invoiceId: invoice.id });
    const stopped = await service.stop(PERSON, { id: await runningId() }, at(60));
    expect(stopped.savedAs).toBe("created");
    expect(stopped.entry.id).not.toBe(entry.id);
    expect(stopped.entry).toMatchObject({ description: "Logo design", hoursWorked: 1 });
    expect((await entries().findOneByOrFail({ id: entry.id })).hoursWorked).toBe(1.5);

    const second = await addEntry();
    await service.start(PERSON, { workLogEntryId: second.id }, NOW);
    await entries().delete({ id: second.id });
    expect((await timers().findOneByOrFail({ userId: PERSON })).workLogEntryId).toBeNull();
    const again = await service.stop(PERSON, { id: await runningId() }, at(30));
    expect(again).toMatchObject({ savedAs: "created", hoursAdded: 0.5 });
  });

  it("takes a start up to 24 hours back and a stop time sent by a device", async () => {
    const started = await service.start(
      PERSON,
      { description: "Earlier", hourlyRate: 20, startedAt: at(-24 * 60).toISOString() },
      NOW,
    );
    expect(started.timer?.startedAt).toBe(at(-24 * 60).toISOString());
    // Stopped on a device at 23:00, sent at 23:30: 24 h - 30 m = 23.5 h.
    const stopped = await service.stop(
      PERSON,
      { id: await runningId(), stoppedAt: at(-30).toISOString() },
      NOW,
    );
    expect(stopped.hoursAdded).toBe(23.5);
    expect(stopped.entry.date).toBe("2026-12-20");
  });

  it("refuses start and stop times outside the rules", async () => {
    await expect(
      service.start(
        PERSON,
        { description: "Too early", hourlyRate: 20, startedAt: at(-24 * 60 - 1).toISOString() },
        NOW,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.start(
        PERSON,
        { description: "Too late", hourlyRate: 20, startedAt: at(1.1).toISOString() },
        NOW,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    // Within a minute ahead (a device clock), the server's now is used.
    const ahead = await service.start(
      PERSON,
      { description: "Ahead", hourlyRate: 20, startedAt: at(0.5).toISOString() },
      NOW,
    );
    expect(ahead.timer?.startedAt).toBe(NOW.toISOString());
    await expect(
      service.stop(PERSON, { id: await runningId(), stoppedAt: at(-1).toISOString() }, NOW),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.stop(PERSON, { id: await runningId(), stoppedAt: at(1.1).toISOString() }, NOW),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(await timers().count()).toBe(1);
  });

  it("saves the time once when two stops arrive together, and discards without saving", async () => {
    await service.start(PERSON, { description: "Twice", hourlyRate: 10 }, NOW);
    const id = await runningId();
    const results = await Promise.allSettled([
      service.stop(PERSON, { id }, at(60)),
      service.stop(PERSON, { id }, at(60)),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const refused = results.find((r) => r.status === "rejected");
    expect(refused?.status === "rejected" && refused.reason).toBeInstanceOf(NotFoundException);
    expect(await entries().count()).toBe(1);

    await service.start(PERSON, { description: "Dropped", hourlyRate: 10 }, NOW);
    const timer = await timers().findOneByOrFail({ userId: PERSON });
    await expect(service.discard(PERSON, timer.id)).resolves.toEqual({ id: timer.id });
    expect(await entries().count()).toBe(1);
    await expect(service.discard(PERSON, timer.id)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.stop(PERSON, { id: timer.id }, NOW)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
  it("stops and discards only the timer the screen showed", async () => {
    // Stopped on the phone and a new one started; the web page still shows the first.
    await service.start(PERSON, { description: "First", hourlyRate: 10 }, NOW);
    const first = await runningId();
    await service.stop(PERSON, { id: first }, at(30));
    await service.start(PERSON, { description: "Second", hourlyRate: 10 }, at(31));
    const second = await runningId();
    await expect(service.stop(PERSON, { id: first }, at(60))).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.discard(PERSON, first)).rejects.toBeInstanceOf(NotFoundException);
    // Someone else's timer id is no different from a stopped one.
    await service.start(OTHER, { description: "Theirs", hourlyRate: 10 }, NOW);
    await expect(service.discard(PERSON, await runningId(OTHER))).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(await runningId()).toBe(second);
    expect(await entries().count({ where: { userId: PERSON } })).toBe(1);
  });

  it("counts minutes ago from the server's clock", async () => {
    const started = await service.start(
      PERSON,
      { description: "Earlier", hourlyRate: 20, startedMinutesAgo: 15 },
      NOW,
    );
    expect(started.timer?.startedAt).toBe(at(-15).toISOString());
  });

  it("refuses a body the contract would refuse, for when contract checks are off", async () => {
    await expect(
      service.start(PERSON, { description: "Bad", hourlyRate: 10, startedAt: "soon" }, NOW),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.start(PERSON, { description: " " }, NOW)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await service.start(PERSON, { description: "Ok", hourlyRate: 10 }, NOW);
    await expect(
      service.stop(PERSON, { id: await runningId(), stoppedAt: "later" }, NOW),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(await timers().count()).toBe(1);
  });

  it("saves to a new entry when the chosen one would pass the hours limit", async () => {
    const entry = await addEntry({ hoursWorked: 9999.5, amount: 359_982 });
    await service.start(PERSON, { workLogEntryId: entry.id }, NOW);
    const stopped = await service.stop(PERSON, { id: await runningId() }, at(60));
    expect(stopped).toMatchObject({ savedAs: "created", hoursAdded: 1 });
    expect((await entries().findOneByOrFail({ id: entry.id })).hoursWorked).toBe(9999.5);
  });

  it("waits for a delete of the chosen entry instead of deadlocking", async () => {
    const entry = await addEntry();
    await service.start(PERSON, { workLogEntryId: entry.id }, NOW);
    const id = await runningId();
    // The delete takes the entry's lock first, as deleteWorkLogIn does, then the stop arrives,
    // then the delete runs (its foreign key clears the timer's link) and commits.
    const runner = ds.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      await runner.query(`SELECT id FROM "work_log_entries" WHERE id = $1 FOR UPDATE`, [entry.id]);
      const stopping = service.stop(PERSON, { id }, at(45));
      await new Promise((resolve) => {
        setTimeout(resolve, 300);
      });
      await runner.query(`DELETE FROM "work_log_entries" WHERE id = $1`, [entry.id]);
      await runner.commitTransaction();
      const stopped = await stopping;
      expect(stopped).toMatchObject({ savedAs: "created", hoursAdded: 0.75 });
      expect(stopped.entry).toMatchObject({ description: "Logo design", hoursWorked: 0.75 });
    } finally {
      if (runner.isTransactionActive) {
        await runner.rollbackTransaction();
      }
      await runner.release();
    }
    expect(await timers().count()).toBe(0);
  });
  it("a start from an entry being deleted waits and answers not found", async () => {
    const entry = await addEntry();
    const runner = ds.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      await runner.query(`SELECT id FROM "work_log_entries" WHERE id = $1 FOR UPDATE`, [entry.id]);
      // Listened to from the start: the commit below lets it be refused before the commit returns.
      const refused = expect(
        service.start(PERSON, { workLogEntryId: entry.id }, NOW),
      ).rejects.toBeInstanceOf(NotFoundException);
      await new Promise((resolve) => {
        setTimeout(resolve, 300);
      });
      await runner.query(`DELETE FROM "work_log_entries" WHERE id = $1`, [entry.id]);
      await runner.commitTransaction();
      await refused;
    } finally {
      if (runner.isTransactionActive) {
        await runner.rollbackTransaction();
      }
      await runner.release();
    }
    expect(await timers().count()).toBe(0);
  });
});
