import type { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  CHECK_IN_REMINDER_LOCK_KEY,
  CheckInReminderScheduler,
  inSendingWindow,
  londonHour,
} from "./check-in-reminder.scheduler";
import type { CheckInReminderRunReport } from "./check-in-reminder.sender";

const empty: CheckInReminderRunReport = {
  sent: 0,
  noAddress: 0,
  addressRejected: 0,
  failed: 0,
  errorKinds: [],
  stopped: null,
};

/** 10:00 London on a winter day (GMT). */
const IN_WINDOW = new Date("2026-12-20T10:00:00Z");

function harness(locked: boolean) {
  const query = vi.fn(async (sql: string, _params?: Array<unknown>) =>
    sql.includes("pg_try_advisory_lock") ? [{ locked }] : [],
  );
  const runner = {
    connect: vi.fn(async () => undefined),
    release: vi.fn(async () => undefined),
    query,
  };
  const dataSource = { createQueryRunner: () => runner } as unknown as DataSource;
  const run = vi.fn(async () => ({ ...empty, sent: 1 }));
  const scheduler = new CheckInReminderScheduler(dataSource, { run }, { configured: true });
  return { scheduler, run, runner, query };
}

describe("sending window (Europe/London)", () => {
  it.each([
    // Winter (GMT): London hour equals UTC.
    ["2026-12-20T08:59:59Z", false],
    ["2026-12-20T09:00:00Z", true],
    ["2026-12-20T19:59:59Z", true],
    ["2026-12-20T20:00:00Z", false],
    // Summer (BST, UTC+1): 08:00 UTC is 09:00 in London; 19:00 UTC is 20:00.
    ["2026-06-15T07:59:00Z", false],
    ["2026-06-15T08:00:00Z", true],
    ["2026-06-15T18:59:00Z", true],
    ["2026-06-15T19:00:00Z", false],
  ])("%s is in the window: %s", (iso, expected) => {
    expect(inSendingWindow(new Date(iso))).toBe(expected);
  });

  it("reads midnight as hour 0, not 24", () => {
    expect(londonHour(new Date("2026-12-20T00:30:00Z"))).toBe(0);
  });
});

describe("CheckInReminderScheduler.check", () => {
  const saved = { ...process.env };
  beforeEach(() => {
    process.env.CHECK_IN_REMINDERS_ENABLED = "true";
    process.env.WEB_ORIGIN = "https://app.example.invalid";
  });
  afterEach(() => {
    process.env = { ...saved };
  });

  it("runs under its own advisory lock and unlocks and releases after", async () => {
    const { scheduler, run, runner, query } = harness(true);

    await scheduler.check(IN_WINDOW);

    expect(run).toHaveBeenCalledWith(IN_WINDOW);
    expect(query.mock.calls.map(([sql]) => sql)).toEqual([
      "SELECT pg_try_advisory_lock($1) AS locked",
      "SELECT pg_advisory_unlock($1)",
    ]);
    expect(query.mock.calls[0]?.[1]).toEqual([CHECK_IN_REMINDER_LOCK_KEY]);
    expect(runner.release).toHaveBeenCalledTimes(1);
  });

  it("skips when another instance holds the lock, and does not unlock it", async () => {
    const { scheduler, run, query, runner } = harness(false);

    await scheduler.check(IN_WINDOW);

    expect(run).not.toHaveBeenCalled();
    expect(query.mock.calls.map(([sql]) => sql)).toEqual([
      "SELECT pg_try_advisory_lock($1) AS locked",
    ]);
    expect(runner.release).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["the switch is unset", { CHECK_IN_REMINDERS_ENABLED: undefined }],
    ["the switch is false", { CHECK_IN_REMINDERS_ENABLED: "false" }],
  ])("does nothing while %s", async (_case, env) => {
    Object.assign(process.env, env);
    if (env.CHECK_IN_REMINDERS_ENABLED === undefined) {
      delete process.env.CHECK_IN_REMINDERS_ENABLED;
    }
    const { scheduler, run, query } = harness(true);
    await scheduler.check(IN_WINDOW);
    expect(run).not.toHaveBeenCalled();
    expect(query).not.toHaveBeenCalled();
  });

  it("does nothing while the mailer is not set up, even with the switch on", async () => {
    const { run } = harness(true);
    const runner = { connect: vi.fn(), release: vi.fn(), query: vi.fn() };
    const scheduler = new CheckInReminderScheduler(
      { createQueryRunner: () => runner } as unknown as DataSource,
      { run },
      { configured: false },
    );
    await scheduler.check(IN_WINDOW);
    expect(run).not.toHaveBeenCalled();
    expect(runner.query).not.toHaveBeenCalled();
  });

  it("does nothing outside 09:00 to 20:00 London", async () => {
    const { scheduler, run, query } = harness(true);
    await scheduler.check(new Date("2026-12-20T20:00:00Z"));
    expect(run).not.toHaveBeenCalled();
    expect(query).not.toHaveBeenCalled();
  });

  it("never throws: a failed run is logged and the lock still released", async () => {
    const { scheduler, run, query, runner } = harness(true);
    run.mockRejectedValueOnce(new Error("boom"));
    await expect(scheduler.check(IN_WINDOW)).resolves.toBeUndefined();
    expect(query.mock.calls.map(([sql]) => sql)).toContain("SELECT pg_advisory_unlock($1)");
    expect(runner.release).toHaveBeenCalledTimes(1);
  });
});
