import "reflect-metadata";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  PreconditionFailedException,
} from "@nestjs/common";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { cliDataSourceOptions } from "../../data-source.options";
import { AiDataAccess } from "../../entities/ai-data-access.entity";
import { AuditEvent } from "../../entities/audit-event.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { caught } from "../../testing/caught";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { must } from "../../testing/must";
import { AiDataAccessService } from "./ai-data-access.service";

// AI data access settings against real Postgres: reads, the whole-choice save, its version and
// If-Match checks, the race of two first saves and the audit row. Same throwaway-database rules
// as migrations.integration.spec.ts (this suite DROPs the public schema):
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/flump_test \
//     bunx vitest run src/modules/ai-data-access/ai-data-access.service.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "AI data access settings (real Postgres)",
  () => {
    let ds: DataSource;
    let service: AiDataAccessService;
    let person = "";
    let n = 0;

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
      service = new AiDataAccessService(ds.getRepository(AiDataAccess), ds);
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    beforeEach(() => {
      // audit_events refuses deletes, so each test has a person of its own.
      n += 1;
      person = `user_ai_${n}`;
    });

    const signedIn = (minutesAgo: number | null) => ({
      id: person,
      authTime: minutesAgo === null ? undefined : Date.now() / 1000 - minutesAgo * 60,
    });
    const firstSave = (set: string) =>
      service.update(signedIn(0), { dataSets: [set], showPersonalDetails: false, version: 0 }).then(
        () => "saved",
        (error: unknown) => (error instanceof ConflictException ? "conflict" : "other error"),
      );
    const audits = () =>
      ds.getRepository(AuditEvent).find({ where: { userId: person }, order: { createdAt: "ASC" } });
    const row = () => ds.getRepository(AiDataAccess).findOneBy({ userId: person });

    it("reads a person who never chose as nothing shared, details hidden, version 0", async () => {
      expect(await service.get(person)).toEqual({
        dataSets: [],
        showPersonalDetails: false,
        version: 0,
        updatedAt: null,
      });
      expect(await service.forMcp(person)).toEqual({ dataSets: [], showPersonalDetails: false });
      const error = await caught(service.assertAnyShared(person), ConflictException);
      expect(error.getResponse()).toMatchObject({ code: "ai_data_access_required" });
    });

    it("saves the first choice at version 0 as version 1, in settings order, with one audit row", async () => {
      const out = await service.update(signedIn(0), {
        dataSets: ["profile", "budget"],
        showPersonalDetails: true,
        version: 0,
      });
      expect(out).toMatchObject({
        dataSets: ["budget", "profile"],
        showPersonalDetails: true,
        version: 1,
      });
      const saved = must(await row(), "saved row");
      expect(out.updatedAt).toBe(saved.updatedAt.toISOString());
      expect(await service.assertAnyShared(person)).toEqual(["budget", "profile"]);
      expect(
        (await audits()).map((a) => ({
          action: a.action,
          targetId: a.targetId,
          metadata: a.metadata,
        })),
      ).toEqual([
        {
          action: "ai_data_access.changed",
          targetId: saved.id,
          metadata: { dataSets: ["budget", "profile"], showPersonalDetails: true },
        },
      ]);
    });

    it("reads the database on every call, so a set switched off is off at once", async () => {
      await service.update(signedIn(0), {
        dataSets: ["budget"],
        showPersonalDetails: false,
        version: 0,
      });
      expect((await service.forMcp(person)).dataSets).toEqual(["budget"]);
      await service.update(signedIn(0), { dataSets: [], showPersonalDetails: false, version: 1 });
      expect(await service.forMcp(person)).toEqual({ dataSets: [], showPersonalDetails: false });
    });

    it("replaces the whole choice and counts the version up by one", async () => {
      await service.update(signedIn(0), {
        dataSets: ["debt", "accounts"],
        showPersonalDetails: true,
        version: 0,
      });
      const out = await service.update(signedIn(0), {
        dataSets: ["workLog"],
        showPersonalDetails: false,
        version: 1,
      });
      expect(out).toMatchObject({ dataSets: ["workLog"], showPersonalDetails: false, version: 2 });
      expect(await audits()).toHaveLength(2);
    });

    it.each([
      ["older", 0],
      ["newer", 2],
    ])("refuses an %s version with 409 conflict and saves nothing", async (_name, version) => {
      await service.update(signedIn(0), {
        dataSets: ["debt"],
        showPersonalDetails: false,
        version: 0,
      });
      const error = await caught(
        service.update(signedIn(0), { dataSets: [], showPersonalDetails: true, version }),
        ConflictException,
      );
      expect(error.getResponse()).toMatchObject({ code: "conflict" });
      expect(await row()).toMatchObject({ dataSets: ["debt"], showPersonalDetails: false });
      expect(await audits()).toHaveLength(1);
    });

    it("refuses version 1 when nothing is saved yet (the first save sends 0)", async () => {
      await caught(
        service.update(signedIn(0), { dataSets: ["debt"], showPersonalDetails: false, version: 1 }),
        ConflictException,
      );
      expect(await row()).toBeNull();
    });

    it("lets one of two first saves at once win, and tells the other its version is stale", async () => {
      const outcomes = await Promise.all([firstSave("debt"), firstSave("budget")]);
      expect(outcomes.sort()).toEqual(["conflict", "saved"]);
      expect(await ds.getRepository(AiDataAccess).countBy({ userId: person })).toBe(1);
      expect(await audits()).toHaveLength(1);
    });

    it("checks an If-Match ETag too: a stale one is 412 and saves nothing, the current one saves", async () => {
      const first = await service.update(signedIn(0), {
        dataSets: ["debt"],
        showPersonalDetails: false,
        version: 0,
      });
      const at = new Date(must(first.updatedAt, "updatedAt"));
      const body = { dataSets: ["budget"], showPersonalDetails: false, version: 1 };
      await caught(
        service.update(signedIn(0), body, new Date(at.getTime() - 1000)),
        PreconditionFailedException,
      );
      expect(await row()).toMatchObject({ dataSets: ["debt"], version: 1 });
      expect((await service.update(signedIn(0), body, at)).version).toBe(2);
    });

    it.each([
      ["a data set", { dataSets: ["budget", "debt"], showPersonalDetails: false }],
      ["one data set in place of another", { dataSets: ["budget"], showPersonalDetails: false }],
      ["names and details", { dataSets: ["debt"], showPersonalDetails: true }],
    ])("needs a recent sign-in to add %s, and saves nothing without one", async (_name, more) => {
      await service.update(signedIn(0), {
        dataSets: ["debt"],
        showPersonalDetails: false,
        version: 0,
      });
      for (const minutesAgo of [16, null]) {
        const error = await caught(
          service.update(signedIn(minutesAgo), { ...more, version: 1 }),
          ForbiddenException,
        );
        expect(error.getResponse()).toMatchObject({ error: "recent_login_required" });
      }
      expect(await row()).toMatchObject({
        dataSets: ["debt"],
        showPersonalDetails: false,
        version: 1,
      });
      expect(await audits()).toHaveLength(1);
      expect(await service.update(signedIn(14), { ...more, version: 1 })).toMatchObject(more);
    });

    it("needs a recent sign-in for a first choice that shares, not for one that shares nothing", async () => {
      await caught(
        service.update(signedIn(16), {
          dataSets: ["debt"],
          showPersonalDetails: false,
          version: 0,
        }),
        ForbiddenException,
      );
      expect(await row()).toBeNull();
      expect(
        await service.update(signedIn(16), {
          dataSets: [],
          showPersonalDetails: false,
          version: 0,
        }),
      ).toMatchObject({ dataSets: [], version: 1 });
    });

    it("never needs a recent sign-in to share less, or to save the same choice again", async () => {
      await service.update(signedIn(0), {
        dataSets: ["debt", "budget"],
        showPersonalDetails: true,
        version: 0,
      });
      const steps = [
        { dataSets: ["budget", "debt"], showPersonalDetails: true },
        { dataSets: ["budget", "debt"], showPersonalDetails: false },
        { dataSets: ["budget"], showPersonalDetails: false },
        { dataSets: [], showPersonalDetails: false },
      ];
      for (const [i, choice] of steps.entries()) {
        expect(await service.update(signedIn(null), { ...choice, version: i + 1 })).toMatchObject({
          ...choice,
          version: i + 2,
        });
      }
    });

    it("refuses a body that is not the whole choice, or names an unknown set, with 400", async () => {
      const error = await caught(
        service.update(signedIn(0), { dataSets: ["budget"], version: 0 }),
        BadRequestException,
      );
      expect(error.getResponse()).toMatchObject({ code: "validation_failed" });
      await caught(
        service.update(signedIn(0), {
          dataSets: ["calculators"],
          showPersonalDetails: false,
          version: 0,
        }),
        BadRequestException,
      );
      expect(await row()).toBeNull();
    });

    it("the database refuses a data set key it does not know", async () => {
      await expect(
        ds.query(`INSERT INTO "ai_data_access" ("user_id", "data_sets") VALUES ($1, $2::text[])`, [
          person,
          ["calculators"],
        ]),
      ).rejects.toThrow(/CHK_ai_data_access_data_sets/);
    });
  },
);
