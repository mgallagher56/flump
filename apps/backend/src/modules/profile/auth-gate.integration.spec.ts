import "reflect-metadata";
import { GoneException, HttpException, Logger } from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host";
import { DataSource } from "typeorm";
import type { Logger as TypeOrmLogger } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import type { AuthGateQuestions } from "../../auth/auth-gate";
import { AuthGuard } from "../../auth/auth.guard";
import { DEV_BYPASS_TOKEN, DevBypassVerifier } from "../../auth/dev-bypass.verifier";
import { cliDataSourceOptions } from "../../data-source.options";
import { AccountDeletionTombstone } from "../../entities/account-deletion-tombstone.entity";
import { BetaMember } from "../../entities/beta-member.entity";
import { TermsAcceptance } from "../../entities/terms-acceptance.entity";
import { InMemoryIdentityAdapter } from "../../identity/identity.adapter";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { countingRevenueCatCleanup, countingStripeCleanup } from "../../testing/billingDeps";
import { caught } from "../../testing/caught";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { emptyEntityTables } from "../../testing/emptyTables";
import { must } from "../../testing/must";
import { countingReceiptCleanup } from "../../testing/receiptStoreDeps";
import { LoggingBankConsentRevoker } from "../banking/bank-consent-revoker";
import { AccountDeletionService } from "../privacy/account-deletion.service";
import {
  resolveTombstoneKey,
  TOMBSTONE_KEY_ENV_VAR,
  tombstoneExpiry,
  tombstoneSubjectHash,
} from "../privacy/tombstone-key";
import { AuthGateService } from "./auth-gate.service";
import { newestPair, TermsAcceptanceService } from "./terms-acceptance.service";

// The AuthGate on real Postgres: the erased-account, beta membership and terms questions of a
// request answered in one round trip, with the same answers the three separate reads gave.
// Drops the public schema, so a throwaway database only:
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/flump_gate_test \
//     bunx vitest run --project db src/modules/profile/auth-gate.integration.spec.ts

// Sample ids are built at runtime (AGENTS.md section 15). The guard's dev verifier signs in as
// dev_user_123, so the guard cases use that id.
const ME = ["dev", "user", "123"].join("_");
const OTHER = ["user", "gate", "other"].join("_");
const ADMIN = ["user", "gate", "admin"].join("_");
const ALL: AuthGateQuestions = { erased: true, member: true, terms: true };
// LEGAL_PAGES today (see terms-acceptance.service.spec.ts): on 25 December 2026 the pair in force
// is terms 0.2 with privacy notice 0.9 (from 20 December); terms 0.2, 0.3 or 0.4 (agreed early)
// with privacy 0.9 or 0.10 (agreed early) satisfy it. On 11 December terms 0.1 is in force with
// privacy 0.8, and any later terms or privacy version (agreed early) satisfies it too.
const NOW = new Date("2026-12-25T12:00:00Z");
/**
 * The guard cases read the real clock: the newest pair satisfies the pair in force on any date,
 * so they do not start failing when a version comes into force.
 */
const NEWEST = newestPair();
const PUBLISHED = new Date("2026-12-11T12:00:00Z");

/** A signed-in request (the dev verifier's user, ME) to a route with no marks. */
const route = (): ExecutionContext =>
  new ExecutionContextHost(
    [{ headers: { authorization: `Bearer ${DEV_BYPASS_TOKEN}` } }],
    null,
    () => {},
  );
const guardOn = (gate: AuthGateService) => new AuthGuard(new DevBypassVerifier(), undefined, gate);

/** The status and body a guard refusal carries. */
const refusal = async (gate: AuthGateService) => {
  const error = await caught(guardOn(gate).canActivate(route()), HttpException);
  return { status: error.getStatus(), body: error.getResponse() };
};

