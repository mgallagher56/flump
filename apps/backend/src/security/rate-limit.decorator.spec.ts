import { describe, expect, it } from "vite-plus/test";
import {
  ADDRESS_KEYED_RATE_LIMIT_CLASSES,
  FAIL_CLOSED_RATE_LIMIT_CLASSES,
  IP_OVERRIDE_RATE_LIMIT_CLASSES,
  isExemptPath,
  RATE_LIMIT_CLASS,
  RATE_LIMIT_POLICIES,
  RATE_LIMIT_SKIP,
  RateLimit,
  SHARED_RATE_LIMIT_CLASSES,
  SkipRateLimit,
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

describe("changing the sign-in email", () => {
  it("sends 3 codes in 15 minutes and 10 a day", () => {
    expect(RATE_LIMIT_POLICIES.emailChangeStart).toEqual(RATE_LIMIT_POLICIES.credential);
  });

  it("allows 5 tries at a code in 15 minutes and 20 a day, too few to guess six digits", () => {
    expect(RATE_LIMIT_POLICIES.emailChangeConfirm).toEqual([
      { limit: 5, windowMs: 900_000 },
      { limit: 20, windowMs: 86_400_000 },
    ]);
  });

  it("counts across every copy of the backend, and refuses when it cannot count", () => {
    for (const cls of ["emailChangeStart", "emailChangeConfirm"] as const) {
      expect(SHARED_RATE_LIMIT_CLASSES.has(cls)).toBe(true);
      expect(FAIL_CLOSED_RATE_LIMIT_CLASSES.has(cls)).toBe(true);
    }
  });
});

describe("household invitation classes (E34 C3)", () => {
  it("previewing and accepting is 5 an hour", () => {
    expect(RATE_LIMIT_POLICIES.householdInviteAccept).toEqual([{ limit: 5, windowMs: 3_600_000 }]);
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

describe("Flump Plus for two link classes", () => {
  it("opening and accepting is 5 an hour, making one 10 an hour", () => {
    expect(RATE_LIMIT_POLICIES.plusInviteAccept).toEqual([{ limit: 5, windowMs: 3_600_000 }]);
    expect(RATE_LIMIT_POLICIES.plusInviteCreate).toEqual([{ limit: 10, windowMs: 3_600_000 }]);
  });

  it("both are shared across replicas and fail closed; accepting is counted per address too", () => {
    for (const cls of ["plusInviteAccept", "plusInviteCreate"] as const) {
      expect(SHARED_RATE_LIMIT_CLASSES.has(cls)).toBe(true);
      expect(FAIL_CLOSED_RATE_LIMIT_CLASSES.has(cls)).toBe(true);
    }
    expect(ADDRESS_KEYED_RATE_LIMIT_CLASSES.has("plusInviteAccept")).toBe(true);
    expect(ADDRESS_KEYED_RATE_LIMIT_CLASSES.has("plusInviteCreate")).toBe(false);
  });
});

describe("business link classes", () => {
  it("opening and accepting is 5 an hour, making one 20 an hour", () => {
    expect(RATE_LIMIT_POLICIES.businessInviteAccept).toEqual([{ limit: 5, windowMs: 3_600_000 }]);
    expect(RATE_LIMIT_POLICIES.businessInviteCreate).toEqual([{ limit: 20, windowMs: 3_600_000 }]);
  });

  it("both are shared across replicas and fail closed; accepting is counted per address too", () => {
    for (const cls of ["businessInviteAccept", "businessInviteCreate"] as const) {
      expect(SHARED_RATE_LIMIT_CLASSES.has(cls)).toBe(true);
      expect(FAIL_CLOSED_RATE_LIMIT_CLASSES.has(cls)).toBe(true);
    }
    expect(ADDRESS_KEYED_RATE_LIMIT_CLASSES.has("businessInviteAccept")).toBe(true);
    expect(ADDRESS_KEYED_RATE_LIMIT_CLASSES.has("businessInviteCreate")).toBe(false);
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

describe("dataExportSummary class", () => {
  it("allows 120 an hour, shared across replicas like the export, failing open", () => {
    expect(RATE_LIMIT_POLICIES.dataExportSummary).toEqual([{ limit: 120, windowMs: 3_600_000 }]);
    expect(SHARED_RATE_LIMIT_CLASSES.has("dataExportSummary")).toBe(true);
    expect(SHARED_RATE_LIMIT_CLASSES.has("dataExport")).toBe(true);
    expect(FAIL_CLOSED_RATE_LIMIT_CLASSES.has("dataExportSummary")).toBe(false);
    expect(ADDRESS_KEYED_RATE_LIMIT_CLASSES.has("dataExportSummary")).toBe(false);
  });
});

describe("billing class", () => {
  it("allows 10 requests per hour in shared store, failing open and without IP override", () => {
    expect(RATE_LIMIT_POLICIES.billing).toEqual([{ limit: 10, windowMs: 3_600_000 }]);
    expect(SHARED_RATE_LIMIT_CLASSES.has("billing")).toBe(true);
    expect(FAIL_CLOSED_RATE_LIMIT_CLASSES.has("billing")).toBe(false);
    expect(ADDRESS_KEYED_RATE_LIMIT_CLASSES.has("billing")).toBe(false);
    expect(IP_OVERRIDE_RATE_LIMIT_CLASSES.has("billing")).toBe(false);
  });
});

describe("stripeWebhook class", () => {
  it("overrides the per-IP ceiling with 3000 requests per minute in process memory", () => {
    expect(RATE_LIMIT_POLICIES.stripeWebhook).toEqual([{ limit: 3000, windowMs: 60_000 }]);
    expect(IP_OVERRIDE_RATE_LIMIT_CLASSES.has("stripeWebhook")).toBe(true);
    expect(SHARED_RATE_LIMIT_CLASSES.has("stripeWebhook")).toBe(false);
    expect(FAIL_CLOSED_RATE_LIMIT_CLASSES.has("stripeWebhook")).toBe(false);
    expect(ADDRESS_KEYED_RATE_LIMIT_CLASSES.has("stripeWebhook")).toBe(false);
  });
});

describe("RateLimit and SkipRateLimit decorators", () => {
  it("attach RATE_LIMIT_CLASS and RATE_LIMIT_SKIP metadata", () => {
    class Dummy {
      @RateLimit("billing")
      limited() {}

      @SkipRateLimit()
      skipped() {}
    }
    expect(Reflect.getMetadata(RATE_LIMIT_CLASS, Dummy.prototype.limited)).toBe("billing");
    expect(Reflect.getMetadata(RATE_LIMIT_SKIP, Dummy.prototype.skipped)).toBe(true);
  });
});

describe("view-only access classes", () => {
  it("allows ten links made and five tried in an hour, refused when the count cannot be kept", () => {
    expect(RATE_LIMIT_POLICIES.viewAccessGive).toEqual([{ limit: 10, windowMs: 3_600_000 }]);
    expect(RATE_LIMIT_POLICIES.viewAccessOpen).toEqual([{ limit: 5, windowMs: 3_600_000 }]);
    for (const cls of ["viewAccessGive", "viewAccessOpen"] as const) {
      expect(SHARED_RATE_LIMIT_CLASSES.has(cls)).toBe(true);
      expect(FAIL_CLOSED_RATE_LIMIT_CLASSES.has(cls)).toBe(true);
    }
    expect(ADDRESS_KEYED_RATE_LIMIT_CLASSES.has("viewAccessOpen")).toBe(true);
    expect(ADDRESS_KEYED_RATE_LIMIT_CLASSES.has("viewAccessGive")).toBe(false);
  });
});
