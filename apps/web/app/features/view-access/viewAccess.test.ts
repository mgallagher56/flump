// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { viewAccessBody } from "./useViewAccessWrite";
import { applyTickChange, changeAccessPath, ticksChanged, viewedPath } from "./viewAccess";

describe("ticksChanged", () => {
  it("names only what was added and what was taken away", () => {
    expect(
      ticksChanged(
        { parts: ["pay", "budget"], taxYears: ["2025/26"] },
        { parts: ["budget", "accounts"], taxYears: ["2025/26", "2026/27"] },
      ),
    ).toEqual({
      add: { parts: ["accounts"], taxYears: ["2026/27"] },
      remove: { parts: ["pay"], taxYears: [] },
    });
  });
});

describe("applyTickChange", () => {
  it("adds and removes on what is ticked now, once each, and puts nothing else back", () => {
    expect(
      applyTickChange(
        { parts: ["budget", "accounts"], taxYears: ["2025/26"] },
        {
          add: { parts: ["accounts"], taxYears: ["2026/27"] },
          remove: { parts: ["budget", "pay"], taxYears: [] },
        },
      ),
    ).toEqual({ parts: ["accounts"], taxYears: ["2025/26", "2026/27"] });
  });
});

describe("viewAccessBody", () => {
  it("says a list as one field several times, and leaves out what is not chosen", () => {
    const body = viewAccessBody("go", { parts: ["pay", "budget"], months: 3, kind: null });
    expect([...body]).toEqual([
      ["intent", "go"],
      ["parts", "pay"],
      ["parts", "budget"],
      ["months", "3"],
    ]);
  });
});

describe("the addresses", () => {
  it("hold an id and nothing else", () => {
    expect(changeAccessPath("a/b")).toBe("/app/view-access/a%2Fb");
    expect(viewedPath("a1")).toBe("/view/a1");
  });
});
