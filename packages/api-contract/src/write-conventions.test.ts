import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";
import {
  etagFor,
  IdempotencyKey,
  MAX_ETAG_LIST,
  parseEtag,
  parseEtagList,
  ResourceEtag,
} from "./http-headers.js";
import { allRoutes, isIdempotentRoute, UNCONDITIONAL_UPDATE_ROUTES } from "./manifest.js";
import type { RouteDefinition } from "./manifest.js";
import { buildOpenApiDocument, openApiPath } from "./openapi.js";
import { NEXT_CURSOR_HEADER, PAGE_LIMITS, PageCursor, pageQuery } from "./pagination.js";
import { isConditionalRoute, successStatusOf } from "./route-definition.js";

const queryKeys = (route: RouteDefinition): Array<string> =>
  route.query instanceof z.ZodObject ? Object.keys(route.query.shape) : [];

/** The parts of an OpenAPI operation these tests read; unknown keys pass through untouched. */
const operationSchema = z
  .object({
    parameters: z.array(z.object({ name: z.string(), in: z.string() }).loose()).optional(),
    responses: z.record(
      z.string(),
      z.object({ headers: z.record(z.string(), z.unknown()).optional() }).loose(),
    ),
  })
  .loose();
const pathsSchema = z.object({
  paths: z.record(z.string(), z.record(z.string(), z.unknown())),
});
const operation = (route: RouteDefinition) =>
  operationSchema.parse(
    pathsSchema.parse(buildOpenApiDocument()).paths[openApiPath(route)]?.[
      route.method.toLowerCase()
    ],
  );

describe("pagination law (BE-09, audit M-API1)", () => {
  it("every GET route whose response is an array declares limit and cursor and a page kind", () => {
    const lists = allRoutes.filter((r) => r.method === "GET" && r.response instanceof z.ZodArray);
    expect(lists.length).toBeGreaterThan(0);
    const offenders = lists
      .filter((r) => !r.page || !queryKeys(r).includes("limit") || !queryKeys(r).includes("cursor"))
      .map((r) => r.id);
    expect(offenders).toEqual([]);
  });

  it("only list routes are paginated, and each limit is capped at its kind's maximum", () => {
    for (const route of allRoutes.filter((r) => r.page)) {
      expect(route.method, route.id).toBe("GET");
      const { page: kind, query } = route;
      if (!kind || !query) {
        throw new Error(`${route.id} is paginated but has no page kind or query schema`);
      }
      expect(query.safeParse({ limit: String(PAGE_LIMITS[kind].max) }).success, route.id).toBe(
        true,
      );
      expect(query.safeParse({ limit: String(PAGE_LIMITS[kind].max + 1) }).success).toBe(false);
      expect(query.safeParse({ limit: "0" }).success, route.id).toBe(false);
    }
  });

  it("keeps small per-user lists whole by default", () => {
    // The lists the web client reads whole until BE-10 follows X-Next-Cursor are larger.
    const wholeForWeb: Record<string, number> = {
      accountDetails: 5000,
      tax: 2000,
    };
    for (const [kind, limits] of Object.entries(PAGE_LIMITS)) {
      expect(limits.default, kind).toBeLessThanOrEqual(limits.max);
      expect(limits.max, kind).toBeLessThanOrEqual(wholeForWeb[kind] ?? 500);
    }
    expect(PAGE_LIMITS.accountDetails).toEqual({ default: 5000, max: 5000 });
    expect(PAGE_LIMITS.tax).toEqual({ default: 2000, max: 2000 });
    expect(PAGE_LIMITS.accounts).toEqual({ default: 500, max: 500 });
    expect(PAGE_LIMITS.activity).toEqual({ default: 100, max: 500 });
  });

  it("parses limit from the query string and rejects a malformed cursor or an unknown key", () => {
    const query = pageQuery("budget");
    expect(query.parse({ limit: "25", cursor: "eyJrIjpbXX0" })).toEqual({
      limit: 25,
      cursor: "eyJrIjpbXX0",
    });
    expect(query.parse({})).toEqual({});
    expect(query.safeParse({ cursor: "not a cursor!" }).success).toBe(false);
    expect(query.safeParse({ limit: "2.5" }).success).toBe(false);
    expect(query.safeParse({ page: "2" }).success).toBe(false);
    expect(PageCursor.safeParse("a".repeat(513)).success).toBe(false);
  });

  it("documents limit, cursor and the X-Next-Cursor header on every paginated route", () => {
    for (const route of allRoutes.filter((r) => r.page)) {
      const op = operation(route);
      const names = (op.parameters ?? []).map((p) => p.name);
      expect(names, route.id).toEqual(expect.arrayContaining(["limit", "cursor"]));
      expect(op.responses["200"]?.headers?.[NEXT_CURSOR_HEADER], route.id).toBeDefined();
    }
  });
});

