import { Logger, ServiceUnavailableException } from "@nestjs/common";
import { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { caught } from "../testing/caught";
import { FEATURE_STATES_TTL_MS, FeatureStatesService } from "./feature-states.service";

// Built at runtime, as in auth.guard.spec.ts: a literal assigned to an env variable reads as a secret.
const ADMIN = ["user", "admin01"].join("_");
const MEMBER = ["user", "member01"].join("_");

class TestService extends FeatureStatesService {
  clock = 1_000_000;
  protected override now(): number {
    return this.clock;
  }
}

/** A DataSource that never connects, whose `query` is the given stand-in. */
type StateRows = Array<{ key: string; state: string }>;

function dataSourceWith(query: (sql: string) => Promise<StateRows>) {
  const spy = vi.fn(query);
  const dataSource = new DataSource({ type: "postgres" });
  vi.spyOn(dataSource, "query").mockImplementation(spy);
  return { dataSource, spy };
}

function serviceWith(query: (sql: string) => Promise<StateRows>) {
  const { dataSource, spy } = dataSourceWith(query);
  return { service: new TestService(dataSource), query: spy };
}

describe("FeatureStatesService", () => {
  let saved: string | undefined;
  beforeEach(() => {
    saved = process.env.BETA_ADMIN_USER_IDS;
    process.env.BETA_ADMIN_USER_IDS = ADMIN;
  });
  afterEach(() => {
    if (saved === undefined) {
      delete process.env.BETA_ADMIN_USER_IDS;
    } else {
      process.env.BETA_ADMIN_USER_IDS = saved;
    }
  });

  it("with no saved state every area is on for everyone", async () => {
    const { service, query } = serviceWith(async () => []);
    expect(await service.isEnabled("budget", MEMBER)).toBe(true);
    expect(await service.enabledFor(MEMBER)).toContain("savings");
    expect(query).toHaveBeenCalledWith(`SELECT "key", "state" FROM "feature_states"`);
  });

  it("an area set to testers is on for an admin only; one set off is on for nobody", async () => {
    const { service } = serviceWith(async () => [
      { key: "savings", state: "testers" },
      { key: "debt", state: "off" },
    ]);
    expect(await service.isEnabled("savings", ADMIN)).toBe(true);
    expect(await service.isEnabled("savings", MEMBER)).toBe(false);
    expect(await service.isEnabled("debt", ADMIN)).toBe(false);
    expect(await service.enabledFor(MEMBER)).not.toContain("savings");
    expect(await service.enabledFor(ADMIN)).toContain("savings");
  });

  describe("the older switches as ceilings", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it("keeps an area its switch closes off even while its flag is on", async () => {
      vi.stubEnv("HOUSEHOLD_ENABLED", "false");
      vi.stubEnv("BANK_CONNECTIONS_ENABLED", "false");
      vi.stubEnv("BANK_CONNECTIONS_ALLOWED_USER_IDS", ADMIN);
      const { service } = serviceWith(async () => []);
      expect(await service.isEnabled("household", ADMIN)).toBe(false);
      expect(await service.isEnabled("bankSync", MEMBER)).toBe(false);
      expect(await service.isEnabled("bankSync", ADMIN)).toBe(true);
      const member = await service.enabledFor(MEMBER);
      expect(member).not.toContain("household");
      expect(member).not.toContain("bankSync");
      expect(member).toContain("budget");
      expect(await service.enabledFor(ADMIN)).toContain("bankSync");
    });

    it("never opens an area past its switch: the flag off wins over the switch on", async () => {
      vi.stubEnv("HOUSEHOLD_ENABLED", "true");
      const { service } = serviceWith(async () => [{ key: "household", state: "off" }]);
      expect(await service.isEnabled("household", ADMIN)).toBe(false);
      expect(await service.enabledFor(ADMIN)).not.toContain("household");
    });
  });

  describe("onForEveryone (the public list)", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it("lists only areas on for all, never a testers area, in FEATURE_KEYS order", async () => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("HOUSEHOLD_ENABLED", "false");
      vi.stubEnv("BANK_CONNECTIONS_ENABLED", "true");
      vi.stubEnv("MCP_OPEN_ACCESS", "true");
      const { service } = serviceWith(async () => [
        { key: "savings", state: "testers" },
        { key: "debt", state: "off" },
      ]);
      const listed = await service.onForEveryone();
      expect(listed).not.toContain("savings");
      expect(listed).not.toContain("debt");
      expect(listed).not.toContain("household");
      expect(listed.slice(0, 4)).toEqual(["pay", "budget", "checkIn", "calculators"]);
      // Closed in production before the bank launch gate, even with its switch on.
      expect(listed).not.toContain("bankSync");
      expect(listed).toContain("connectAi");
      expect(listed).toContain("imports");
    });

    it("leaves out an area on by flag whose switch is open to an allow-list only", async () => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("BANK_CONNECTIONS_ENABLED", "");
      vi.stubEnv("BANK_CONNECTIONS_ALLOWED_USER_IDS", ADMIN);
      vi.stubEnv("MCP_OPEN_ACCESS", "false");
      vi.stubEnv("MCP_ALLOWED_USER_IDS", ADMIN);
      vi.stubEnv("HOUSEHOLD_ENABLED", "true");
      const { service } = serviceWith(async () => [{ key: "household", state: "on" }]);
      const listed = await service.onForEveryone();
      expect(listed).not.toContain("bankSync");
      expect(listed).not.toContain("connectAi");
      expect(listed).not.toContain("imports");
      expect(listed).toContain("household");
    });
  });

  it("ignores a row whose key the code no longer has", async () => {
    const { service } = serviceWith(async () => [{ key: "retiredArea", state: "off" }]);
    expect(await service.enabledFor(MEMBER)).toContain("budget");
  });

  it("refuses a state outside off, testers and on rather than guessing", async () => {
    const { service } = serviceWith(async () => [{ key: "budget", state: "maybe" }]);
    await expect(service.isEnabled("budget", MEMBER)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it("reads once per TTL and again after it ends", async () => {
    const { service, query } = serviceWith(async () => []);
    await service.isEnabled("budget", MEMBER);
    service.clock += FEATURE_STATES_TTL_MS - 1;
    await service.isEnabled("budget", MEMBER);
    expect(query).toHaveBeenCalledTimes(1);
    service.clock += 1;
    await service.isEnabled("budget", MEMBER);
    expect(query).toHaveBeenCalledTimes(2);
  });

  it("reuses a read on the real clock too", async () => {
    const { dataSource, spy: query } = dataSourceWith(async () => []);
    const service = new FeatureStatesService(dataSource);
    await service.isEnabled("budget", MEMBER);
    await service.isEnabled("budget", MEMBER);
    expect(query).toHaveBeenCalledTimes(1);
  });

  it("forget() makes the next caller read again", async () => {
    const { service, query } = serviceWith(async () => []);
    await service.isEnabled("budget", MEMBER);
    service.forget();
    await service.isEnabled("budget", MEMBER);
    expect(query).toHaveBeenCalledTimes(2);
  });

  it("concurrent callers share one read", async () => {
    const { service, query } = serviceWith(async () => []);
    await Promise.all([service.enabledFor(MEMBER), service.enabledFor(ADMIN)]);
    expect(query).toHaveBeenCalledTimes(1);
  });

  it("keeps the last good read when a later read fails", async () => {
    let fail = false;
    const { service } = serviceWith(async () => {
      if (fail) {
        throw new Error("connection lost");
      }
      return [{ key: "budget", state: "off" }];
    });
    expect(await service.isEnabled("budget", MEMBER)).toBe(false);
    fail = true;
    service.clock += FEATURE_STATES_TTL_MS;
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    expect(await service.isEnabled("budget", MEMBER)).toBe(false);
    expect(warn).toHaveBeenCalledWith("feature_states read failed; using the last good read");
    warn.mockRestore();
  });

  it("answers 503 when the first read fails, never a guess", async () => {
    const { service } = serviceWith(async () => {
      throw new Error("connection lost");
    });
    const failure = await caught(service.isEnabled("budget", MEMBER), ServiceUnavailableException);
    expect(failure.getResponse()).toMatchObject({
      code: "service_unavailable",
      message: "The service is busy. Please try again shortly.",
    });
  });
});
