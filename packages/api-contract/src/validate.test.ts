import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";
import {
  checkAgainst,
  checkServerResponse,
  issuesFromZodError,
  MAX_ISSUES,
  parseAgainst,
  unknownKeys,
} from "./validate.js";

describe("issuesFromZodError", () => {
  it('names an issue on the value itself "(root)", the path the backend contract check strips', () => {
    // apps/backend contract-shadow.interceptor.ts treats the path "(root)" as the body itself.
    const result = z.string().safeParse(12);
    if (result.success) {
      throw new Error("expected a failure");
    }
    expect(issuesFromZodError(result.error).map((issue) => issue.path)).toEqual(["(root)"]);
  });
});

describe("unknownKeys", () => {
  const schema = z.object({ name: z.string() });

  it("reports keys only for a plain object, never the characters of a string", () => {
    expect(unknownKeys(schema, "abc")).toEqual([]);
    expect(unknownKeys(schema, { name: "a", extra: 1 })).toEqual(["extra"]);
  });

  it("reports nothing for null, without throwing", () => {
    expect(unknownKeys(schema, null)).toEqual([]);
  });
});

describe("parseAgainst", () => {
  it("never throws on a null body: it answers with the issues", () => {
    const result = parseAgainst(z.object({ name: z.string() }), null);
    expect(result.ok).toBe(false);
  });

  it.each([
    ["strict", z.strictObject({ name: z.string() })],
    ["not strict", z.object({ name: z.string() })],
    ["a map", z.record(z.string(), z.string())],
  ])(
    "refuses a value with very many faults on a schema (%s), and lists only the first",
    (_, schema) => {
      const value = Object.fromEntries(Array.from({ length: 1000 }, (__, n) => [`k${n}`, n]));
      const result = parseAgainst(schema, value);
      if (result.ok) {
        throw new Error("expected a failure");
      }
      expect(result.issues).toHaveLength(MAX_ISSUES);
      // `name` is missing from the two objects, so it is reported ahead of their unknown fields.
      const paths = result.issues.map((issue) => issue.path).filter((path) => path !== "name");
      expect(paths).toEqual(paths.map((_path, n) => `k${n}`));
    },
  );

  it("reports an unknown key on a strict schema once, not once from zod and once again", () => {
    const result = checkAgainst(z.strictObject({ name: z.string() }), { name: "a", extra: 1 });
    if (result.ok) {
      throw new Error("expected a failure");
    }
    expect(result.issues.map((issue) => [issue.path, issue.code])).toEqual([
      ["extra", "unrecognized_keys"],
    ]);
  });
});

describe("checkServerResponse", () => {
  const schema = z.strictObject({
    id: z.string(),
    asking: z.boolean().default(true),
    rows: z.array(z.strictObject({ id: z.string(), shared: z.boolean().default(false) })),
  });

  it("passes a response that sends every field, defaulted ones included", () => {
    const body = { id: "a", asking: false, rows: [{ id: "r", shared: true }] };
    expect(checkServerResponse(schema, body)).toEqual({ ok: true });
  });

  it("names each defaulted field the server left out, inside arrays too, once each", () => {
    const body = { id: "a", rows: [{ id: "r" }, { id: "s" }] };
    // A reader accepts this (it fills in the defaults); the server is held to the full shape.
    expect(parseAgainst(schema, body).ok).toBe(true);
    const result = checkServerResponse(schema, body);
    expect(result.ok).toBe(false);
    expect(result.ok ? [] : result.issues.map((i) => [i.path, i.code])).toEqual([
      ["asking", "missing_field"],
      ["rows.shared", "missing_field"],
    ]);
  });

  it("still reports an ordinary shape failure as parseAgainst does", () => {
    const result = checkServerResponse(schema, { asking: true, rows: [] });
    expect(result.ok ? [] : result.issues.map((i) => i.path)).toEqual(["id"]);
  });
});
