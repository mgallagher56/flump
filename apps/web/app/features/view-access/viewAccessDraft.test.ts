import { beforeEach, describe, expect, it } from "vite-plus/test";
import { VIEW_ACCESS_DRAFT_KEY } from "~/utils/userStorage";
import { keepViewAccessDraft, takeViewAccessDraft } from "./viewAccessDraft";
import type { ViewAccessDraft } from "./viewAccessDraft";

const DRAFT: ViewAccessDraft = {
  accessId: null,
  kind: "adviser",
  parts: ["pay"],
  taxYears: ["2026/27"],
  months: 12,
};
const NOW = 1_800_000_000_000;

describe("the ticks kept over signing in again", () => {
  beforeEach(() => window.sessionStorage.clear());

  it("comes back once", () => {
    keepViewAccessDraft(DRAFT, NOW);
    expect(takeViewAccessDraft(NOW + 60_000)).toEqual(DRAFT);
    expect(takeViewAccessDraft(NOW + 60_000)).toBeNull();
  });

  it("keeps the choices and nothing else that is passed", () => {
    keepViewAccessDraft({ ...DRAFT, ...{ email: "sam@example.com" } }, NOW);
    expect(window.sessionStorage.getItem(VIEW_ACCESS_DRAFT_KEY)).not.toContain("sam");
  });

  it("is dropped after 15 minutes", () => {
    keepViewAccessDraft(DRAFT, NOW);
    expect(takeViewAccessDraft(NOW + 15 * 60_000 + 1)).toBeNull();
  });

  it("reads only choices the form has", () => {
    const save = (saved: string) => window.sessionStorage.setItem(VIEW_ACCESS_DRAFT_KEY, saved);
    save(
      JSON.stringify({
        at: NOW,
        accessId: 4,
        kind: "bank",
        parts: ["pay", "x"],
        taxYears: 3,
        months: 2,
      }),
    );
    expect(takeViewAccessDraft(NOW)).toEqual({
      accessId: null,
      kind: null,
      parts: ["pay"],
      taxYears: [],
      months: null,
    });
    save("not json");
    expect(takeViewAccessDraft(NOW)).toBeNull();
    save("null");
    expect(takeViewAccessDraft(NOW)).toBeNull();
  });
});