describe("idempotency keys (BE-09, audit M7)", () => {
  it("applies to every POST that adds rows except imports.stage, mcpTokens.create and bankConnections.connect", () => {
    expect(
      allRoutes
        .filter(isIdempotentRoute)
        .map((r) => r.id)
        .sort(),
    ).toEqual([
      "accounts.create",
      "accounts.createGoal",
      "accounts.createMortgageWithProperty",
      "accounts.saveHomePair",
      "budget.addCategory",
      "budget.create",
      "business.addCost",
      "business.addDate",
      "business.addMoneyIn",
      "business.addPayment",
      "business.addPerson",
      "features.addReview",
      "feedback.create",
      "invoicing.createInvoice",
      "invoicing.createWorkLog",
      "invoicing.startWorkTimer",
      "plans.create",
      "profile.createPayHistory",
      "profile.createPayHours",
      "splitCosts.addCost",
      "splitCosts.addPayment",
      "splitCosts.addPerson",
      "splitCosts.createGroup",
      "tax.bulkCreate",
      "tax.create",
    ]);
  });

  it("documents the header, the replay header and the 409 and 422 answers", () => {
    for (const route of allRoutes.filter(isIdempotentRoute)) {
      const op = operation(route);
      expect(op.parameters?.find((p) => p.name === "Idempotency-Key")?.in, route.id).toBe("header");
      expect(
        op.responses[String(successStatusOf(route))]?.headers?.["Idempotent-Replayed"],
        route.id,
      ).toBeDefined();
      expect(op.responses["409"], route.id).toBeDefined();
      expect(op.responses["422"], route.id).toBeDefined();
    }
  });

  it("accepts 1 to 255 printable ASCII characters", () => {
    expect(IdempotencyKey.safeParse("a").success).toBe(true);
    expect(IdempotencyKey.safeParse("x".repeat(255)).success).toBe(true);
    expect(IdempotencyKey.safeParse("").success).toBe(false);
    expect(IdempotencyKey.safeParse("x".repeat(256)).success).toBe(false);
    expect(IdempotencyKey.safeParse("tab\there").success).toBe(false);
    expect(IdempotencyKey.safeParse("café").success).toBe(false);
  });
});

