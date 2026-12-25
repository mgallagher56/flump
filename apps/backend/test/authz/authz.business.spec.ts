import "reflect-metadata";
import { randomUUID } from "node:crypto";
import {
  BusinessCostResponse,
  BusinessDateResponse,
  BusinessMoneyInResponse,
  BusinessOverviewResponse,
  BusinessPaymentResponse,
  BusinessResponse,
  ErrorResponse,
  etagFor,
} from "@flump/api-contract";
import { unzipSync } from "fflate";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { FeatureStatesService } from "../../src/features/feature-states.service";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { parseBody } from "../support/parse-body";
import { ROUTE_MATRIX } from "./matrix";
import { bootAuthzHarness, sansRequestId, truncateAll } from "./support";
import type { AuthzHarness, HttpMethod } from "./support";

// Migrations run on boot; see support.ts.
vi.mock("../../src/config/typeorm.options", async (importOriginal) =>
  (await import("./support.js")).withMigrations(await importOriginal()),
);

/**
 * The Business area, real AppModule on real Postgres. A has a business with a cost
 * and a payment with a receipt in it. Every
 * route: no session gets 401, B never sees or changes A's, and with the area off everything answers
 * feature_disabled.
 */
const dbMode = resolveDbTestMode(process.env);

const receiptsIn = (body: Uint8Array) =>
  Object.keys(unzipSync(body)).filter((name) => name.startsWith("Receipts/"));

