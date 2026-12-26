import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { createTestJwks } from "../src/auth/testing/test-jwks";
import { TOKEN_VERIFIER } from "../src/auth/token-verifier";
import { WorkOsJwtVerifier } from "../src/auth/workos-jwt.verifier";
import { personCurrency } from "../src/common/person-currency";
import { applySecurity } from "../src/config/security.config";
import { resolveDbTestMode } from "../src/testing/dbTestMode";
import { must } from "../src/testing/must";
import { resetToMigrated } from "../test/support/migratedDatabase";
import { Person } from "./person";
import { SAMPLE_USER_DATA } from "./sample-user-data";
import { SAMPLE_ENTITIES, SAMPLE_ROUTES, SampleModule } from "./sample.module";
import { CREATE_TASKS_SQL } from "./tasks";

/**
 * A second product on the shared server, over HTTP and real Postgres: sign in, its own page, pay,
 * send feedback, download everything, delete everything. It fails when base code starts to need
 * something only Flump has, within the limits that README.md gives.
 */
describe.skipIf(resolveDbTestMode(process.env) === "skip")("the sample product", () => {
  const savedEnv = { ...process.env };
  let app: INestApplication;
  let ada = "";
  let bob = "";

  const as = (token: string) => {
    const call = (method: "get" | "post" | "delete", path: string) =>
      request(app.getHttpServer())[method](`/v1/${path}`).set("Authorization", `Bearer ${token}`);
    return {
      get: (path: string) => call("get", path),
      post: (path: string, body: object) => call("post", path).send(body),
      delete: (path: string, body?: object) => call("delete", path).send(body),
    };
  };

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    delete process.env.AUTH_DEV_BYPASS;
    delete process.env.RAILWAY_ENVIRONMENT;
    process.env.WORKOS_CLIENT_ID = "client_sample";
    process.env.DATABASE_URL = must(process.env.TEST_DATABASE_URL, "TEST_DATABASE_URL");
    process.env.DB_SSL = "false";
    process.env.DELETION_TOMBSTONE_KEY = "a".repeat(64);
    process.env.NAME_ENCRYPTION_MODE = "write";
    process.env.NAME_ENCRYPTION_KEY = "n".repeat(64);

    // The shared tables come from Flump's migrations until each product has its own.
    const database = new DataSource({ type: "postgres", url: process.env.DATABASE_URL });
    await database.initialize();
    await resetToMigrated(database);
    await database.query(CREATE_TASKS_SQL);
    await database.destroy();

    const jwt = await createTestJwks();
    const moduleRef = await Test.createTestingModule({ imports: [SampleModule] })
      .overrideProvider(TOKEN_VERIFIER)
      .useValue(new WorkOsJwtVerifier({ jwks: jwt.jwks, issuer: jwt.issuer }))
      .compile();
    app = moduleRef.createNestApplication({ bodyParser: false });
    applySecurity(app, { NODE_ENV: "test" }, SAMPLE_ROUTES.all);
    await app.init();
    const signIn = (sub: string) => jwt.sign({ sub, auth_time: Math.floor(Date.now() / 1000) });
    ada = await signIn("ada");
    bob = await signIn("bob");
  });

  afterAll(async () => {
    await app?.close();
    process.env = savedEnv;
  });

  it("asks for a sign-in", async () => {
    const res = await request(app.getHttpServer()).get("/v1/tasks");
    expect(res.status).toBe(401);
  });

  it("keeps each person's tasks to themselves", async () => {
    const added = await as(ada).post("tasks", { title: "Water the plants" });
    expect(added.status).toBe(201);
    expect((await as(ada).get("tasks")).body).toEqual([added.body]);
    expect((await as(bob).get("tasks")).body).toEqual([]);
    expect((await as(bob).delete(`tasks/${added.body.id}`)).status).toBe(404);
  });

  it("checks requests against its own routes and the shared ones", async () => {
    expect((await as(ada).post("tasks", { title: "" })).status).toBe(400);
    expect((await as(ada).post("tasks", { title: "a\u0000b" })).status).toBe(400);
    expect((await as(ada).post("feedback", { kind: "nonsense" })).status).toBe(400);
  });

  it("answers what a person pays for", async () => {
    const res = await as(ada).get("me/entitlements");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ plus: false });
  });

  it("keeps a person with the shared columns alone", async () => {
    const people = app.get(DataSource).getRepository(Person);
    expect(await personCurrency(people, "ada")).toBe("GBP");
    await people.save([
      people.create({ userId: "ada", firstName: "Ada", currency: "EUR", country: "IE" }),
      people.create({ userId: "bob", firstName: "Bob" }),
    ]);
    expect(await personCurrency(people, "ada")).toBe("EUR");
    expect(await people.findOneByOrFail({ userId: "bob" })).toMatchObject({
      currency: "GBP",
      country: "GB",
      onboardingCompleted: false,
      firstName: "Bob",
    });
    const stored = await app.get(DataSource).query(`SELECT "first_name" FROM "user_profiles"`);
    expect(JSON.stringify(stored)).not.toMatch(/Ada|Bob/);
  });

  it("puts its own tables and the shared ones in the download", async () => {
    const res = await as(ada).get("user-profile/export");
    expect(res.status).toBe(200);
    expect(Object.keys(res.body)).toEqual(
      expect.arrayContaining(SAMPLE_USER_DATA.export.sections.slice()),
    );
    expect(res.body.tasks).toEqual([expect.objectContaining({ title: "Water the plants" })]);
    expect(res.body.person).toMatchObject({ firstName: "Ada", country: "IE" });
  });

  it("deletes everything about one person, and keeps them out", async () => {
    await as(bob).post("tasks", { title: "Buy bread" });
    const deleted = await as(ada).delete("user-profile", { confirmation: "DELETE" });
    expect(deleted.status).toBe(200);
    const owners = await app.get(DataSource).query(`SELECT "user_id" FROM "sample_tasks"`);
    expect(owners).toEqual([{ user_id: "bob" }]);
    const people = await app.get(DataSource).query(`SELECT "user_id" FROM "user_profiles"`);
    expect(people).toEqual([{ user_id: "bob" }]);
    expect((await as(ada).get("tasks")).status).toBe(410);
    expect((await as(bob).get("tasks")).status).toBe(200);
  });

  it("loads each table once, so what listens to a table sees one class", () => {
    const tables = app.get(DataSource).entityMetadatas.map((meta) => meta.tableName);
    expect(new Set(tables).size).toBe(tables.length);
  });

  it("deletes from every table it loads that names a person", () => {
    const swept = new Set(SAMPLE_USER_DATA.tables.map((t) => t.entity.name));
    const named = SAMPLE_ENTITIES.map((entity) => app.get(DataSource).getMetadata(entity))
      .filter((meta) => meta.columns.some((column) => /userId$/i.test(column.propertyName)))
      .map((meta) => meta.name);
    expect(named).toEqual(expect.arrayContaining(["Person", "Task"]));
    // Kept until RevenueCat confirms that it deleted the person too, then removed.
    expect(named.filter((name) => !swept.has(name))).toEqual(["RevenueCatCustomerDeletion"]);
  });
});
