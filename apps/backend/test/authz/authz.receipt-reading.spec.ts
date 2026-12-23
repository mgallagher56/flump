import "reflect-metadata";
import {
  CreateMcpTokenResponse,
  ReadReceiptResponse,
  ReceiptReadingStatusResponse,
} from "@flump/api-contract";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { FeatureStatesService } from "../../src/features/feature-states.service";
import { RECEIPT_READ_SOURCE } from "../../src/modules/receipt-reading/receipt-read.client";
import type { ReceiptReadClient } from "../../src/modules/receipt-reading/receipt-read.client";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { parseBody } from "../support/parse-body";
import { ROUTE_MATRIX } from "./matrix";
import { bootAuthzHarness, shareWithAi, truncateAll, USER_A } from "./support";
import type { AuthzHarness } from "./support";

// Migrations run on boot; see support.ts.
vi.mock("../../src/config/typeorm.options", async (importOriginal) =>
  (await import("./support.js")).withMigrations(await importOriginal()),
);

/**
 * Reading a receipt with AI, real AppModule on real Postgres with a fake model. Covers
 * authentication on every route, the refusal of an AI connection token, the `receiptReading` flag,
 * that one person's opt-in is theirs alone, and that a read saves nothing but its own log row.
 */
const dbMode = resolveDbTestMode(process.env);

// Built at runtime: a literal assigned to an env variable reads as a secret to the scanner.
const FAKE_KEY = ["sk", "ant", "authz"].join("-");
const READ = "/tax-records/read-receipt?source=rental";
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

