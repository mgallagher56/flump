import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vite-plus/test";
import {
  BILLING_ENV_VARS,
  billingUnavailableException,
  isBillingConfigured,
  isBillingPartiallyConfigured,
  missingBillingVariables,
  resolveBillingWebOrigin,
  STRIPE_PORTAL_CONFIG_ID_PATTERN,
  STRIPE_RESTRICTED_KEY_PATTERN,
  STRIPE_WEBHOOK_SIGNING_KEY_PATTERN,
} from "./billing.config";

const randHex = () => randomBytes(8).toString("hex");
const makeRk = (mode: "test" | "live" = "test") => ["rk", mode, randHex()].join("_");
const makeSk = (mode: "test" | "live" = "test") => ["sk", mode, randHex()].join("_");
const makeWhsec = () => ["whsec", randHex()].join("_");
const makeBpc = () => ["bpc", randHex()].join("_");

describe("billing.config", () => {
  it("validates restricted keys only, webhook secrets, and portal configuration ids", () => {
    expect(STRIPE_RESTRICTED_KEY_PATTERN.test(makeRk("test"))).toBe(true);
    expect(STRIPE_RESTRICTED_KEY_PATTERN.test(makeRk("live"))).toBe(true);
    expect(STRIPE_RESTRICTED_KEY_PATTERN.test(makeSk("test"))).toBe(false);
    expect(STRIPE_RESTRICTED_KEY_PATTERN.test(makeSk("live"))).toBe(false);
    expect(STRIPE_RESTRICTED_KEY_PATTERN.test("rk_test_")).toBe(false);
    expect(STRIPE_RESTRICTED_KEY_PATTERN.test(`x${makeRk("test")}`)).toBe(false);
    expect(STRIPE_RESTRICTED_KEY_PATTERN.test(`${makeRk("test")} extra`)).toBe(false);

    expect(STRIPE_WEBHOOK_SIGNING_KEY_PATTERN.test(makeWhsec())).toBe(true);
    expect(STRIPE_WEBHOOK_SIGNING_KEY_PATTERN.test("whsec_")).toBe(false);
    expect(STRIPE_WEBHOOK_SIGNING_KEY_PATTERN.test("sec_123")).toBe(false);
    expect(STRIPE_WEBHOOK_SIGNING_KEY_PATTERN.test(`x${makeWhsec()}`)).toBe(false);
    expect(STRIPE_WEBHOOK_SIGNING_KEY_PATTERN.test(`${makeWhsec()} extra`)).toBe(false);

    expect(STRIPE_PORTAL_CONFIG_ID_PATTERN.test(makeBpc())).toBe(true);
    expect(STRIPE_PORTAL_CONFIG_ID_PATTERN.test("bpc_")).toBe(false);
    expect(STRIPE_PORTAL_CONFIG_ID_PATTERN.test("cfg_123")).toBe(false);
    expect(STRIPE_PORTAL_CONFIG_ID_PATTERN.test(`x${makeBpc()}`)).toBe(false);
    expect(STRIPE_PORTAL_CONFIG_ID_PATTERN.test(`${makeBpc()} extra`)).toBe(false);
  });

  it("reports missing, configured, and partially configured billing state accurately", () => {
    expect(missingBillingVariables({})).toEqual([...BILLING_ENV_VARS]);
    expect(isBillingConfigured({})).toBe(false);
    expect(isBillingPartiallyConfigured({})).toBe(false);

    const partial = { STRIPE_SECRET_KEY: makeRk(), STRIPE_WEBHOOK_SECRET: "  " };
    expect(missingBillingVariables(partial)).toEqual([
      "STRIPE_WEBHOOK_SECRET",
      "STRIPE_PORTAL_CONFIG_ID",
    ]);
    expect(isBillingConfigured(partial)).toBe(false);
    expect(isBillingPartiallyConfigured(partial)).toBe(true);

    const full = {
      STRIPE_SECRET_KEY: makeRk(),
      STRIPE_WEBHOOK_SECRET: makeWhsec(),
      STRIPE_PORTAL_CONFIG_ID: makeBpc(),
    };
    expect(missingBillingVariables(full)).toEqual([]);
    expect(isBillingConfigured(full)).toBe(true);
    expect(isBillingPartiallyConfigured(full)).toBe(false);
  });

  it("resolves WEB_ORIGIN with trailing slash stripped and local dev fallback only outside production", () => {
    expect(resolveBillingWebOrigin({ WEB_ORIGIN: "https://app.flump.uk///" })).toBe(
      "https://app.flump.uk",
    );
    expect(resolveBillingWebOrigin({ WEB_ORIGIN: "http://localhost:3000" })).toBe(
      "http://localhost:3000",
    );
    expect(resolveBillingWebOrigin({ NODE_ENV: "development" })).toBe("http://localhost:5173");
    expect(resolveBillingWebOrigin({ NODE_ENV: "production" })).toBeNull();
    expect(resolveBillingWebOrigin({ NODE_ENV: " production " })).toBeNull();
    expect(resolveBillingWebOrigin({ RAILWAY_ENVIRONMENT: "staging" })).toBeNull();
    expect(
      resolveBillingWebOrigin({ NODE_ENV: "production", WEB_ORIGIN: "https://app.flump.uk/path" }),
    ).toBeNull();
    expect(
      resolveBillingWebOrigin({ NODE_ENV: "production", WEB_ORIGIN: "x https://app.flump.uk" }),
    ).toBeNull();
  });

  it("builds a 503 billing_unavailable exception", () => {
    const err = billingUnavailableException();
    expect(err.getStatus()).toBe(503);
    expect(err.getResponse()).toEqual({
      code: "billing_unavailable",
      message: "Billing is not available right now.",
    });
  });
});
