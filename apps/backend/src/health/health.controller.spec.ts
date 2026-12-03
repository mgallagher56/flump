import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ReadinessResponse } from "@flump/api-contract";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { BootConfig } from "../config/config.module";
import { HealthController } from "./health.controller";

const pkg = JSON.parse(readFileSync(join(__dirname, "../../package.json"), "utf8"));

function makeRes() {
  return { status: vi.fn(), setHeader: vi.fn() };
}

function makeController(
  query: () => Promise<unknown>,
  migrations: { loaded?: number; executed?: () => Promise<unknown> } = {},
  configWarnings: BootConfig["configWarnings"] = [],
) {
  const { loaded = 1, executed = async () => [{ n: loaded }] } = migrations;
  const dataSource = {
    migrations: Array.from({ length: loaded }, () => ({})),
    query: vi.fn((sql: string) => (sql.includes("FROM migrations") ? executed() : query())),
  };
  const bootConfig = { configWarnings } as unknown as BootConfig;
  return { controller: new HealthController(dataSource as never, bootConfig), dataSource };
}

describe("HealthController", () => {
  const originalSha = process.env.RAILWAY_GIT_COMMIT_SHA;
  beforeEach(() => {
    process.env.RAILWAY_GIT_COMMIT_SHA = "abcdef1234567890";
  });
  afterEach(() => {
    vi.useRealTimers();
    if (originalSha === undefined) {
      delete process.env.RAILWAY_GIT_COMMIT_SHA;
    } else {
      process.env.RAILWAY_GIT_COMMIT_SHA = originalSha;
    }
  });

  it("liveness returns ok without touching the DataSource", () => {
    const { controller, dataSource } = makeController(async () => [{ "?column?": 1 }]);
    const res = makeRes();
    expect(controller.live(res as never)).toEqual({ status: "ok" });
    expect(dataSource.query).not.toHaveBeenCalled();
    expect(res.setHeader).toHaveBeenCalledWith("Cache-Control", "no-store");
  });

  it("readiness returns 200 with version and truncated commit", async () => {
    const { controller, dataSource } = makeController(async () => [{ "?column?": 1 }]);
    const res = makeRes();
    const body = await controller.ready(res as never);
    expect(dataSource.query).toHaveBeenCalledWith("SELECT 1");
    expect(body).toEqual({
      status: "ok",
      version: pkg.version,
      commit: "abcdef1",
      configWarnings: 0,
      retentionLastRunHoursAgo: null,
      retentionSchedule: "on",
    });
    expect(res.status).not.toHaveBeenCalled();
    expect(res.setHeader).toHaveBeenCalledWith("Cache-Control", "no-store");
  });

  it("readiness stays 200 and counts retired variables still set in configWarnings, without naming them", async () => {
    const { controller } = makeController(async () => [{ "?column?": 1 }], {}, ["TERMS_VERSION"]);
    const res = makeRes();
    const body = await controller.ready(res as never);
    expect(body).toMatchObject({
      status: "ok",
      configWarnings: 1,
    });
    expect(JSON.stringify(body)).not.toContain("TERMS_VERSION");
    expect(ReadinessResponse.safeParse(body).success).toBe(true);
    expect(res.status).not.toHaveBeenCalled();
  });

  it.each([undefined, "", "   "])("commit falls back to unknown for %j", async (sha) => {
    if (sha === undefined) {
      delete process.env.RAILWAY_GIT_COMMIT_SHA;
    } else {
      process.env.RAILWAY_GIT_COMMIT_SHA = sha;
    }
    const { controller } = makeController(async () => []);
    const body = await controller.ready(makeRes() as never);
    expect(body).toMatchObject({ status: "ok", commit: "unknown" });
  });

  it("returns 503 with the exact body when the query throws, leaking nothing", async () => {
    const secret = "postgres://u:hunter2@db.internal.example:5432/flump";
    process.env.DATABASE_URL = secret;
    const { controller } = makeController(async () => {
      throw new Error(`connect ECONNREFUSED db.internal.example ${secret}`);
    });
    const res = makeRes();
    const body = await controller.ready(res as never);
    delete process.env.DATABASE_URL;
    expect(res.status).toHaveBeenCalledWith(503);
    expect(body).toEqual({ status: "unavailable" });
    const serialised = JSON.stringify(body);
    expect(serialised).not.toContain("hunter2");
    expect(serialised).not.toContain("db.internal");
    expect(serialised).not.toContain("ECONNREFUSED");
    expect(res.setHeader).toHaveBeenCalledWith("Cache-Control", "no-store");
  });

  it("returns 503 when the query hangs past 2s and clears its timer", async () => {
    vi.useFakeTimers();
    const { controller } = makeController(() => new Promise(() => {}));
    const res = makeRes();
    const pending = controller.ready(res as never);
    await vi.advanceTimersByTimeAsync(2000);
    await expect(pending).resolves.toEqual({ status: "unavailable" });
    expect(res.status).toHaveBeenCalledWith(503);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears the timeout timer on success", async () => {
    vi.useFakeTimers();
    const { controller } = makeController(async () => []);
    await controller.ready(makeRes() as never);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("returns 503 with the same body when a migration is pending", async () => {
    const { controller, dataSource } = makeController(async () => [], {
      loaded: 3,
      executed: async () => [{ n: 2 }],
    });
    const res = makeRes();
    const body = await controller.ready(res as never);
    expect(dataSource.query).toHaveBeenCalledWith("SELECT count(*)::int AS n FROM migrations");
    expect(res.status).toHaveBeenCalledWith(503);
    expect(body).toEqual({ status: "unavailable" });
  });

  it("reports whole hours since the last retention run and the schedule switch (D5 revised)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-26T12:00:00Z"));
    const saved = process.env.RETENTION_SCHEDULE_ENABLED;
    process.env.RETENTION_SCHEDULE_ENABLED = "false";
    try {
      // 25 hours 59 minutes ago: floors to 25, so a late run shows as over 24.
      const { controller } = makeController(async () => [
        { t: "retention_runs", at: new Date("2026-11-25T10:01:00Z") },
      ]);
      const body = await controller.ready(makeRes() as never);
      expect(body).toMatchObject({ retentionLastRunHoursAgo: 25, retentionSchedule: "off" });
      expect(ReadinessResponse.safeParse(body).success).toBe(true);
    } finally {
      if (saved === undefined) {
        delete process.env.RETENTION_SCHEDULE_ENABLED;
      } else {
        process.env.RETENTION_SCHEDULE_ENABLED = saved;
      }
    }
  });

  it("stays ready when the retention record cannot be read", async () => {
    const { controller } = makeController(async () => [{ "?column?": 1 }]);
    const ds = (controller as unknown as { dataSource: { query: ReturnType<typeof vi.fn> } })
      .dataSource;
    const base = ds.query.getMockImplementation() as (sql: string) => Promise<unknown>;
    ds.query.mockImplementation((sql: string) =>
      sql.includes("retention_runs") || sql.includes("to_regclass")
        ? Promise.reject(new Error("relation missing"))
        : base(sql),
    );
    const res = makeRes();
    const body = await controller.ready(res as never);
    expect(res.status).not.toHaveBeenCalled();
    expect(body).toMatchObject({ status: "ok", retentionLastRunHoursAgo: null });
  });

  it("returns 200 when executed migrations equal loaded migrations", async () => {
    const { controller } = makeController(async () => [], {
      loaded: 3,
      executed: async () => [{ n: 3 }],
    });
    const res = makeRes();
    const body = await controller.ready(res as never);
    expect(res.status).not.toHaveBeenCalled();
    expect(body).toMatchObject({ status: "ok" });
  });

  it.each([[[]], [[{}]], [[{ n: null }]]])(
    "returns 503 when the migrations count result is malformed (%j)",
    async (rows) => {
      const { controller } = makeController(async () => [], { executed: async () => rows });
      const res = makeRes();
      const body = await controller.ready(res as never);
      expect(res.status).toHaveBeenCalledWith(503);
      expect(body).toEqual({ status: "unavailable" });
    },
  );

  it("returns 503 when the migrations table is missing", async () => {
    const { controller } = makeController(async () => [], {
      executed: async () => {
        throw new Error('relation "migrations" does not exist');
      },
    });
    const res = makeRes();
    const body = await controller.ready(res as never);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(body).toEqual({ status: "unavailable" });
  });

  it("has no AuthGuard metadata on the class or handlers", () => {
    expect(Reflect.getMetadata("__guards__", HealthController)).toBeUndefined();
    expect(Reflect.getMetadata("__guards__", HealthController.prototype.live)).toBeUndefined();
    expect(Reflect.getMetadata("__guards__", HealthController.prototype.ready)).toBeUndefined();
  });
});
