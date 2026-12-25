import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { VIEW_ACCESS_DRAFT_KEY, watchViewAccessDraft } from "~/utils/userStorage";
import { dropViewAccessDraft, keepViewAccessDraft, readViewAccessDraft } from "./viewAccessDraft";
import type { ViewAccessDraft } from "./viewAccessDraft";

const DRAFT: ViewAccessDraft = {
  accessId: null,
  kind: "adviser",
  add: { parts: ["pay"], taxYears: ["2026/27"] },
  remove: { parts: ["budget"], taxYears: [] },
  months: 12,
};
const NOW = 1_800_000_000_000;
const save = (saved: string) => window.sessionStorage.setItem(VIEW_ACCESS_DRAFT_KEY, saved);

describe("the ticks kept over signing in again", () => {
  beforeEach(() => window.sessionStorage.clear());

  it("come back until they are dropped", () => {
    keepViewAccessDraft(DRAFT, "mark-a", NOW);
    expect(readViewAccessDraft("mark-a", NOW + 60_000)).toEqual(DRAFT);
    expect(readViewAccessDraft("mark-a", NOW + 60_000)).toEqual(DRAFT);
    dropViewAccessDraft();
    expect(readViewAccessDraft("mark-a", NOW + 60_000)).toBeNull();
  });

  it("are never another person's, nor anybody's when nobody is known", () => {
    keepViewAccessDraft(DRAFT, "mark-a", NOW);
    expect(readViewAccessDraft("mark-b", NOW)).toBeNull();
    expect(readViewAccessDraft(null, NOW)).toBeNull();
    window.sessionStorage.clear();
    keepViewAccessDraft(DRAFT, null, NOW);
    expect(window.sessionStorage.getItem(VIEW_ACCESS_DRAFT_KEY)).toBeNull();
  });

  it("hold the choices and nothing else that is passed", () => {
    const withEmail = { ...DRAFT, email: "sam@example.com" };
    keepViewAccessDraft(withEmail, "mark-a", NOW);
    expect(window.sessionStorage.getItem(VIEW_ACCESS_DRAFT_KEY)).toContain("mark-a");
    expect(window.sessionStorage.getItem(VIEW_ACCESS_DRAFT_KEY)).not.toContain("sam");
  });

  it("are dropped after 15 minutes", () => {
    keepViewAccessDraft(DRAFT, "mark-a", NOW);
    expect(readViewAccessDraft("mark-a", NOW + 15 * 60_000)).toEqual(DRAFT);
    expect(readViewAccessDraft("mark-a", NOW + 15 * 60_000 + 1)).toBeNull();
  });

  it("go after 15 minutes on the page that kept them, when signing out fails", () => {
    vi.useFakeTimers({ now: NOW });
    try {
      const stop = watchViewAccessDraft();
      keepViewAccessDraft(DRAFT, "mark-a");
      vi.advanceTimersByTime(15 * 60_000);
      expect(window.sessionStorage.getItem(VIEW_ACCESS_DRAFT_KEY)).not.toBeNull();
      vi.advanceTimersByTime(1);
      expect(window.sessionStorage.getItem(VIEW_ACCESS_DRAFT_KEY)).toBeNull();
      stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it("are read only as choices the form has", () => {
    save(
      JSON.stringify({
        personMark: "mark-a",
        at: NOW,
        accessId: 4,
        kind: "bank",
        add: { parts: ["x"], taxYears: 3 },
        remove: null,
        months: 2,
      }),
    );
    expect(readViewAccessDraft("mark-a", NOW)).toEqual({
      accessId: null,
      kind: null,
      add: { parts: [], taxYears: [] },
      remove: { parts: [], taxYears: [] },
      months: null,
    });
    save("not json");
    expect(readViewAccessDraft("mark-a", NOW)).toBeNull();
    save("null");
    expect(readViewAccessDraft("mark-a", NOW)).toBeNull();
  });
});
