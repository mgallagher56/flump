import { describe, expect, it } from "vite-plus/test";
import type { z } from "zod";
import {
  allRoutes,
  CONTRACT_GROUPS,
  findRoute,
  NON_JSON_RESPONSE_ROUTES,
  successStatusOf,
} from "./manifest.js";
import { checkAgainst } from "./validate.js";

describe("route manifest", () => {
  it("has 189 routes (64 before the 16 invoicing (restore to draft added 17 Dec 2026), 5 account-goal routes (3 until several goals per account on 10 Dec 2026), the terms status route, 13 household routes (8 until per-item sharing and the household view, 10 until retirement for two, both on 20 Dec 2026, 13 until the Child Benefit charge for two on 21 Dec 2026, 15 until the joint summary and its switch were removed on 23 Dec 2026), the session sign-out, the profile email route, the export summary, the 2 home pair routes, the workspace read and the receipt upload (11 Dec 2026), the 4 feedback routes, the rollout flags read (12 Dec 2026), the public flags list and the 4 rollout admin routes (16 Dec 2026), the 4 Flump Plus billing routes, the admin manual Plus switch and its read (17 Dec 2026), the 3 hours log routes (18 Dec 2026) and the 3 AI question routes (19 Dec 2026), the RevenueCat webhook, the legal change email route and the 3 check-in reminder routes and the 2 AI data access routes, the 2 AI connection routes and the 3 OAuth discovery routes (20 Dec 2026), the AI connection approve and update routes and the 4 work timer routes (21 Dec 2026), the 21 Split costs routes, the 5 business routes, the exchange rates route, the 3 receipt reading routes, the 5 news email routes and the 8 Flump Plus for two routes (22 Dec 2026); the 2 wellbeing-question routes were removed on 28 Nov 2026) with unique ids and unique method+path pairs", () => {
    expect(allRoutes).toHaveLength(189);
    expect(new Set(allRoutes.map((r) => r.id)).size).toBe(allRoutes.length);
    expect(new Set(allRoutes.map((r) => `${r.method} ${r.path}`)).size).toBe(allRoutes.length);
  });

  it("has no transactions routes (system audit slice 9: only the deleted mobile app called them)", () => {
    expect(allRoutes.filter((r) => r.id.startsWith("transactions."))).toEqual([]);
    expect(allRoutes.filter((r) => r.path === "transactions")).toEqual([]);
  });

  it("only uses declared groups and resolves alias targets", () => {
    const ids = new Set(allRoutes.map((r) => r.id));
    for (const route of allRoutes) {
      expect(CONTRACT_GROUPS).toContain(route.group);
      if (route.aliasOf) {
        expect(ids.has(route.aliasOf)).toBe(true);
      }
    }
  });

  it("every body-carrying mutation declares a body schema (shrink-only exceptions)", () => {
    const bodyless = allRoutes
      .filter((r) => ["POST", "PATCH", "PUT"].includes(r.method) && !r.body && !r.rawBody)
      .map((r) => r.id)
      .sort();
    expect(bodyless).toEqual([
      "bankConnections.refresh",
      "mcp.post",
      "profile.sendPasswordReset",
      "session.signOut",
    ]);
  });

  it("only raw-body routes take raw bytes, never together with a JSON body schema", () => {
    const raw = allRoutes.filter((r) => r.rawBody);
    expect(raw.map((r) => r.id).sort()).toEqual([
      "billing.revenueCatWebhook",
      "billing.stripeWebhook",
      "newsEmails.resendWebhook",
      "receiptReading.read",
      "tax.uploadReceipt",
    ]);
    for (const route of raw) {
      expect(route.body, route.id).toBeUndefined();
    }
    const receipt = raw.find((r) => r.id === "tax.uploadReceipt");
    expect(receipt?.rawBody?.contentTypes).toEqual([
      "image/png",
      "image/jpeg",
      "image/webp",
      "application/pdf",
    ]);
    const webhook = raw.find((r) => r.id === "billing.stripeWebhook");
    expect(webhook?.rawBody?.contentTypes).toEqual(["application/json"]);
    const revenueCat = raw.find((r) => r.id === "billing.revenueCatWebhook");
    expect(revenueCat?.rawBody).toEqual({ contentTypes: ["application/json"], maxBytes: 262_144 });
  });

  it("every route declares a response schema, except the non-JSON ones (E21) and 204s", () => {
    const missing = allRoutes
      .filter((r) => !r.response && successStatusOf(r) !== 204)
      .map((r) => r.id)
      .sort();
    expect(missing).toEqual([...NON_JSON_RESPONSE_ROUTES].sort());
    for (const id of NON_JSON_RESPONSE_ROUTES) {
      expect(allRoutes.find((r) => r.id === id)?.response).toBeUndefined();
    }
  });

  it("a 204 route has no response schema, and the only POST 204s are the session sign-out, the reminder unsubscribe and the website's news form", () => {
    const noContent = allRoutes.filter((r) => successStatusOf(r) === 204);
    for (const route of noContent) {
      expect(route.response, route.id).toBeUndefined();
    }
    expect(noContent.filter((r) => r.method === "POST").map((r) => r.id)).toEqual([
      "checkInReminders.unsubscribe",
      "newsEmails.requestFromSite",
      "newsEmails.confirm",
      "session.signOut",
    ]);
  });

  it("declares the session sign-out as an authenticated, bodyless POST answering 204", () => {
    expect(findRoute("POST", "session/sign-out")).toMatchObject({
      id: "session.signOut",
      auth: "user",
      status: 204,
    });
    expect(findRoute("POST", "session/sign-out")?.body).toBeUndefined();
  });

  it("findRoute matches on method and path template", () => {
    expect(findRoute("PATCH", "user-profile")?.id).toBe("profile.update");
    expect(findRoute("GET", "nope")).toBeUndefined();
  });
});

