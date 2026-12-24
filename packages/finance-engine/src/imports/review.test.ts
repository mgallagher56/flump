// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  EXISTING_ACCOUNTS,
  PREVIEW,
  PREVIEW_ACCOUNTS,
  PREVIEW_ROWS,
  previewFor,
} from "./fixtures.js";
import {
  commitPlan,
  daysLeft,
  groupByMonth,
  addsMortgage,
  initialAccountMap,
  mapAfterArrival,
  isPreviewOf,
  keepOverwriteTicks,
  monthRange,
  overwriteKeys,
  takenAccountIds,
} from "./review.js";
import type { PreviewRow } from "./review.js";

const saverAccount = EXISTING_ACCOUNTS[1];
if (saverAccount === undefined) {
  throw new Error("The import fixtures lost their saver account");
}
const SAVER = saverAccount.id;
const firstStaged = PREVIEW_ACCOUNTS[0];
if (firstStaged === undefined) {
  throw new Error("The import fixtures lost their staged accounts");
}

describe("import review model", () => {
  it("starts each staged account on its mapping or suggestion, never one account twice", () => {
    expect(initialAccountMap(PREVIEW_ACCOUNTS)).toEqual({ saver: SAVER, isa: null });
    const twice = [
      { ...firstStaged, ref: "a", mappedAccountId: null },
      { ...firstStaged, ref: "b", mappedAccountId: null },
    ];
    expect(initialAccountMap(twice)).toEqual({ a: SAVER, b: null });
  });

  it("keeps the person's choices when more accounts arrive, and never gives one account to two", () => {
    const late = { ...firstStaged, ref: "late", mappedAccountId: null };
    expect(mapAfterArrival([...PREVIEW_ACCOUNTS, late], { saver: null, isa: null })).toEqual({
      saver: null,
      isa: null,
      late: SAVER,
    });
    expect(mapAfterArrival([...PREVIEW_ACCOUNTS, late], { saver: SAVER, isa: null })).toEqual({
      saver: SAVER,
      isa: null,
      late: null,
    });
    const same = { saver: SAVER, isa: null };
    expect(mapAfterArrival(PREVIEW_ACCOUNTS, same)).toBe(same);
  });

  it("keeps an overwrite tick only while the row's figures are the ones ticked", () => {
    const flagged = PREVIEW_ROWS.filter((r) => r.needsTick);
    const ticked = new Set(flagged.map((r) => r.key));
    const moved = (by: Partial<PreviewRow>) => flagged.map((r) => ({ ...r, ...by }));
    expect(keepOverwriteTicks(flagged, flagged, ticked)).toEqual(ticked);
    expect(keepOverwriteTicks(flagged, moved({ value: 1 }), ticked).size).toBe(0);
    expect(keepOverwriteTicks(flagged, moved({ prior: 1 }), ticked).size).toBe(0);
    expect(keepOverwriteTicks([], flagged, ticked).size).toBe(0);
  });

  it("knows whether a preview was worked out with the account map", () => {
    const map = { saver: SAVER, isa: null };
    expect(isPreviewOf(previewFor(PREVIEW, map), map)).toBe(true);
    expect(isPreviewOf(previewFor(PREVIEW, map), { saver: null, isa: null })).toBe(false);
    expect(isPreviewOf(previewFor(PREVIEW, map), { saver: SAVER })).toBe(false);
  });

  it("adds a mortgage only for one that no saved account is chosen for", () => {
    const loan = { ...firstStaged, ref: "loan", type: "Mortgage" };
    expect(addsMortgage([firstStaged, loan], { loan: null })).toBe(true);
    expect(addsMortgage([firstStaged, loan], {})).toBe(true);
    expect(addsMortgage([firstStaged, loan], { loan: SAVER })).toBe(false);
    expect(addsMortgage([firstStaged], { [firstStaged.ref]: null })).toBe(false);
  });

  it("lists accounts taken by other refs only", () => {
    expect([...takenAccountIds({ saver: SAVER, isa: null }, "isa")]).toEqual([SAVER]);
    expect(takenAccountIds({ saver: SAVER }, "saver").size).toBe(0);
  });

  it("keeps flagged rows unless ticked, and sends only flagged keys", () => {
    expect(commitPlan(PREVIEW_ROWS, new Set())).toEqual({
      new: 3,
      overwrite: 1,
      unchanged: 1,
      kept: 1,
    });
    const ticked = new Set(["saver:2026-09", "isa:2026-08"]);
    expect(commitPlan(PREVIEW_ROWS, ticked)).toEqual({
      new: 3,
      overwrite: 2,
      unchanged: 1,
      kept: 0,
    });
    expect(overwriteKeys(PREVIEW_ROWS, ticked)).toEqual(["saver:2026-09"]);
  });

  it("groups by month, newest first, in staged account order", () => {
    const groups = groupByMonth(PREVIEW_ROWS, PREVIEW_ACCOUNTS);
    expect(groups.map((g) => g.month)).toEqual(["2026-10", "2026-09", "2026-08"]);
    expect(groups[0]?.rows.map((r) => r.ref)).toEqual(["saver", "isa"]);
  });

  it("reports the month range and days left", () => {
    expect(monthRange(PREVIEW_ROWS)).toEqual({ from: "2026-08", to: "2026-10" });
    expect(monthRange([])).toBeNull();
    const now = new Date("2026-11-14T10:00:00Z");
    expect(daysLeft("2026-11-20T10:00:00Z", now)).toBe(6);
    expect(daysLeft("2026-11-01T10:00:00Z", now)).toBe(0);
  });
});
