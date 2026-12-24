import "reflect-metadata";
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

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PERSON = ["user", "timer-rules", String(Date.now())].join("_");
const OTHER = `${PERSON}_other`;
const MISSING = "00000000-0000-4000-8000-000000000999";
const NOW = new Date("2026-12-21T12:00:00.000Z");
const later = (ms: number) => new Date(NOW.getTime() + ms);
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const HOUR = 60 * MINUTE;

const refusal = (status: number, code: string, message: string) => ({
  status,
  response: { code, message },
});
const invalid = (message: string) => refusal(400, "validation", message);
const NO_TIMER = refusal(404, "not_found", "No timer is running.");
const RUNNING = refusal(
  409,
  "conflict",
  "A timer is already running. Stop it before starting another.",
);
const TASK = { description: "Copy", hourlyRate: 36 };

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "work timer refusals and limits (real Postgres)",
  () => {
    let ds: DataSource;
    let service: WorkTimerService;

    const timers = () => ds.getRepository(WorkTimer);
    const entries = () => ds.getRepository(WorkLogEntry);
    const running = async (startedAt: Date, fields: Partial<WorkTimer> = {}) =>
      timers().save(
        timers().create({
          userId: PERSON,
          startedAt,
          description: "Copy",
          clientName: null,
          hourlyRate: 36,
          workLogEntryId: null,
          ...fields,
        }),
      );
    const addEntry = (hoursWorked: number, invoiceId: string | null = null) =>
      entries().save(
        entries().create({
          userId: PERSON,
          date: "2026-12-20",
          description: "Logo",
          hoursWorked,
          hourlyRate: 1,
          amount: hoursWorked,
          clientName: null,
          incomeSource: "self-employed",
          invoiceId,
          notes: null,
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

    it.each([
      ["a start that is not a date", { startedAt: "soon" }, "The start time is not a date."],
      [
        "part of a minute",
        { startedMinutesAgo: 1.5 },
        "Minutes ago must be a whole number of minutes.",
      ],
      [
        "minutes in the future",
        { startedMinutesAgo: -1 },
        "Minutes ago must be a whole number of minutes.",
      ],
      [
        "a start over a minute ahead",
        { startedAt: later(MINUTE + 1).toISOString() },
        "The start time cannot be in the future.",
      ],
      [
        "a start over 24 hours back",
        { startedAt: later(-DAY - 1).toISOString() },
        "The start time can be at most 24 hours ago.",
      ],
    ])("starting with %s is refused and starts nothing", async (_name, body, message) => {
      await expect(service.start(PERSON, { ...TASK, ...body }, NOW)).rejects.toMatchObject(
        invalid(message),
      );
      expect(await timers().count()).toBe(0);
    });

    it.each([
      ["now, as nothing was sent", {}, 0],
      ["exactly now", { startedAt: NOW.toISOString() }, 0],
      ["exactly a minute ahead, held to now", { startedAt: later(MINUTE).toISOString() }, 0],
      ["exactly 24 hours back", { startedAt: later(-DAY).toISOString() }, -DAY],
      ["no minutes ago", { startedMinutesAgo: 0 }, 0],
      ["15 minutes ago", { startedMinutesAgo: 15 }, -15 * MINUTE],
    ])("starts %s", async (_name, body, offset) => {
      const { timer } = await service.start(PERSON, { ...TASK, ...body }, NOW);
      expect(timer?.startedAt).toBe(later(offset).toISOString());
    });

    it.each([
      ["no description", { hourlyRate: 36 }],
      ["a blank description", { description: "  ", hourlyRate: 36 }],
      ["no rate", { description: "Copy" }],
      ["a rate that is not a number", { description: "Copy", hourlyRate: Number.NaN }],
      ["an endless rate", { description: "Copy", hourlyRate: Number.POSITIVE_INFINITY }],
      ["a rate below £0", { description: "Copy", hourlyRate: -0.01 }],
    ])("a new task with %s is refused", async (_name, body) => {
      await expect(service.start(PERSON, body, NOW)).rejects.toMatchObject(
        invalid("Send a description and an hourly rate, or a work log entry."),
      );
      expect(await timers().count()).toBe(0);
    });

    it("gives every field of the timer, and takes a rate of £0 and a blank client", async () => {
      const { timer } = await service.start(
        PERSON,
        { description: "Copy", hourlyRate: 0, clientName: "  " },
        NOW,
      );
      const row = await timers().findOneByOrFail({ userId: PERSON });
      expect(timer).toEqual({
        id: row.id,
        startedAt: NOW.toISOString(),
        description: "Copy",
        clientName: null,
        hourlyRate: 0,
        workLogEntryId: null,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      });
    });

    it("a second start is refused with its reason, one after the other and at once", async () => {
      await service.start(PERSON, TASK, NOW);
      await expect(service.start(PERSON, TASK, NOW)).rejects.toMatchObject(RUNNING);
      const both = await Promise.allSettled([
        service.start(OTHER, TASK, NOW),
        service.start(OTHER, TASK, NOW),
      ]);
      const refused = both.flatMap((r): Array<unknown> =>
        r.status === "rejected" ? [r.reason] : [],
      );
      expect(refused).toHaveLength(1);
      expect(refused[0]).toMatchObject(RUNNING);
    });

    it("starting from an entry that is not there, or is billed, is refused", async () => {
      await expect(service.start(PERSON, { workLogEntryId: MISSING }, NOW)).rejects.toMatchObject(
        refusal(404, "not_found", "Work log entry not found."),
      );
      const invoices = ds.getRepository(Invoice);
      const invoice = await invoices.save(
        invoices.create({
          userId: PERSON,
          invoiceNumber: "INV-1",
          status: "paid",
          clientName: "Acme",
          issueDate: "2026-12-20",
          dueDate: "2027-01-19",
          subtotal: 1,
          vatRatePct: null,
          vatAmount: 0,
          total: 1,
        }),
      );
      const billed = await addEntry(1, invoice.id);
      await expect(service.start(PERSON, { workLogEntryId: billed.id }, NOW)).rejects.toMatchObject(
        refusal(
          409,
          "conflict",
          "This work log entry is attached to an invoice, so time cannot be added to it.",
        ),
      );
      expect(await timers().count()).toBe(0);
    });

    it("a stop time that breaks a rule is refused with its reason, and the timer runs on", async () => {
      const { id } = await running(later(-HOUR));
      const stop = (stoppedAt: string) => service.stop(PERSON, { id, stoppedAt }, NOW);
      await expect(stop("later")).rejects.toMatchObject(invalid("The stop time is not a date."));
      await expect(stop(later(MINUTE + 1).toISOString())).rejects.toMatchObject(
        invalid("The stop time cannot be in the future."),
      );
      await expect(stop(later(-HOUR - 1).toISOString())).rejects.toMatchObject(
        invalid("The stop time cannot be before the timer started."),
      );
      expect(await timers().count()).toBe(1);
      expect(await entries().count()).toBe(0);
    });

    it("a stop exactly a minute ahead counts to now", async () => {
      const { id } = await running(later(-HOUR));
      const stopped = await service.stop(
        PERSON,
        { id, stoppedAt: later(MINUTE).toISOString() },
        NOW,
      );
      expect(stopped).toMatchObject({ savedAs: "created", hoursAdded: 1 });
    });

    it("a stop at the moment it started is saved, not refused as before the start", async () => {
      const { id } = await running(NOW);
      const stopped = await service.stop(PERSON, { id, stoppedAt: NOW.toISOString() }, NOW);
      expect(stopped).toMatchObject({ savedAs: "created", hoursAdded: 0.01 });
    });

    it("stopping or discarding a timer that is not running is a 404 with its reason", async () => {
      const theirs = await running(NOW, { userId: OTHER });
      for (const id of [MISSING, theirs.id]) {
        await expect(service.stop(PERSON, { id }, NOW)).rejects.toMatchObject(NO_TIMER);
        await expect(service.discard(PERSON, id)).rejects.toMatchObject(NO_TIMER);
      }
      expect(await timers().count()).toBe(1);
    });

    it("saves 10,000 hours, and refuses more without losing the timer", async () => {
      const most = await running(later(-10_000 * HOUR));
      await expect(service.stop(PERSON, { id: most.id }, NOW)).resolves.toMatchObject({
        savedAs: "created",
        hoursAdded: 10_000,
      });
      const over = await running(later(-10_001 * HOUR));
      await expect(service.stop(PERSON, { id: over.id }, NOW)).rejects.toMatchObject(
        refusal(
          409,
          "conflict",
          "This timer has run too long to save. Discard it and log the time by hand.",
        ),
      );
      expect(await timers().count()).toBe(1);
      expect(await entries().count()).toBe(1);
    });

    it.each([
      // 9,999 h + 1 h = 10,000 h, the most one entry holds.
      ["added to it when it fits exactly", 9999, "added", 10_000],
      // 9,999.5 h + 1 h = 10,000.5 h, over the most, so the entry keeps its own hours.
      ["a new entry when it does not", 9999.5, "created", 9999.5],
    ])("the time goes to the chosen entry: %s", async (_name, hours, savedAs, kept) => {
      const chosen = await addEntry(hours);
      const { id } = await running(later(-HOUR), { workLogEntryId: chosen.id });
      expect((await service.stop(PERSON, { id }, NOW)).savedAs).toBe(savedAs);
      const row = await entries().findOneByOrFail({ id: chosen.id });
      expect(Number(row.hoursWorked)).toBe(kept);
    });
  },
);
