import { lineLimitHolds } from "./textScale";

// The 200% text check's line-limit rule (coordinator, 3 Dec 2026): a line-limited text passes only
// when it shrinks to fit with a floor of 0.5 or more.
describe("lineLimitHolds", () => {
  it("passes a text with no line limit", () => {
    expect(lineLimitHolds({})).toBe(true);
    expect(lineLimitHolds({ numberOfLines: 0 })).toBe(true);
  });

  it("fails a plain line limit with no shrink", () => {
    expect(lineLimitHolds({ numberOfLines: 1 })).toBe(false);
  });

  it("fails a shrink with no floor", () => {
    expect(lineLimitHolds({ numberOfLines: 1, adjustsFontSizeToFit: true })).toBe(false);
  });

  it("fails a shrink with a floor under 0.5", () => {
    expect(
      lineLimitHolds({ numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.49 }),
    ).toBe(false);
  });

  it("passes a shrink with a floor of 0.5 or more", () => {
    expect(
      lineLimitHolds({ numberOfLines: 2, adjustsFontSizeToFit: true, minimumFontScale: 0.5 }),
    ).toBe(true);
    expect(
      lineLimitHolds({ numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.875 }),
    ).toBe(true);
  });
});
