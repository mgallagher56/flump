import { describe, expect, it } from "vite-plus/test";
import { StageChangesRequest } from "./imports.js";

const request = (
  over: { key?: string; kind?: string; targetId?: string; version?: string } = {},
) => ({
  idempotencyKey: over.key ?? "chunk-01",
  changes: [
    {
      ref: "c1",
      kind: over.kind ?? "work_log",
      action: "edit",
      targetId: over.targetId ?? "7d3f0f0e-0a51-4c5a-9a37-3a8a2f6f1b11",
      version: over.version ?? '"2026-01-12T09:30:00.000Z"',
    },
  ],
});
const accepts = (over: Parameters<typeof request>[0]) =>
  StageChangesRequest.safeParse(request(over)).success;

describe("StageChangesRequest", () => {
  it("takes an edit naming its record by id and version, as a list tool gives them", () => {
    expect(StageChangesRequest.parse(request())).toEqual(request());
  });

  it("refuses a target id or a version over 64 characters", () => {
    expect(accepts({ targetId: "a".repeat(64), version: "v".repeat(64) })).toBe(true);
    expect(accepts({ targetId: "a".repeat(65) })).toBe(false);
    expect(accepts({ version: "v".repeat(65) })).toBe(false);
  });

  it("reads the whole key and the whole kind, not just a good part of it", () => {
    for (const key of ["chunk-01 ", " chunk-01", "chunk-01\n", "a".repeat(129), "chunk-1"]) {
      expect(accepts({ key }), JSON.stringify(key)).toBe(false);
    }
    expect(accepts({ key: "a".repeat(128) })).toBe(true);
    for (const kind of ["work_log ", "work_log2", "_work", "Work"]) {
      expect(accepts({ kind }), JSON.stringify(kind)).toBe(false);
    }
  });
});