describe("conditional updates (BE-09, audit M7, L15)", () => {
  it("accounts, budget entries, tax records, the profile and month snapshots accept If-Match", () => {
    expect(
      allRoutes
        .filter((r) => r.etag === "conditional")
        .map((r) => r.id)
        .sort(),
    ).toEqual([
      "accounts.update",
      "accounts.updateGoal",
      "aiDataAccess.update",
      "budget.update",
      "business.save",
      "business.saveBalance",
      "business.updateCost",
      "business.updateDate",
      "business.updateMoneyIn",
      "business.updatePayment",
      "business.updatePerson",
      "business.uploadReceipt",
      "features.setState",
      "feedback.adminUpdate",
      "invoicing.changeInvoicePaidDate",
      "invoicing.markInvoiceUnpaid",
      "invoicing.syncInvoiceToTax",
      "invoicing.updateInvoice",
      "invoicing.updateSettings",
      "invoicing.updateWorkLog",
      "plans.update",
      "profile.update",
      "profile.updatePayHistory",
      "retirementPlan.upsert",
      "snapshots.upsert",
      "splitCosts.endAccess",
      "splitCosts.updateCost",
      "splitCosts.updateGroup",
      "splitCosts.updatePerson",
      "tax.update",
      "tax.uploadReceipt",
    ]);
    for (const route of allRoutes.filter((r) => r.etag === "conditional")) {
      const op = operation(route);
      expect(op.parameters?.find((p) => p.name === "If-Match")?.in, route.id).toBe("header");
      expect(op.responses["412"], route.id).toBeDefined();
      expect(op.responses["200"]?.headers?.ETag, route.id).toBeDefined();
    }
  });

  it("every PATCH and PUT route is conditional, or a listed exception (BE-16, shrink-only)", () => {
    const unconditional = allRoutes
      .filter((r) => (r.method === "PATCH" || r.method === "PUT") && !isConditionalRoute(r))
      .map((r) => r.id)
      .sort();
    expect(unconditional).toEqual([...UNCONDITIONAL_UPDATE_ROUTES].sort());
    expect(unconditional).toEqual([
      "adverts.save",
      "ask.setConsent",
      "checkInReminders.update",
      "newsEmails.update",
      "profile.updateChecklist",
      "receiptReading.setConsent",
      "viewAccess.update",
    ]);
  });

  it("reads an If-Match list of ETags, and rejects a list with anything else in it", () => {
    const a = etagFor(new Date("2026-11-14T09:30:00.123Z"));
    const b = etagFor(new Date("2026-11-15T10:00:00.000Z"));
    expect(parseEtagList(`${a}, ${b}`)?.map((d) => d.toISOString())).toEqual([
      "2026-11-14T09:30:00.123Z",
      "2026-11-15T10:00:00.000Z",
    ]);
    expect(parseEtagList(a)).toHaveLength(1);
    expect(parseEtagList(`${a}, *`)).toBeNull();
    expect(parseEtagList("")).toBeNull();
    expect(parseEtagList(`${a},`)).toBeNull();
    expect(parseEtagList(Array.from({ length: MAX_ETAG_LIST }, () => a).join(","))).toHaveLength(
      MAX_ETAG_LIST,
    );
    expect(parseEtagList(Array.from({ length: MAX_ETAG_LIST + 1 }, () => a).join(","))).toBeNull();
  });

  it("round-trips an ETag and rejects anything else", () => {
    const at = new Date("2026-11-14T09:30:00.123Z");
    expect(etagFor(at)).toBe('"2026-11-14T09:30:00.123Z"');
    expect(parseEtag(etagFor(at))?.toISOString()).toBe(at.toISOString());
    expect(parseEtag(`W/${etagFor(at)}`)?.toISOString()).toBe(at.toISOString());
    expect(parseEtag("*")).toBeNull();
    expect(parseEtag("2026-11-14T09:30:00.123Z")).toBeNull();
    expect(parseEtag('"2026-13-40T99:99:99.999Z"')).toBeNull();
  });

  it("takes only a whole quoted ISO date-time as a strong ETag", () => {
    // The documented form is exactly `"<ISO date-time>"`, so text before or after it is refused.
    expect(ResourceEtag.safeParse('"2026-11-14T09:30:00.000Z"').success).toBe(true);
    expect(ResourceEtag.safeParse('x"2026-11-14T09:30:00.000Z"').success).toBe(false);
    expect(ResourceEtag.safeParse('"2026-11-14T09:30:00.000Z"x').success).toBe(false);
  });

  it("refuses a quoted value that is a date but not one of this API's ETags", () => {
    // A quoted plain date is a valid date for `new Date()`, but not the ETag form, so no version.
    expect(parseEtag('"2026-11-14"')).toBeNull();
  });

  it("treats W/ as a weak prefix only at the start, never inside the value", () => {
    expect(parseEtag('"2026-11-14TW/09:30:00.123Z"')).toBeNull();
  });
});
