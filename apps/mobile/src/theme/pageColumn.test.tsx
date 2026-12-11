import { spacing } from "@flump/tokens/native";
import { renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Dimensions } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import {
  MOBILE_WIDTH_STEPS,
  PAGE_COLUMN_MAX,
  pageGutter,
  PageAreaWidthContext,
  pageSide,
  useWindowPageSides,
} from "./pageColumn";

const theme = { spacing };
const SM = spacing["page.gutter.sm"];
const MD = spacing["page.gutter.md"];
const LG = spacing["page.gutter.lg"];

describe("pageGutter", () => {
  it.each([
    [320, SM],
    [430, SM],
    [MOBILE_WIDTH_STEPS.tablet - 1, SM],
    [MOBILE_WIDTH_STEPS.tablet, MD],
    [744, MD],
    [MOBILE_WIDTH_STEPS.wide - 1, MD],
    [MOBILE_WIDTH_STEPS.wide, LG],
    [1376, LG],
  ])("at %i points is %i", (width, gutter) => {
    expect(pageGutter(theme, width)).toBe(gutter);
  });

  it("steps with the web's page gutters at the mobile steps in CROSS-PLATFORM.md (600 and 840)", () => {
    expect([SM, MD, LG]).toEqual([16, 24, 40]);
    expect(MOBILE_WIDTH_STEPS).toEqual({ tablet: 600, wide: 840 });
  });
});

describe("pageSide", () => {
  it("is the phone gutter on every phone, so phone pages do not move", () => {
    for (const width of [320, 360, 393, 402, 430, 440]) {
      expect(pageSide(theme, width)).toBe(SM);
    }
  });

  it("keeps the gutter while the column still fills the width (iPad mini portrait, Split View)", () => {
    expect(pageSide(theme, 744)).toBe(MD);
    expect(pageSide(theme, MOBILE_WIDTH_STEPS.tablet)).toBe(MD);
  });

  it("centres the column once the width is wider than the column", () => {
    for (const width of [1024, 1180, 1376]) {
      const side = pageSide(theme, width);
      expect(side).toBeGreaterThanOrEqual(LG);
      expect(width - 2 * side).toBeLessThanOrEqual(PAGE_COLUMN_MAX + 1);
      expect(width - 2 * side).toBeGreaterThanOrEqual(PAGE_COLUMN_MAX);
    }
  });

  it("never goes below the gutter, at any width", () => {
    for (let width = 0; width <= 2000; width += 7) {
      expect(pageSide(theme, width)).toBeGreaterThanOrEqual(pageGutter(theme, width));
      expect(Number.isInteger(pageSide(theme, width))).toBe(true);
    }
  });
});

/** `useWindowPageSides` in a window this wide with these side safe areas. */
const sidesAt = async (width: number, left: number, right: number) => {
  // useWindowDimensions reads Dimensions, as TabBar's and KpiStrip's tests set it.
  jest.spyOn(Dimensions, "get").mockReturnValue({ width, height: 1000, scale: 2, fontScale: 1 });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left, right }}>
      {children}
    </SafeAreaInsetsContext.Provider>
  );
  return (await renderHook(() => useWindowPageSides(theme), { wrapper })).result.current;
};

describe("useWindowPageSides", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("with no side safe areas, matches a page as wide as the window", async () => {
    expect(await sidesAt(1376, 0, 0)).toEqual({ side: 328, left: 328, right: 328 });
  });

  it("centres the column between the side safe areas, as a page padding them does", async () => {
    const sides = await sidesAt(1376, 84, 0);
    expect(sides.side).toBe(pageSide(theme, 1376 - 84));
    expect(sides.left).toBe(84 + sides.side);
    expect(sides.right).toBe(sides.side);
    expect(1376 - sides.left - sides.right).toBe(PAGE_COLUMN_MAX);
  });
});

/** The pages' area beside a 264 point sidebar in a 1180 point window. */
function BesideSidebar({ children }: { children: ReactNode }) {
  return <PageAreaWidthContext.Provider value={916}>{children}</PageAreaWidthContext.Provider>;
}

describe("useWindowPageSides beside the tablet sidebar", () => {
  afterEach(() => jest.restoreAllMocks());

  it("centres the column in the area the pages fill, not the window", async () => {
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 1180, height: 820, scale: 2, fontScale: 1 });
    const { result } = await renderHook(() => useWindowPageSides(theme), {
      wrapper: BesideSidebar,
    });
    // 1180 less the 264 sidebar is 916: (916 - 720) / 2 = 98 either side, past the 40 gutter.
    expect(result.current).toEqual({ side: 98, left: 98, right: 98 });
  });
});
