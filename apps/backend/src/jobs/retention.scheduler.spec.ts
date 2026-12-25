import { Logger } from "@nestjs/common";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { FLUMP_RETENTION_POLICIES } from "../product/retention-policies";
import {
  CHECK_INTERVAL_MS,
  FIRST_CHECK_DELAY_MS,
  FIRST_CHECK_JITTER_MS,
  RetentionScheduler,
  retentionScheduleEnabled,
} from "./retention.scheduler";
import { runUmamiRetentionOnce } from "./umami-retention.run";

// Umami's retention is off (null) unless a test says otherwise.
vi.mock("./umami-retention.run", () => ({ runUmamiRetentionOnce: vi.fn(async () => null) }));
const umamiRun = vi.mocked(runUmamiRetentionOnce);
const umamiDone = (unknownTables: Array<string> = []) => ({
  report: { skipped: false, dryRun: false, rows: { umami_session: 1 }, unknownTables },
  lines: ["umami retention umami_session deleted=1"],
});

/** A DataSource whose query runner fails to connect with `error`, or answers like an empty DB. */
function fakeDataSource(error?: Error) {
  const runner = {
    connect: vi.fn(async () => {
      if (error) {
        throw error;
      }
    }),
    release: vi.fn(async () => undefined),
    query: vi.fn(async (sql: string): Promise<unknown> => {
      if (sql.includes("pg_try_advisory_lock")) {
        return [{ locked: true }];
      }
      if (sql.includes("to_regclass")) {
        return [{ t: null }];
      }
      if (sql.includes("count(*)")) {
        return [{ n: 0 }];
      }
      return [];
    }),
  };
  const ds = { createQueryRunner: vi.fn(() => runner) };
  return { ds, runner };
}

/** The one cast: the fake stands in for the DataSource the scheduler reads. */
function newScheduler(ds: ReturnType<typeof fakeDataSource>["ds"]): RetentionScheduler {
  return new RetentionScheduler(ds as never, FLUMP_RETENTION_POLICIES);
}

