import { beforeEach, describe, expect, it } from "vite-plus/test";
import { VIEW_ACCESS_DRAFT_KEY } from "~/utils/userStorage";
import { dropViewAccessDraft, keepViewAccessDraft, readViewAccessDraft } from "./viewAccessDraft";
import type { ViewAccessDraft } from "./viewAccessDraft";

const DRAFT: ViewAccessDraft = {
  accessId: null,
  kind: "adviser",
  parts: ["pay"],
  taxYears: ["2026/27"],
  months: 12,
};
const NOW = 1_800_000_000_000;
const save = (saved: string) => window.sessionStorage.setItem(VIEW_ACCESS_DRAFT_KEY, saved);

describe("the ticks kept over signing in again", () => {
  beforeEach(() => window.sessionStorage.clear());

  it("comes back until it is dropped", () => {
    keepViewAccessDraft(DRAFT, NOW);
    expect(readViewAccessDraft(NOW + 60_000)).toEqual(DRAFT);
    expect(readViewAccessDraft(NOW + 60_000)).toEqual(DRAFT);
    dropViewAccessDraft();
    expect(readViewAccessDraft(NOW + 60_000)).toBeNull();
  });

  it("keeps the choices and nothing else that is passed", () => {
    const withEmail = { ...DRAFT, email: "sam@example.com" };
    keepViewAccessDraft(withEmail, NOW);
    expect(window.sessionStorage.getItem(VIEW_ACCESS_DRAFT_KEY)).not.toContain("sam");
  });

  it("is dropped after 15 minutes", () => {
    keepViewAccessDraft(DRAFT, NOW);
    expect(readViewAccessDraft(NOW + 15 * 60_000 + 1)).toBeNull();
  });

  it("reads only choices the form has", () => {
    save(
      JSON.stringify({
        at: NOW,
        accessId: 4,
        kind: "bank",
        parts: ["x"],
        taxYears: 3,
        months: 2,
      }),
    );
    expect(readViewAccessDraft(NOW)).toEqual({
      accessId: null,
      kind: null,
      parts: [],
      taxYears: [],
      months: null,
    });
    save("not json");
    expect(readViewAccessDraft(NOW)).toBeNull();
    save("null");
    expect(readViewAccessDraft(NOW)).toBeNull();
  });
});