const body = (id: string): z.ZodType => {
  const schema = allRoutes.find((r) => r.id === id)?.body;
  if (!schema) {
    throw new Error(`no request body schema for ${id}`);
  }
  return schema;
};

describe("request schemas", () => {
  it("accepts a typical budget create and reports the deprecated alias as valid", () => {
    expect(
      checkAgainst(body("budget.create"), { category: "living", title: "Rent", amount: 900 }).ok,
    ).toBe(true);
  });

  it("flags unknown keys, wrong types and nulls on NOT NULL account fields", () => {
    const result = checkAgainst(body("accounts.update"), {
      name: null,
      balance: "12",
      userId: "x",
    });
    expect(result).toEqual({
      ok: false,
      issues: expect.arrayContaining([
        expect.objectContaining({ path: "name", code: "invalid_type" }),
        expect.objectContaining({ path: "balance", code: "invalid_type" }),
        { path: "userId", code: "unrecognized_keys", message: "Unknown field" },
      ]),
    });
  });

  it("accepts a mortgage with its property and refuses a link, a type or a property at £0", () => {
    const pair = body("accounts.createMortgageWithProperty");
    const ok = { mortgage: { name: "Mortgage", balance: 186_000 }, property: { balance: 310_000 } };
    expect(checkAgainst(pair, ok).ok).toBe(true);
    expect(checkAgainst(pair, { ...ok, property: { balance: 0 } }).ok).toBe(false);
    expect(checkAgainst(pair, { ...ok, mortgage: { ...ok.mortgage, type: "Mortgage" } }).ok).toBe(
      false,
    );
    expect(
      checkAgainst(pair, {
        ...ok,
        mortgage: { ...ok.mortgage, linkedAccountId: "6f1c6a4e-5b0e-4a63-9d0a-3f2f2a9d1c11" },
      }).ok,
    ).toBe(false);
    expect(checkAgainst(body("accounts.update"), { repaymentType: "part-and-part" }).ok).toBe(
      false,
    );
    expect(checkAgainst(body("accounts.update"), { accountSubtype: "rental" }).ok).toBe(true);
  });

  it("validates mortgage term fields", () => {
    const create = { name: "Home", type: "Mortgage", balance: -200_000 };
    expect(
      checkAgainst(body("accounts.create"), {
        ...create,
        termMonths: 300,
        fixedRateEndDate: "2028-03-31",
      }).ok,
    ).toBe(true);
    expect(checkAgainst(body("accounts.create"), { ...create, termMonths: 0 }).ok).toBe(false);
    expect(checkAgainst(body("accounts.update"), { termMonths: 2.5 }).ok).toBe(false);
    expect(checkAgainst(body("accounts.update"), { fixedRateEndDate: "2028-02-30" }).ok).toBe(
      false,
    );
    expect(checkAgainst(body("accounts.update"), { termMonths: null }).ok).toBe(true);
  });

  it("never puts values in issues", () => {
    const result = checkAgainst(body("accounts.create"), { name: "secret-name", balance: 1.005 });
    expect(JSON.stringify(result)).not.toContain("secret-name");
  });

  it("rejects a never-expiring PAT and an over-long name", () => {
    expect(checkAgainst(body("mcpTokens.create"), { name: "x", expiryDays: null }).ok).toBe(false);
    expect(checkAgainst(body("mcpTokens.create"), { name: "x".repeat(65) }).ok).toBe(false);
    expect(checkAgainst(body("mcpTokens.create"), { name: "agent", expiryDays: 90 }).ok).toBe(true);
  });

  it("rejects tax records with impossible dates and oversized bulk arrays", () => {
    const record = {
      type: "income",
      source: "paye",
      category: "paye_bonus",
      name: "Bonus",
      amount: 100,
      date: "2026-02-30",
    };
    expect(checkAgainst(body("tax.create"), record).ok).toBe(false);
    expect(checkAgainst(body("tax.create"), { ...record, date: "2026-04-06" }).ok).toBe(true);
    const many = Array.from({ length: 501 }, () => ({ ...record, date: "2026-04-06" }));
    expect(checkAgainst(body("tax.bulkCreate"), { records: many }).ok).toBe(false);
  });
});
