import type { EntityManager } from "typeorm";
import { describe, expect, it } from "vite-plus/test";
import { newChangeScope } from "../../changes/change-handler";
import type { StagedChange } from "../../entities/import-batch.entity";
import { payHoursEntryHandler } from "./pay-hours-entry-change.handler";

/** An EntityManager with no methods, so any database call fails: these checks run in memory. */
const em: EntityManager = Object.create(null);

const add = (ref: string, periodStart: string, periodEnd: string, hours = 10): StagedChange => ({
  ref,
  kind: "pay_hours_entry",
  action: "add",
  fields: { periodStart, periodEnd, hours },
});

describe("payHoursEntryHandler", () => {
  it("goes after every other kind, and batches only its adds", () => {
    expect(payHoursEntryHandler.commitOrder).toBe(2);
    expect(payHoursEntryHandler.shortIdKind).toBe("hrs");
    expect(payHoursEntryHandler.revertsInBatch).toEqual(["add"]);
    expect(payHoursEntryHandler.applyEdits).toBeUndefined();
  });

  it("refuses the later of two stretches in the set that share a day, on the edge day too", async () => {
    const a = add("a", "2026-11-02", "2026-11-08");
    // Starts on the day a ends: shares 8 November.
    const b = add("b", "2026-11-08", "2026-11-14");
    // Starts the day after a ends, so shares nothing with a, but shares 9 to 14 November with b.
    const c = add("c", "2026-11-09", "2026-11-15");
    const scope = newChangeScope([a, b, c]);
    const check = (change: StagedChange) => payHoursEntryHandler.checkSet?.(em, "u", change, scope);
    expect(await check(a)).toBeNull();
    expect(await check(b)).toEqual({ code: "locked" });
    expect(await check(c)).toEqual({ code: "locked" });
    // Without b, c sits next to a and is accepted.
    const apart = newChangeScope([a, c]);
    expect(await payHoursEntryHandler.checkSet?.(em, "u", c, apart)).toBeNull();
  });

  it("checks an edit's stretch as it would be saved: its fields over the staged prior", async () => {
    const edit: StagedChange = {
      ref: "e",
      kind: "pay_hours_entry",
      action: "edit",
      targetId: "t",
      prior: { periodStart: "2026-11-16", periodEnd: "2026-11-22", hours: 5 },
      fields: { periodStart: "2026-11-15" },
    };
    const before = add("a", "2026-11-09", "2026-11-15");
    const scope = newChangeScope([before, edit]);
    expect(await payHoursEntryHandler.checkSet?.(em, "u", edit, scope)).toEqual({
      code: "locked",
    });
    const apart = { ...edit, fields: { hours: 6 } };
    expect(
      await payHoursEntryHandler.checkSet?.(em, "u", apart, newChangeScope([before, apart])),
    ).toBeNull();
  });

  it("keeps the whole stretch and the pay before the edit for its undo", () => {
    const snapshot = payHoursEntryHandler.editSnapshot(
      { periodStart: "2026-11-02", periodEnd: "2026-11-08", hours: 30 },
      { hours: 40 },
      {
        periodStart: "2026-11-02",
        periodEnd: "2026-11-08",
        hours: 31,
        putBack: { annualSalary: 15_600, monthlyTakeHome: 1100 },
      },
    );
    // The values just before the write (31 hours), not the staged prior (30).
    expect(snapshot).toEqual({
      periodStart: "2026-11-02",
      periodEnd: "2026-11-08",
      hours: 31,
      putBack: { annualSalary: 15_600, monthlyTakeHome: 1100 },
    });
  });

  it("shows an add's values, an edit's changed fields and a delete's values", () => {
    expect(payHoursEntryHandler.project(add("a", "2026-11-02", "2026-11-08", 7.5), null)).toEqual({
      title: "Logged hours",
      fields: [
        { name: "periodStart", before: null, after: "2026-11-02", format: "date" },
        { name: "periodEnd", before: null, after: "2026-11-08", format: "date" },
        { name: "hours", before: null, after: 7.5, format: "number" },
      ],
    });
    const prior = { periodStart: "2026-11-02", periodEnd: "2026-11-08", hours: 30 };
    expect(
      payHoursEntryHandler.project(
        { ref: "e", kind: "pay_hours_entry", action: "edit", prior, fields: { hours: 32 } },
        prior,
      ).fields,
    ).toEqual([{ name: "hours", before: 30, after: 32, format: "number" }]);
    expect(
      payHoursEntryHandler
        .project({ ref: "d", kind: "pay_hours_entry", action: "delete", prior }, prior)
        .fields.map((f) => [f.name, f.before, f.after]),
    ).toEqual([
      ["periodStart", "2026-11-02", null],
      ["periodEnd", "2026-11-08", null],
      ["hours", 30, null],
    ]);
  });
});
