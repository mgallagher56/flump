import { afterEach, describe, expect, it } from "vite-plus/test";
import { z } from "zod";
import { connectTestClient } from "../../testing/client.js";
import type { TestHarness } from "../../testing/client.js";
import { emptyUser } from "../../testing/personas.js";
import { MCP_IMPORT_STATUSES } from "../../types.js";
import type { McpImportBatch } from "../../types.js";
import { importMonth, importRef, STAGING_NOTE, toBatchResult } from "./common.js";

const batch = (
  status: McpImportBatch["status"],
  mode: McpImportBatch["mode"] = "import",
): McpImportBatch => ({
  batchId: "6f1c2b8e-4a3d-4e5f-9a7b-000000000001",
  status,
  mode,
  reviewUrl: "https://flump.test/app/imports/6f1c2b8e-4a3d-4e5f-9a7b-000000000001",
  rows: 2,
  stillArriving: false,
  discarded: false,
  counts: {
    staged: 1,
    new: null,
    overwrite: null,
    unchanged: null,
    skipped: null,
    errors: 0,
    changes: { add: 0, edit: 0, delete: 0, saved: null, skipped: null, conflicts: null },
  },
  validationErrors: [],
  changeErrors: [],
  createdAt: "2026-10-01T09:00:00.000Z",
  expiresAt: "2026-10-08T09:00:00.000Z",
  committedAt: null,
  revertedAt: null,
});

describe("import batch results", () => {
  it("gives a distinct next step for every batch status", () => {
    const steps = MCP_IMPORT_STATUSES.map((s) => toBatchResult(batch(s)).nextStep);
    expect(steps.every((s) => s.length > 0)).toBe(true);
    expect(new Set(steps).size).toBe(MCP_IMPORT_STATUSES.length);
  });

  it("tells the client not to send a discarded batch again", () => {
    const dropped = toBatchResult({ ...batch("expired"), discarded: true });
    expect(dropped.discarded).toBe(true);
    expect(dropped.nextStep).toMatch(/discarded this in Flump.*Do not stage it again unless/);
    expect(toBatchResult(batch("expired")).nextStep).toMatch(/Stage the rows again/);
  });

  it("gives a change set its own next step for every status, naming the delete confirmation", () => {
    const steps = MCP_IMPORT_STATUSES.map((s) => toBatchResult(batch(s, "changes")).nextStep);
    expect(new Set(steps).size).toBe(MCP_IMPORT_STATUSES.length);
    for (const s of MCP_IMPORT_STATUSES) {
      expect(toBatchResult(batch(s, "changes")).nextStep).not.toBe(
        toBatchResult(batch(s)).nextStep,
      );
    }
    const staged = toBatchResult(batch("staged", "changes")).nextStep;
    expect(staged).toContain("tick the changes they want");
    expect(staged).toContain("Only the user can confirm a delete");
    expect(staged).not.toContain("match each ref");
  });

  it("asks for the rest, not for a review, while more is still to come", () => {
    for (const mode of ["import", "changes"] as const) {
      const arriving = toBatchResult({ ...batch("staged", mode), stillArriving: true });
      expect(arriving.stillArriving).toBe(true);
      expect(arriving.nextStep).toMatch(/send the rest with this batchId/);
      expect(toBatchResult(batch("staged", mode)).nextStep).not.toMatch(/send the rest/);
    }
  });

  it("copies change counts and change errors by listed key only", () => {
    const source = batch("staged", "changes");
    source.counts.changes = {
      add: 2,
      edit: 1,
      delete: 3,
      saved: null,
      skipped: null,
      conflicts: null,
    };
    source.changeErrors = [
      { ref: "c1", code: "target_not_found" },
      { ref: "c2", code: "invalid_fields", field: "hoursWorked" },
      // A stray key on an error (a provider bug) must not reach the model.
      Object.assign({ ref: "c3", code: "locked" as const }, { title: "Secret client" }),
    ];
    const r = toBatchResult(source);
    expect(r.mode).toBe("changes");
    expect(r.counts.changes).toEqual({
      add: 2,
      edit: 1,
      delete: 3,
      saved: null,
      skipped: null,
      conflicts: null,
    });
    expect(r.changeErrors).toEqual([
      { ref: "c1", code: "target_not_found" },
      { ref: "c2", code: "invalid_fields", field: "hoursWorked" },
      { ref: "c3", code: "locked" },
    ]);
    expect(JSON.stringify(r)).not.toContain("Secret client");
  });

  it("marks only a committed batch as committed and always carries the staging note", () => {
    for (const s of MCP_IMPORT_STATUSES) {
      const r = toBatchResult(batch(s));
      expect(r.committed, s).toBe(s === "committed");
      expect(r.note).toBe(STAGING_NOTE);
    }
  });
});

describe("import field checks", () => {
  it("says what a ref may contain when it is refused", () => {
    const r = importRef.safeParse("acc 1");
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toContain("1-64");
  });

  it("says a month must be YYYY-MM when it is refused", () => {
    const r = importMonth.safeParse("2026-13");
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toContain("YYYY-MM");
  });
});

describe("staging provider", () => {
  let h: TestHarness | undefined;
  afterEach(async () => {
    await h?.close();
    h = undefined;
  });

  it("tells the agent staging needs the remote connection when there is no provider", async () => {
    h = await connectTestClient(emptyUser, { noImports: true });
    const text = await h.callText("get_import_status", {
      batchId: "6f1c2b8e-4a3d-4e5f-9a7b-1c2d3e4f5a6b",
    });
    const { error } = z
      .object({ error: z.object({ code: z.string(), hint: z.string().optional() }) })
      .parse(JSON.parse(text));
    expect(error.code).toBe("UNAVAILABLE");
    expect(error.hint).toContain("remote");
  });
});