describe.skipIf(dbMode === "skip")("authz: business (real Postgres)", () => {
  let h: AuthzHarness;
  const exercised = new Set<string>();
  let costId: string;
  let paymentId: string;
  let dateId: string;
  let moneyInId: string;

  const costBody = {
    name: "Hosting",
    paidTo: "Railway",
    amount: 4.6,
    original: null,
    frequency: "monthly",
    status: "active",
    dueDate: "2027-01-03",
    sharePercent: null,
    notes: null,
  };

  const paymentBody = {
    costId: null,
    name: "Hosting",
    paidTo: "Railway",
    amount: 4.6,
    original: null,
    paidOn: "2026-12-03",
    paidBy: "owner",
    sharePercent: null,
    repaidOn: null,
    notes: null,
  };
  const dateBody = {
    name: "Confirmation statement",
    dueOn: "2028-01-04",
    repeats: "yearly",
    doneOn: null,
    notes: null,
  };
  const moneyInBody = {
    name: "Sales",
    amount: 20,
    receivedOn: "2026-12-05",
    kind: "sales",
    notes: null,
  };
  const balanceBody = { balance: { amount: 99.5, date: "2026-12-24" } };
  const PDF = Buffer.from("%PDF-1.7\nreceipt body");

  const YEAR_PACK = "/business/year-pack?from=2026-01-01&to=2026-12-31";

  interface Case {
    key: string;
    method: HttpMethod;
    path: (id: string) => string;
    body?: object;
    /** What `path` takes the id of. A cost when not said. */
    of?: "payment" | "date" | "moneyIn";
    /** Sends a receipt's bytes instead of a JSON body. */
    file?: true;
  }
  const OWN: Array<Case> = [
    { key: "GET /business", method: "get", path: () => "/business" },
    { key: "GET /business/year-pack", method: "get", path: () => YEAR_PACK },
    { key: "PUT /business", method: "put", path: () => "/business", body: { name: "B Ltd" } },
    {
      key: "POST /business/costs",
      method: "post",
      path: () => "/business/costs",
      body: { ...costBody, name: "Mine" },
    },
    {
      key: "POST /business/payments",
      method: "post",
      path: () => "/business/payments",
      body: { ...paymentBody, name: "Mine" },
    },
    {
      key: "PUT /business/balance",
      method: "put",
      path: () => "/business/balance",
      body: { balance: null },
    },
    {
      key: "POST /business/dates",
      method: "post",
      path: () => "/business/dates",
      body: { ...dateBody, name: "Mine" },
    },
    {
      key: "POST /business/money-in",
      method: "post",
      path: () => "/business/money-in",
      body: { ...moneyInBody, name: "Mine" },
    },
  ];
  const BY_ID: Array<Case> = [
    {
      key: "PATCH /business/costs/:id",
      method: "patch",
      path: (id) => `/business/costs/${id}`,
      body: { ...costBody, amount: 1 },
    },
    {
      key: "DELETE /business/costs/:id",
      method: "delete",
      path: (id) => `/business/costs/${id}`,
    },
    {
      key: "PATCH /business/payments/:id",
      method: "patch",
      path: (id) => `/business/payments/${id}`,
      body: { ...paymentBody, amount: 1 },
      of: "payment",
    },
    {
      key: "DELETE /business/payments/:id",
      method: "delete",
      path: (id) => `/business/payments/${id}`,
      of: "payment",
    },
    {
      key: "GET /business/payments/:id/receipt",
      method: "get",
      path: (id) => `/business/payments/${id}/receipt`,
      of: "payment",
    },
    {
      key: "PUT /business/payments/:id/receipt",
      method: "put",
      path: (id) => `/business/payments/${id}/receipt`,
      of: "payment",
      file: true,
    },
    {
      key: "DELETE /business/payments/:id/receipt",
      method: "delete",
      path: (id) => `/business/payments/${id}/receipt`,
      of: "payment",
    },
    {
      key: "PATCH /business/dates/:id",
      method: "patch",
      path: (id) => `/business/dates/${id}`,
      body: { ...dateBody, doneOn: "2027-12-22" },
      of: "date",
    },
    {
      key: "DELETE /business/dates/:id",
      method: "delete",
      path: (id) => `/business/dates/${id}`,
      of: "date",
    },
    {
      key: "PATCH /business/money-in/:id",
      method: "patch",
      path: (id) => `/business/money-in/${id}`,
      body: { ...moneyInBody, amount: 1 },
      of: "moneyIn",
    },
    {
      key: "DELETE /business/money-in/:id",
      method: "delete",
      path: (id) => `/business/money-in/${id}`,
      of: "moneyIn",
    },
  ];
  /** The one route that names payments in its body. */
  const REPAY = "POST /business/payments/repaid";
  const ALL = [...OWN, ...BY_ID].map((c) => [c.key, c] as const);

  const send = (c: Case, id: string, token: string | undefined) =>
    c.file
      ? h.upload(c.path(id), token, PDF, "application/pdf", "r.pdf")
      : h.call(c.method, c.path(id), token, c.body);
  const idOf = (c: Case) =>
    c.of === undefined ? costId : { payment: paymentId, date: dateId, moneyIn: moneyInId }[c.of];
  const repay = (id: string, token: string | undefined) =>
    h.call("post", "/business/payments/repaid", token, {
      paymentIds: [id],
      total: 4.6,
      repaidOn: "2026-12-22",
    });

  const setArea = async (state: "on" | "off") => {
    await h.dataSource.query(
      `INSERT INTO "feature_states" ("key", "state") VALUES ('business', $1)
       ON CONFLICT ("key") DO UPDATE SET "state" = EXCLUDED."state"`,
      [state],
    );
    h.app.get(FeatureStatesService).forget();
  };
  const businessOf = async (token: string) =>
    parseBody(BusinessOverviewResponse, (await h.call("get", "/business", token)).body);

  beforeAll(async () => {
    h = await bootAuthzHarness();
  }, 60_000);

  afterAll(async () => {
    const expected = Object.entries(ROUTE_MATRIX)
      .filter(([, row]) => row.status === "covered" && row.spec === "business")
      .flatMap(([key]) => [`${key}:authn`, `${key}:idor`])
      .sort();
    expect([...exercised].sort()).toEqual(expected);
    if (h) {
      await h.dataSource.query(`DELETE FROM "feature_states"`);
      h.app.get(FeatureStatesService).forget();
    }
    await h?.close();
  });

  beforeEach(async () => {
    await truncateAll(h.dataSource);
    await h.resetRateLimits();
    await setArea("on");
    expect((await h.call("put", "/business", h.tokens.a, { name: "A Ltd" })).status).toBe(200);
    const added = await h.call("post", "/business/costs", h.tokens.a, costBody);
    expect(added.status).toBe(201);
    costId = parseBody(BusinessCostResponse, added.body).cost.id;
    const paid = await h.call("post", "/business/payments", h.tokens.a, paymentBody);
    expect(paid.status).toBe(201);
    paymentId = parseBody(BusinessPaymentResponse, paid.body).payment.id;
    const dated = await h.call("post", "/business/dates", h.tokens.a, dateBody);
    dateId = parseBody(BusinessDateResponse, dated.body).date.id;
    const sold = await h.call("post", "/business/money-in", h.tokens.a, moneyInBody);
    moneyInId = parseBody(BusinessMoneyInResponse, sold.body).moneyIn.id;
    const balance = await h.call("put", "/business/balance", h.tokens.a, balanceBody);
    expect([dated.status, sold.status, balance.status]).toEqual([201, 201, 200]);
    const path = `/business/payments/${paymentId}/receipt`;
    const up = await h.upload(path, h.tokens.a, PDF, "application/pdf", "r.pdf");
    expect(up.status).toBe(200);
  });

  it.each(ALL)("%s: no, expired and dev-bypass tokens get 401, nothing changed", async (key, c) => {
    const before = await businessOf(h.tokens.a);
    for (const token of [undefined, h.tokens.expired, h.tokens.dev]) {
      expect((await send(c, idOf(c), token)).status).toBe(401);
    }
    expect(await businessOf(h.tokens.a)).toEqual(before);
    exercised.add(`${key}:authn`);
  });

  it("payments are marked repaid only by the person they belong to", async () => {
    const before = await businessOf(h.tokens.a);
    for (const token of [undefined, h.tokens.expired, h.tokens.dev]) {
      expect((await repay(paymentId, token)).status).toBe(401);
    }
    exercised.add(`${REPAY}:authn`);
    const real = await repay(paymentId, h.tokens.b);
    const missing = await repay(randomUUID(), h.tokens.b);
    expect(real.status).toBe(409);
    expect(sansRequestId(real.body)).toEqual(sansRequestId(missing.body));
    expect(await businessOf(h.tokens.a)).toEqual(before);
    exercised.add(`${REPAY}:idor`);
    expect((await repay(paymentId, h.tokens.a)).status).toBe(200);
    expect((await businessOf(h.tokens.a)).payments[0]?.repaidOn).toBe("2026-12-22");
  });

  it.each(BY_ID.map((c) => [c.key, c] as const))(
    "%s: somebody else's answers as one that does not exist",
    async (key, c) => {
      const before = await businessOf(h.tokens.a);
      const real = await send(c, idOf(c), h.tokens.b);
      const missing = await send(c, randomUUID(), h.tokens.b);
      expect(real.status).toBe(404);
      expect(sansRequestId(real.body)).toEqual(sansRequestId(missing.body));
      expect(await businessOf(h.tokens.a)).toEqual(before);
      exercised.add(`${key}:idor`);
    },
  );

  it("a year pack holds the caller's own business only", async () => {
    const pack = (token: string) =>
      h
        .call("get", YEAR_PACK, token)
        .buffer(true)
        .parse((res, done) => {
          const chunks: Array<Buffer> = [];
          res.on("data", (chunk: Buffer) => chunks.push(chunk));
          res.on("end", () => done(null, Buffer.concat(chunks)));
        });
    expect((await pack(h.tokens.b)).status).toBe(404);
    expect((await h.call("put", "/business", h.tokens.b, { name: "B Ltd" })).status).toBe(200);
    const theirs = await pack(h.tokens.b);
    const own = await pack(h.tokens.a);
    expect([theirs.status, own.status]).toEqual([200, 200]);
    expect(own.headers["content-type"]).toBe("application/zip");
    expect(own.headers["content-disposition"]).toBe(
      'attachment; filename="business-year-pack-2026-12-31.zip"',
    );
    expect([own, theirs].map((res) => receiptsIn(res.body))).toEqual([
      [`Receipts/0001 ${paymentBody.paidOn} ${paymentBody.name}.pdf`],
      [],
    ]);
    expect(Buffer.from(theirs.body).includes("A Ltd")).toBe(false);
    exercised.add("GET /business/year-pack:idor");
  });

  it("each person has their own business and costs", async () => {
    const before = await businessOf(h.tokens.a);
    expect(await businessOf(h.tokens.b)).toEqual({
      business: null,
      costs: [],
      payments: [],
      dates: [],
      moneyIn: [],
    });
    exercised.add("GET /business:idor");
    // No business of their own yet, so nowhere to put anything, whatever A has.
    expect((await h.call("post", "/business/costs", h.tokens.b, costBody)).status).toBe(404);
    const pay = (body: object) => h.call("post", "/business/payments", h.tokens.b, body);
    expect((await pay(paymentBody)).status).toBe(404);
    const others = [
      ["post", "/business/dates", dateBody, 201],
      ["post", "/business/money-in", moneyInBody, 201],
      ["put", "/business/balance", { balance: null }, 200],
    ] as const;
    for (const [method, path, body] of others) {
      expect((await h.call(method, path, h.tokens.b, body)).status).toBe(404);
    }
    expect((await h.call("put", "/business", h.tokens.b, { name: "B Ltd" })).status).toBe(200);
    exercised.add("PUT /business:idor");
    expect((await h.call("post", "/business/costs", h.tokens.b, costBody)).status).toBe(201);
    exercised.add("POST /business/costs:idor");
    // A payment names a cost: only ever one of their own.
    expect((await pay({ ...paymentBody, costId })).status).toBe(404);
    expect((await pay(paymentBody)).status).toBe(201);
    exercised.add("POST /business/payments:idor");
    for (const [method, path, body, status] of others) {
      expect((await h.call(method, path, h.tokens.b, body)).status).toBe(status);
      exercised.add(`${method.toUpperCase()} ${path}:idor`);
    }
    expect(await businessOf(h.tokens.a)).toEqual(before);
    expect((await businessOf(h.tokens.b)).costs).toHaveLength(1);
    expect((await businessOf(h.tokens.b)).payments).toHaveLength(1);
  });

  it("a receipt downloads as a file that no browser will run, and a wrong type is refused", async () => {
    const path = `/business/payments/${paymentId}/receipt`;
    const res = await h.call("get", path, h.tokens.a);
    expect(res.status).toBe(200);
    expect(res.headers).toMatchObject({
      "content-type": "application/pdf",
      "content-disposition": "attachment; filename*=UTF-8''r.pdf",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy": "sandbox; default-src 'none'",
    });
    const html = Buffer.from("<script>alert(1)</script>");
    for (const type of ["text/html", "application/pdf"]) {
      expect((await h.upload(path, h.tokens.a, html, type, "r.pdf")).status).toBe(415);
    }
    const { payments } = await businessOf(h.tokens.a);
    expect(JSON.stringify(payments)).not.toMatch(/receipts\/|receiptKey|receiptSize/);
  });

  it("changes carry versions, and a stale one is refused", async () => {
    const { business, costs } = await businessOf(h.tokens.a);
    const named = { "If-Match": etagFor(new Date(business?.updatedAt ?? "")) };
    const rename = await h.call("put", "/business", h.tokens.a, { name: "New Ltd" }).set(named);
    expect(parseBody(BusinessResponse, rename.body).business.name).toBe("New Ltd");
    const again = await h.call("put", "/business", h.tokens.a, { name: "Old Ltd" }).set(named);
    expect(again.status).toBe(412);

    const version = { "If-Match": etagFor(new Date(costs[0]?.updatedAt ?? "")) };
    const path = `/business/costs/${costId}`;
    const edited = await h.call("patch", path, h.tokens.a, { ...costBody, amount: 5 }).set(version);
    const { cost } = parseBody(BusinessCostResponse, edited.body);
    expect(cost.amount).toBe(5);
    expect(edited.headers.etag).toBe(etagFor(new Date(cost.updatedAt)));
    expect((await h.call("patch", path, h.tokens.a, costBody).set(version)).status).toBe(412);
    expect((await h.call("delete", path, h.tokens.a)).body).toEqual({ id: costId });
    expect((await businessOf(h.tokens.a)).costs).toEqual([]);
  });

  it("dates, money in and the balance carry versions too", async () => {
    const { business, dates, moneyIn } = await businessOf(h.tokens.a);
    const conditional = [
      ["patch", `/business/dates/${dateId}`, dateBody, dates[0]?.updatedAt],
      ["patch", `/business/money-in/${moneyInId}`, moneyInBody, moneyIn[0]?.updatedAt],
      ["put", "/business/balance", balanceBody, business?.updatedAt],
    ] as const;
    for (const [method, path, body, updatedAt] of conditional) {
      const version = { "If-Match": etagFor(new Date(updatedAt ?? "")) };
      const saved = await h.call(method, path, h.tokens.a, body).set(version);
      expect(saved.status).toBe(200);
      expect((await h.call(method, path, h.tokens.a, body).set(version)).status).toBe(412);
      const latest = { "If-Match": String(saved.headers.etag) };
      expect((await h.call(method, path, h.tokens.a, body).set(latest)).status).toBe(200);
    }
  });

  it("a body the contract refuses changes nothing", async () => {
    const before = await businessOf(h.tokens.a);
    for (const over of [{ amount: null }, { sharePercent: 100 }, { userId: "someone" }]) {
      const res = await h.call("post", "/business/costs", h.tokens.a, { ...costBody, ...over });
      expect(res.status).toBe(400);
    }
    expect(await businessOf(h.tokens.a)).toEqual(before);
  });

  it.each(ALL)("%s: answers feature_disabled while the area is off", async (_key, c) => {
    await setArea("off");
    const res = await send(c, idOf(c), h.tokens.a);
    expect(res.status).toBe(404);
    expect(parseBody(ErrorResponse, res.body).code).toBe("feature_disabled");
  });
});
