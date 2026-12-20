import "reflect-metadata";
import {
  BadRequestException,
  ConflictException,
  PreconditionFailedException,
} from "@nestjs/common";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { cliDataSourceOptions } from "../../data-source.options";
import { AiDataAccess } from "../../entities/ai-data-access.entity";
import { AuditEvent } from "../../entities/audit-event.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { caught } from "../../testing/caught";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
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
        migrations: await discoverMigrations(),
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await ds.query("DROP SCHEMA public CASCADE");
      await ds.query("CREATE SCHEMA public");
      await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
      await ds.runMigrations();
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
      const out = await service.update(person, {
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
      await service.update(person, {
        dataSets: ["budget"],
        showPersonalDetails: false,
        version: 0,
      });
      expect((await service.forMcp(person)).dataSets).toEqual(["budget"]);
      await service.update(person, { dataSets: [], showPersonalDetails: false, version: 1 });
      expect(await service.forMcp(person)).toEqual({ dataSets: [], showPersonalDetails: false });
    });

    it("replaces the whole choice and counts the version up by one", async () => {
      await service.update(person, {
        dataSets: ["debt", "accounts"],
        showPersonalDetails: true,
        version: 0,
      });
      const out = await service.update(person, {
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
      await service.update(person, { dataSets: ["debt"], showPersonalDetails: false, version: 0 });
      const error = await caught(
        service.update(person, { dataSets: [], showPersonalDetails: true, version }),
        ConflictException,
      );
      expect(error.getResponse()).toMatchObject({ code: "conflict" });
      expect(await row()).toMatchObject({ dataSets: ["debt"], showPersonalDetails: false });
      expect(await audits()).toHaveLength(1);
    });

    it("refuses version 1 when nothing is saved yet (the first save sends 0)", async () => {
      await caught(
        service.update(person, { dataSets: ["debt"], showPersonalDetails: false, version: 1 }),
        ConflictException,
      );
      expect(await row()).toBeNull();
    });

    it("lets one of two first saves at once win, and tells the other its version is stale", async () => {
      const firstSave = (set: string) =>
        service.update(person, { dataSets: [set], showPersonalDetails: false, version: 0 }).then(
          () => "saved",
          (error: unknown) => (error instanceof ConflictException ? "conflict" : "other error"),
        );
      const outcomes = await Promise.all([firstSave("debt"), firstSave("budget")]);
      expect(outcomes.sort()).toEqual(["conflict", "saved"]);
      expect(await ds.getRepository(AiDataAccess).countBy({ userId: person })).toBe(1);
      expect(await audits()).toHaveLength(1);
    });

    it("checks an If-Match ETag too: a stale one is 412 and saves nothing, the current one saves", async () => {
      const first = await service.update(person, {
        dataSets: ["debt"],
        showPersonalDetails: false,
        version: 0,
      });
      const at = new Date(must(first.updatedAt, "updatedAt"));
      const body = { dataSets: ["budget"], showPersonalDetails: false, version: 1 };
      await caught(
        service.update(person, body, new Date(at.getTime() - 1000)),
        PreconditionFailedException,
      );
      expect(await row()).toMatchObject({ dataSets: ["debt"], version: 1 });
      expect((await service.update(person, body, at)).version).toBe(2);
    });

    it("refuses a body that is not the whole choice, or names an unknown set, with 400", async () => {
      const error = await caught(
        service.update(person, { dataSets: ["budget"], version: 0 }),
        BadRequestException,
      );
      expect(error.getResponse()).toMatchObject({ code: "validation_failed" });
      await caught(
        service.update(person, {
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