describe("RetentionScheduler (D5 revised)", () => {
  const saved = process.env.RETENTION_SCHEDULE_ENABLED;
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    if (saved === undefined) {
      delete process.env.RETENTION_SCHEDULE_ENABLED;
    } else {
      process.env.RETENTION_SCHEDULE_ENABLED = saved;
    }
  });

  it.each([
    [undefined, true],
    ["", true],
    ["true", true],
    ["false", false],
    [" FALSE ", false],
  ])("the switch %j reads as on=%s", (value, on) => {
    expect(retentionScheduleEnabled({ RETENTION_SCHEDULE_ENABLED: value })).toBe(on);
  });

  it("a failed check logs the error name only, never throws, and releases its connection", async () => {
    const errors: Array<string> = [];
    vi.spyOn(Logger.prototype, "error").mockImplementation((m: unknown) => {
      errors.push(String(m));
    });
    const { ds, runner } = fakeDataSource(
      Object.assign(new Error("password authentication failed for postgres://u:secret@db"), {
        name: "QueryFailedError",
      }),
    );
    await expect(newScheduler(ds).check()).resolves.toBeUndefined();
    expect(errors).toEqual(["retention run failed (QueryFailedError); retrying at the next check"]);
    expect(runner.release).toHaveBeenCalledTimes(1);
  });

  it("a failed counter sweep warns and still runs the daily purge", async () => {
    const warnings: Array<string> = [];
    vi.spyOn(Logger.prototype, "warn").mockImplementation((m: unknown) => {
      warnings.push(String(m));
    });
    vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    const { ds, runner } = fakeDataSource();
    const base = runner.query.getMockImplementation() as (sql: string) => Promise<unknown>;
    runner.query.mockImplementation((sql: string) =>
      sql.includes('"rate_limit_buckets"') && sql.includes("WITH doomed")
        ? Promise.reject(Object.assign(new Error("lock timeout"), { name: "QueryFailedError" }))
        : base(sql),
    );
    await newScheduler(ds).check();
    expect(warnings).toEqual(["retention counter sweep failed (QueryFailedError)"]);
    expect(
      runner.query.mock.calls.some(([sql]) => String(sql).includes("pg_try_advisory_lock")),
    ).toBe(true);
  });

  it("closes the connection instead of pooling it when the lock cannot be released", async () => {
    vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    const { ds, runner } = fakeDataSource();
    const base = runner.query.getMockImplementation() as (sql: string) => Promise<unknown>;
    runner.query.mockImplementation((sql: string) =>
      sql.includes("pg_advisory_unlock") ? Promise.reject(new Error("aborted")) : base(sql),
    );
    const discard = vi.fn(async (_err: Error) => undefined);
    Object.assign(runner, { releasePostgresConnection: discard });
    await newScheduler(ds).check();
    expect(discard).toHaveBeenCalledTimes(1);
    expect(discard.mock.calls[0]?.[0]?.name).toBe("RetentionLockNotReleasedError");
    expect(runner.release).not.toHaveBeenCalled();
  });

  it("a check while switched off opens no connection", async () => {
    process.env.RETENTION_SCHEDULE_ENABLED = "false";
    const { ds } = fakeDataSource();
    await newScheduler(ds).check();
    expect(ds.createQueryRunner).not.toHaveBeenCalled();
  });

  it("first checks a few minutes after boot, then every 15 minutes, and stops on shutdown", async () => {
    vi.useFakeTimers();
    vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    const { ds } = fakeDataSource();
    const scheduler = newScheduler(ds);
    scheduler.onApplicationBootstrap();
    // Never before the delay; always by the delay plus the largest jitter.
    await vi.advanceTimersByTimeAsync(FIRST_CHECK_DELAY_MS - 1);
    expect(ds.createQueryRunner).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(FIRST_CHECK_JITTER_MS + 1);
    expect(ds.createQueryRunner).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS);
    expect(ds.createQueryRunner).toHaveBeenCalledTimes(2);
    await scheduler.onModuleDestroy();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS * 4);
    expect(ds.createQueryRunner).toHaveBeenCalledTimes(2);
  });

  describe("Umami retention", () => {
    const DAY = 24 * 60 * 60 * 1000;
    const t0 = new Date("2026-12-21T03:15:00Z");
    const at = (ms: number) => new Date(t0.getTime() + ms);
    afterEach(() => {
      umamiRun.mockReset();
      umamiRun.mockImplementation(async () => null);
    });

    it("runs at the first check, not again within a day, and again once a day has passed", async () => {
      const logs: Array<string> = [];
      vi.spyOn(Logger.prototype, "log").mockImplementation((m: unknown) => {
        logs.push(String(m));
      });
      umamiRun.mockImplementation(async () => umamiDone());
      const { ds } = fakeDataSource();
      const scheduler = newScheduler(ds);
      await scheduler.check(t0);
      await scheduler.check(at(DAY - 1));
      expect(umamiRun).toHaveBeenCalledTimes(1);
      expect(umamiRun.mock.calls[0]?.[1]).toEqual(t0);
      expect(logs).toContain("umami retention umami_session deleted=1");
      await scheduler.check(at(DAY));
      expect(umamiRun).toHaveBeenCalledTimes(2);
    });

    it("while off (no URL) it reads the variable again at every check", async () => {
      const { ds } = fakeDataSource();
      const scheduler = newScheduler(ds);
      vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
      await scheduler.check(t0);
      await scheduler.check(at(CHECK_INTERVAL_MS));
      expect(umamiRun).toHaveBeenCalledTimes(2);
    });

    it("a failure logs the error name only and retries at the next check", async () => {
      const errors: Array<string> = [];
      vi.spyOn(Logger.prototype, "error").mockImplementation((m: unknown) => {
        errors.push(String(m));
      });
      vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
      umamiRun.mockRejectedValueOnce(
        Object.assign(new Error("no pg_hba entry for postgres://u:secret@db"), {
          name: "DatabaseError",
        }),
      );
      umamiRun.mockImplementation(async () => umamiDone());
      const { ds } = fakeDataSource();
      const scheduler = newScheduler(ds);
      await expect(scheduler.check(t0)).resolves.toBeUndefined();
      expect(errors).toEqual([
        "umami retention run failed (DatabaseError); retrying at the next check",
      ]);
      await scheduler.check(at(CHECK_INTERVAL_MS));
      expect(umamiRun).toHaveBeenCalledTimes(2);
    });

    it("still runs when Flump's own purge fails", async () => {
      vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
      vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
      umamiRun.mockImplementation(async () => umamiDone());
      const { ds } = fakeDataSource(new Error("connect failed"));
      await newScheduler(ds).check(t0);
      expect(umamiRun).toHaveBeenCalledTimes(1);
    });

    it("warns when Umami has tables the job does not know", async () => {
      const warnings: Array<string> = [];
      vi.spyOn(Logger.prototype, "warn").mockImplementation((m: unknown) => {
        warnings.push(String(m));
      });
      vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
      umamiRun.mockImplementation(async () => umamiDone(["visit_v4"]));
      const { ds } = fakeDataSource();
      await newScheduler(ds).check(t0);
      expect(warnings).toEqual(["umami retention found tables it does not know; see the runbook"]);
    });

    it("does not run while the retention schedule is switched off", async () => {
      process.env.RETENTION_SCHEDULE_ENABLED = "false";
      const { ds } = fakeDataSource();
      await newScheduler(ds).check(t0);
      expect(umamiRun).not.toHaveBeenCalled();
    });
  });
});