describe.skipIf(dbMode === "skip")("authz: receipt reading (real Postgres)", () => {
  let h: AuthzHarness;
  const read = vi.fn<ReceiptReadClient["read"]>();
  const exercised = new Set<string>();
  const ran = (key: string, kind: "authn" | "idor" = "idor") => exercised.add(`${key}:${kind}`);

  beforeAll(async () => {
    h = await bootAuthzHarness({
      env: { RECEIPT_READING_ENABLED: "true", ANTHROPIC_API_KEY: FAKE_KEY },
      overrides: (b) =>
        b.overrideProvider(RECEIPT_READ_SOURCE).useValue({ current: () => ({ read }) }),
    });
  }, 60_000);

  afterAll(async () => {
    const expected = Object.entries(ROUTE_MATRIX)
      .filter(([, row]) => row.status === "covered" && row.spec === "receipt-reading")
      .flatMap(([key]) => [`${key}:authn`, `${key}:idor`])
      .sort();
    expect([...exercised].sort()).toEqual(expected);
    await h?.close();
  });

  const setFlag = async (state: "off" | "testers" | "on") => {
    await h.dataSource.query(
      `INSERT INTO "feature_states" ("key", "state") VALUES ('receiptReading', $1)
       ON CONFLICT ("key") DO UPDATE SET "state" = EXCLUDED."state"`,
      [state],
    );
    h.app.get(FeatureStatesService).forget();
  };

  const send = (token: string | undefined, bytes = JPEG, type = "image/jpeg") =>
    h.upload(READ, token, bytes, type, undefined, "post");
  const optIn = (token: string, enabled = true) =>
    h.call("put", "/me/receipt-reading-consent", token, { enabled });

  beforeEach(async () => {
    await truncateAll(h.dataSource);
    await h.resetRateLimits();
    await setFlag("on");
    read.mockReset().mockResolvedValue({
      outcome: "answered",
      costMicroUsd: 700,
      answer: {
        is_receipt: true,
        merchant: "Bell Hardware",
        date: null,
        total: "29.74",
        currency: "GBP",
        category: null,
      },
    });
  });

  it("no, expired and dev-bypass tokens and an AI connection token get 401, nothing sent or written", async () => {
    await shareWithAi(h.dataSource, [USER_A]);
    const minted = await h.call("post", "/mcp-tokens", h.tokens.a, {
      name: "agent",
      expiryDays: 30,
    });
    expect(minted.status).toBe(201);
    const pat = parseBody(CreateMcpTokenResponse, minted.body).rawToken;
    for (const token of [undefined, h.tokens.expired, h.tokens.dev, pat]) {
      expect((await send(token)).status).toBe(401);
      expect((await h.call("get", "/receipt-reading/status", token)).status).toBe(401);
      expect(
        (await h.call("put", "/me/receipt-reading-consent", token, { enabled: true })).status,
      ).toBe(401);
    }
    expect(read).not.toHaveBeenCalled();
    const [consents] = await h.dataSource.query(
      `SELECT count(*)::int AS n FROM consents WHERE kind = 'ai_receipts'`,
    );
    expect(consents.n).toBe(0);
    ran("POST /tax-records/read-receipt", "authn");
    ran("GET /receipt-reading/status", "authn");
    ran("PUT /me/receipt-reading-consent", "authn");
  });

  it("one person's opt-in is theirs alone, and a read saves only its own log row", async () => {
    const on = await optIn(h.tokens.a);
    expect(on.status).toBe(200);
    expect(parseBody(ReceiptReadingStatusResponse, on.body)).toEqual({
      enabled: true,
      optedIn: true,
    });
    ran("PUT /me/receipt-reading-consent");
    const b = await h.call("get", "/receipt-reading/status", h.tokens.b);
    expect(parseBody(ReceiptReadingStatusResponse, b.body)).toEqual({
      enabled: true,
      optedIn: false,
    });
    ran("GET /receipt-reading/status");

    const refused = await send(h.tokens.b);
    expect(refused.status).toBe(403);
    expect(refused.body).toMatchObject({ code: "receipt_reading_consent_required" });
    expect(read).not.toHaveBeenCalled();

    const done = await send(h.tokens.a);
    expect(done.status).toBe(200);
    expect(parseBody(ReadReceiptResponse, done.body)).toEqual({
      status: "read",
      reading: {
        merchant: "Bell Hardware",
        date: null,
        amount: 29.74,
        currency: "GBP",
        category: null,
      },
    });
    expect(read.mock.calls[0]?.[1]).toEqual({
      bytes: JPEG,
      mimeType: "image/jpeg",
      source: "rental",
    });
    expect(await h.dataSource.query(`SELECT outcome, cost_micro_usd FROM receipt_reads`)).toEqual([
      { outcome: "read", cost_micro_usd: 700 },
    ]);
    const [records] = await h.dataSource.query(`SELECT count(*)::int AS n FROM tax_records`);
    expect(records.n).toBe(0);
    expect(h.receiptStore.objects.size).toBe(0);
    ran("POST /tax-records/read-receipt");
  });

  it("answers 404 feature_disabled while the flag is off, and still lets a person turn it off", async () => {
    await optIn(h.tokens.a);
    await setFlag("off");
    const asked = await send(h.tokens.a);
    expect(asked.status).toBe(404);
    expect(asked.body).toMatchObject({ code: "feature_disabled" });
    expect((await optIn(h.tokens.b)).status).toBe(404);
    const off = await optIn(h.tokens.a, false);
    expect(off.status).toBe(200);
    expect(off.body).toEqual({ enabled: false, optedIn: false });
  });

  it("refuses a source with no receipts, a file of another type and one that is too large", async () => {
    await optIn(h.tokens.a);
    const paye = await h.upload(
      "/tax-records/read-receipt?source=paye",
      h.tokens.a,
      JPEG,
      "image/jpeg",
      undefined,
      "post",
    );
    expect(paye.status).toBe(400);
    expect((await send(h.tokens.a, JPEG, "image/png")).status).toBe(415);
    // A receipt can be stored as a PDF, but AI reads photos only.
    const pdf = await send(h.tokens.a, Buffer.from("%PDF-1.4\n"), "application/pdf");
    expect(pdf.status).toBe(415);
    // An image may be 2 MiB (2 x 1,024 x 1,024 bytes); this one is a byte more.
    const big = Buffer.alloc(2 * 1024 * 1024 + 1);
    big.set([0xff, 0xd8, 0xff]);
    expect((await send(h.tokens.a, big, "image/jpeg")).status).toBe(413);
    expect(read).not.toHaveBeenCalled();
  });
});