describe.skipIf(resolveDbTestMode(process.env) === "skip")("AuthGate (real Postgres)", () => {
  let ds: DataSource;
  /** Every SQL statement sent to Postgres since the last reset: one entry per round trip. */
  const statements: Array<string> = [];
  const logger: TypeOrmLogger = {
    logQuery: (query) => void statements.push(query),
    logQueryError: () => undefined,
    logQuerySlow: () => undefined,
    logSchemaBuild: () => undefined,
    logMigration: () => undefined,
    log: () => undefined,
  };
  const savedEnv = { ...process.env };
  let key: string;

  /** A fresh gate (empty caches, as a new process), with the tombstone key as configured now. */
  const freshGate = () => {
    const deletion = new AccountDeletionService(
      ds,
      new InMemoryIdentityAdapter(),
      new LoggingBankConsentRevoker(),
      countingReceiptCleanup(),
      countingStripeCleanup(),
      countingRevenueCatCleanup(),
    );
    const terms = new TermsAcceptanceService(ds.getRepository(TermsAcceptance));
    return { gate: new AuthGateService(ds, deletion, terms), deletion, terms };
  };

  /** Statements `work` sends, counted. */
  const counted = async <T>(work: () => Promise<T>): Promise<{ result: T; trips: number }> => {
    statements.length = 0;
    const result = await work();
    return { result, trips: statements.length };
  };

  const erase = (userId: string) =>
    ds.getRepository(AccountDeletionTombstone).insert({
      subjectHash: tombstoneSubjectHash(key, userId),
      deletedAt: NOW,
      expiresAt: tombstoneExpiry(NOW),
    });
  const join = (userId: string) => ds.getRepository(BetaMember).insert({ userId });
  const removeMember = (userId: string) =>
    ds.getRepository(BetaMember).update({ userId }, { removedAt: NOW });
  const agree = (userId: string, termsVersion: string, privacyNoticeVersion: string) =>
    ds.getRepository(TermsAcceptance).insert({
      userId,
      termsVersionAgreed: termsVersion,
      privacyNoticeVersionShown: privacyNoticeVersion,
    });

  beforeAll(async () => {
    Logger.overrideLogger(false);
    const url = must(process.env.TEST_DATABASE_URL, "TEST_DATABASE_URL");
    assertSafeTestDatabase(url, process.env);
    ds = new DataSource({
      ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: url }),
      migrations: await discoverMigrations(),
      synchronize: false,
      migrationsRun: false,
      logger,
    });
    await ds.initialize();
    await ds.query("DROP SCHEMA public CASCADE");
    await ds.query("CREATE SCHEMA public");
    await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await ds.runMigrations();
  }, 60_000);

  afterAll(async () => {
    process.env = { ...savedEnv };
    if (ds?.isInitialized) {
      await ds.destroy();
    }
  });

  beforeEach(async () => {
    await emptyEntityTables(ds);
    // A test run with the development tombstone key, invite-only through an admin list.
    process.env = { ...savedEnv, NODE_ENV: "test", BETA_ADMIN_USER_IDS: ADMIN };
    for (const name of [
      TOMBSTONE_KEY_ENV_VAR,
      "BETA_ALLOWED_EMAILS",
      "BETA_ALLOWED_USER_IDS",
      "BETA_OPEN",
      "RAILWAY_ENVIRONMENT",
    ]) {
      delete process.env[name];
    }
    key = must(resolveTombstoneKey(process.env).key, "tombstone key");
  });

  it("answers all three questions in one round trip: a member who has agreed, not erased", async () => {
    await join(OTHER);
    await agree(OTHER, "0.2", "0.9");
    const { gate } = freshGate();
    const first = await counted(() => gate.answer(OTHER, ALL, NOW));
    expect(first).toEqual({
      result: { erased: false, member: true, termsAgreed: true },
      trips: 1,
    });
    // The agreement is now cached; the erasure and the membership are read again (never cached
    // as a no), still in one statement, which no longer names the terms table.
    const second = await counted(() => gate.answer(OTHER, ALL, NOW));
    expect(second).toEqual({
      result: { erased: false, member: true, termsAgreed: true },
      trips: 1,
    });
    expect(statements[0]).toContain("account_deletion_tombstones");
    expect(statements[0]).toContain("beta_members");
    expect(statements[0]).not.toContain("terms_acceptances");
  });

  it("sees an erasure on the very next request, then answers it from the cache with no read", async () => {
    await join(OTHER);
    await agree(OTHER, "0.2", "0.9");
    const { gate, deletion } = freshGate();
    expect((await gate.answer(OTHER, ALL, NOW)).erased).toBe(false);
    await erase(OTHER);
    expect(await counted(() => gate.answer(OTHER, ALL, NOW))).toEqual({
      result: { erased: true, member: false, termsAgreed: false },
      trips: 1,
    });
    expect(await counted(() => gate.answer(OTHER, ALL, NOW))).toEqual({
      result: { erased: true, member: false, termsAgreed: false },
      trips: 0,
    });
    // The same cache the write fence and isErased use.
    expect(await counted(() => deletion.isErased(OTHER))).toEqual({ result: true, trips: 0 });
  });

  it("refuses a removed member on the very next request", async () => {
    await join(OTHER);
    await agree(OTHER, "0.2", "0.9");
    const { gate } = freshGate();
    expect((await gate.answer(OTHER, ALL, NOW)).member).toBe(true);
    await removeMember(OTHER);
    expect(await counted(() => gate.answer(OTHER, ALL, NOW))).toEqual({
      result: { erased: false, member: false, termsAgreed: true },
      trips: 1,
    });
  });

  it("answers no terms as not agreed, and reads again next time (a refusal is never cached)", async () => {
    await join(OTHER);
    const { gate } = freshGate();
    expect((await gate.answer(OTHER, ALL, NOW)).termsAgreed).toBe(false);
    await agree(OTHER, "0.2", "0.9");
    expect((await gate.answer(OTHER, ALL, NOW)).termsAgreed).toBe(true);
  });

  it("does not count terms of an older version once a newer one is in force", async () => {
    // Terms 0.1 with privacy 0.9 satisfies the pair in force on 11 December, not on 25 December.
    await agree(OTHER, "0.1", "0.9");
    const ask = { erased: false, member: false, terms: true };
    expect((await freshGate().gate.answer(OTHER, ask, PUBLISHED)).termsAgreed).toBe(true);
    expect((await freshGate().gate.answer(OTHER, ask, NOW)).termsAgreed).toBe(false);
    // Shown an older privacy notice: not agreed even with the newest terms.
    await agree(ME, "0.2", "0.6");
    expect((await freshGate().gate.answer(ME, ask, NOW)).termsAgreed).toBe(false);
    // A cached yes for the old pair does not answer for the new pair either.
    const { gate } = freshGate();
    expect((await gate.answer(OTHER, ask, PUBLISHED)).termsAgreed).toBe(true);
    expect((await gate.answer(OTHER, ask, NOW)).termsAgreed).toBe(false);
  });

  it("with no tombstone key configured, never reads the tombstones and answers not erased", async () => {
    await erase(OTHER);
    // Production-like with no key: resolveTombstoneKey gives none (isErased answers false).
    process.env.NODE_ENV = "production";
    const { gate, deletion } = freshGate();
    expect(await deletion.isErased(OTHER)).toBe(false);
    const { result } = await counted(() => gate.answer(OTHER, ALL, NOW));
    expect(result.erased).toBe(false);
    expect(statements).toHaveLength(1);
    expect(statements[0]).not.toContain("account_deletion_tombstones");
  });

  it("makes no round trip when nothing is left to read: no key, no beta check, terms cached", async () => {
    await agree(OTHER, "0.2", "0.9");
    process.env.NODE_ENV = "production";
    const { gate } = freshGate();
    const ask = { erased: true, member: false, terms: true };
    expect((await gate.answer(OTHER, ask, NOW)).termsAgreed).toBe(true);
    expect(await counted(() => gate.answer(OTHER, ask, NOW))).toEqual({
      result: { erased: false, member: false, termsAgreed: true },
      trips: 0,
    });
  });

  describe("through the AuthGuard", () => {
    it("lets a member who has agreed through on one round trip", async () => {
      await join(ME);
      await agree(ME, NEWEST.termsVersion, NEWEST.privacyNoticeVersion);
      const { gate } = freshGate();
      expect(await counted(() => guardOn(gate).canActivate(route()))).toEqual({
        result: true,
        trips: 1,
      });
    });

    it("answers 410 for an erased account, 403 not_invited for a removed member, 403 terms_not_accepted without terms", async () => {
      await join(ME);
      const { gate } = freshGate();
      // Not agreed (no row): terms_not_accepted.
      expect(await refusal(gate)).toMatchObject({
        status: 403,
        body: { error: "terms_not_accepted" },
      });
      // Removed: not_invited before the terms.
      await removeMember(ME);
      expect(await refusal(gate)).toMatchObject({ status: 403, body: { error: "not_invited" } });
      // Erased: 410 before the beta.
      await erase(ME);
      await expect(guardOn(gate).canActivate(route())).rejects.toBeInstanceOf(GoneException);
    });

    it("fails closed with 503 when the read fails, and caches nothing", async () => {
      await join(ME);
      await agree(ME, NEWEST.termsVersion, NEWEST.privacyNoticeVersion);
      const { gate, deletion } = freshGate();
      await ds.query('ALTER TABLE "beta_members" RENAME TO "beta_members_away"');
      try {
        expect(await refusal(gate)).toEqual({
          status: 503,
          body: {
            code: "service_unavailable",
            message: "The service is busy. Please try again shortly.",
          },
        });
      } finally {
        await ds.query('ALTER TABLE "beta_members_away" RENAME TO "beta_members"');
      }
      // Nothing was remembered from the failed statement: the next request reads again.
      expect(await counted(() => deletion.isErased(ME))).toEqual({ result: false, trips: 1 });
      expect(await counted(() => guardOn(gate).canActivate(route()))).toEqual({
        result: true,
        trips: 1,
      });
    });
  });
});
