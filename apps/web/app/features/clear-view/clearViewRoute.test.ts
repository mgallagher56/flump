import { describe, expect, it } from "vite-plus/test";
import { showsClearView } from "./clearViewRoute";

describe("showsClearView", () => {
  it("needs the person's choice and an open area, and an unread one is not open", () => {
    expect(showsClearView({ clearView: true }, ["clearView"])).toBe(true);
    expect(showsClearView({ clearView: false }, ["clearView"])).toBe(false);
    expect(showsClearView({ clearView: true }, [])).toBe(false);
    expect(showsClearView({ clearView: true }, null)).toBe(false);
    expect(showsClearView(null, ["clearView"])).toBe(false);
  });
});
