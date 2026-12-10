import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { shortId, shortIdIndex } from "./short-ids.js";

// Counts HMACs: the index must compute each record's short id once, however many lookups follow.
const createHmac = vi.hoisted(() => vi.fn<typeof import("node:crypto").createHmac>());
const realHmac = vi.hoisted(() => ({
  current: undefined as typeof import("node:crypto").createHmac | undefined,
}));
vi.mock("node:crypto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:crypto")>();
  createHmac.mockImplementation(actual.createHmac);
  realHmac.current = actual.createHmac;
  return { ...actual, createHmac };
});

const ids = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `11111111-aaaa-4aaa-8aaa-${String(i).padStart(12, "0")}`,
  }));

describe("shortIdIndex", () => {
  beforeEach(() => {
    createHmac.mockClear();
  });

  it("computes one HMAC per record and maps each short id to its record", () => {
    const records = ids(200);
    const index = shortIdIndex("tok_1", "wl", records);
    // 200 records, 200 HMACs: one each, not one per record per lookup.
    expect(createHmac).toHaveBeenCalledTimes(200);
    expect(index.size).toBe(200);
    createHmac.mockClear();
    // Looking up every record's id afterwards is a map read: no more HMACs from the index.
    const lookups = records.map((r) => index.get(`wl_${expectedHex(r.id)}`));
    expect(lookups.every((l, i) => l?.length === 1 && l[0] === records[i]?.id)).toBe(true);
  });

  it("keeps both ids under a colliding short id, so a caller can refuse to guess", () => {
    const index = shortIdIndex("k", "wl", [{ id: "same" }, { id: "same" }, { id: "other" }]);
    expect(index.get(shortId("k", "wl", "same"))).toEqual(["same", "same"]);
    expect(index.get(shortId("k", "wl", "other"))).toEqual(["other"]);
  });

  it("is keyed on the token and the kind", () => {
    const index = shortIdIndex("tok_1", "wl", [{ id: "x" }]);
    expect(index.has(shortId("tok_1", "wl", "x"))).toBe(true);
    expect(index.has(shortId("tok_2", "wl", "x"))).toBe(false);
    expect(index.has(shortId("tok_1", "acc", "x"))).toBe(false);
  });
});

/** The first 12 hex characters of HMAC-SHA256(tok_1, "wl:<id>"), worked out without shortId. */
function expectedHex(id: string): string {
  const hmac = realHmac.current;
  if (!hmac) {
    throw new Error("node:crypto was not loaded");
  }
  return hmac("sha256", "tok_1").update(`wl:${id}`).digest("hex").slice(0, 12);
}
