import { describe, expect, it } from "vite-plus/test";
import {
  ADDRESS_KEYED_RATE_LIMIT_CLASSES,
  FAIL_CLOSED_RATE_LIMIT_CLASSES,
  IP_OVERRIDE_RATE_LIMIT_CLASSES,
  isExemptPath,
  RATE_LIMIT_POLICIES,
  SHARED_RATE_LIMIT_CLASSES,
} from "./rate-limit.decorator";
import { RateLimitStore } from "./rate-limit.store";

const MIN = 60_000;

describe("isExemptPath", () => {
  it("exempts /mcp and everything under it, with or without a query", () => {
    expect(isExemptPath("/mcp")).toBe(true);
    expect(isExemptPath("/mcp/messages")).toBe(true);
    expect(isExemptPath("/mcp/messages?session=1")).toBe(true);
    expect(isExemptPath("/mcp?x=1")).toBe(true);
  });

  it("does not exempt other paths that merely start with /mcp", () => {
    expect(isExemptPath("/mcpx")).toBe(false);
    expect(isExemptPath("/api/mcp")).toBe(false);
    expect(isExemptPath(undefined)).toBe(false);
  });
});

describe("credential policy (E20 section 6: 3 per 15 minutes, 10 per day)", () => {
  it("refuses the eleventh attempt in a day even when spread across 15 minute windows", () => {
    const store = new RateLimitStore();
    const policy = RATE_LIMIT_POLICIES.credential;
    // Three attempts at 0, 15, 30 and 45 minutes would be 12; the day window stops at 10:
    // 3 + 3 + 3 + 1 = 10 allowed, and the eleventh (at 45 minutes) is refused by the day window.
    const allowed: Array<boolean> = [];
    for (const minute of [0, 15, 30, 45]) {
      for (let i = 0; i < 3; i++) {
        allowed.push(store.hit("k", policy, minute * MIN + i).allowed);
      }
    }
    expect(allowed.filter(Boolean)).toHaveLength(10);
    const refused = store.hit("k", policy, 46 * MIN);
    expect(refused.allowed).toBe(false);
    // The day window is 24 * 60 * 60 * 1000 = 86 400 000 ms.
    expect(refused.exceeded?.windowMs).toBe(86_400_000);
  });
});

describe("household invitation classes (E34 C3)", () => {
  it("previewing and accepting is as strict as redeeming a beta invite: 5 an hour", () => {
    expect(RATE_LIMIT_POLICIES.householdInviteAccept).toEqual([{ limit: 5, windowMs: 3_600_000 }]);
    expect(RATE_LIMIT_POLICIES.householdInviteAccept).toEqual(RATE_LIMIT_POLICIES.inviteRedeem);
  });

  it("making a link is 10 an hour", () => {
    expect(RATE_LIMIT_POLICIES.householdInviteCreate).toEqual([{ limit: 10, windowMs: 3_600_000 }]);
  });

  it("both are shared across replicas and fail closed; accepting is counted per address too", () => {
    for (const cls of ["householdInviteAccept", "householdInviteCreate"] as const) {
      expect(SHARED_RATE_LIMIT_CLASSES.has(cls)).toBe(true);
      expect(FAIL_CLOSED_RATE_LIMIT_CLASSES.has(cls)).toBe(true);
    }
    expect(ADDRESS_KEYED_RATE_LIMIT_CLASSES.has("householdInviteAccept")).toBe(true);
    expect(ADDRESS_KEYED_RATE_LIMIT_CLASSES.has("householdInviteCreate")).toBe(false);
  });
});

describe("accountEmail class", () => {
  it("allows 30 requests per minute in process memory only", () => {
    expect(RATE_LIMIT_POLICIES.accountEmail).toEqual([{ limit: 30, windowMs: 60_000 }]);
    expect(SHARED_RATE_LIMIT_CLASSES.has("accountEmail")).toBe(false);
    expect(FAIL_CLOSED_RATE_LIMIT_CLASSES.has("accountEmail")).toBe(false);
    expect(ADDRESS_KEYED_RATE_LIMIT_CLASSES.has("accountEmail")).toBe(false);
  });
});

describe("stripeWebhook class", () => {
  it("overrides the per-IP ceiling with 3000 requests per minute in process memory", () => {
    expect(RATE_LIMIT_POLICIES.stripeWebhook).toEqual([{ limit: 3000, windowMs: 60_000 }]);
    expect(IP_OVERRIDE_RATE_LIMIT_CLASSES.has("stripeWebhook")).toBe(true);
    expect(SHARED_RATE_LIMIT_CLASSES.has("stripeWebhook")).toBe(false);
    expect(FAIL_CLOSED_RATE_LIMIT_CLASSES.has("stripeWebhook")).toBe(false);
  });
});
