import { spacing } from "@flump/tokens/native";
import { renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Dimensions } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import {
  gridColumnsFor,
  MOBILE_WIDTH_STEPS,
  PAGE_COLUMN_MAX,
  PAGE_GRID_THREE_FROM,
  PAGE_WIDE_MAX,
  pageColumnMax,
  pageGutter,
  pageLayoutFor,
  PageAreaWidthContext,
  pageSide,
  usePageLayout,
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

describe("a wide page (tablet plan, piece 3)", () => {
  it("runs up to web's 1200 main column from 840, and is the 720 column under it", () => {
    expect([PAGE_WIDE_MAX, PAGE_GRID_THREE_FROM]).toEqual([1200, 1024]);
    expect(pageColumnMax("wide", MOBILE_WIDTH_STEPS.wide - 1)).toBe(PAGE_COLUMN_MAX);
    expect(pageColumnMax("wide", MOBILE_WIDTH_STEPS.wide)).toBe(PAGE_WIDE_MAX);
    expect(pageColumnMax("column", 1376)).toBe(PAGE_COLUMN_MAX);
  });

  it("centres a wide page's content past 1200 plus its gutters", () => {
    // (1376 - 1200) / 2 = 88; at 840 the 40 gutter, since 840 is under 1200 plus 80.
    expect(pageSide(theme, 1376, PAGE_WIDE_MAX)).toBe(88);
    expect(pageSide(theme, 840, PAGE_WIDE_MAX)).toBe(LG);
    // The default max is still the one column: (1376 - 720) / 2 = 328.
    expect(pageSide(theme, 1376)).toBe(328);
  });

  it.each([
    [320, 1],
    [MOBILE_WIDTH_STEPS.wide - 1, 1],
    [MOBILE_WIDTH_STEPS.wide, 2],
    [PAGE_GRID_THREE_FROM - 1, 2],
    [PAGE_GRID_THREE_FROM, 3],
    [1376, 3],
  ])("a grid at %i points takes %i columns", (width, columns) => {
    expect(gridColumnsFor(width)).toBe(columns);
  });

  it("never takes more columns than the grid allows", () => {
    expect(gridColumnsFor(1376, 2)).toBe(2);
    expect(gridColumnsFor(1376, 1)).toBe(1);
    expect(gridColumnsFor(900, 3)).toBe(2);
  });

  it("spreads out only on a wide page at 840 or more", () => {
    expect(pageLayoutFor("wide", 839, 59)).toEqual({ wide: false, contentWidth: 721, columns: 1 });
    expect(pageLayoutFor("wide", 840, 40)).toEqual({ wide: true, contentWidth: 760, columns: 2 });
    expect(pageLayoutFor("wide", 1024, 40)).toEqual({ wide: true, contentWidth: 944, columns: 3 });
    expect(pageLayoutFor("column", 1376, 328)).toEqual({
      wide: false,
      contentWidth: 720,
      columns: 1,
    });
  });

  it("outside a page the layout is the phone's: one column", async () => {
    const { result } = await renderHook(() => usePageLayout());
    expect(result.current).toEqual({ wide: false, contentWidth: 0, columns: 1 });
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

  it("over a wide page takes the page's own side as it is, inside the side safe areas", async () => {
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 1376, height: 1000, scale: 2, fontScale: 1 });
    const wide = await renderHook(() => useWindowPageSides(theme, 88));
    expect(wide.result.current).toEqual({ side: 88, left: 88, right: 88 });
    // Not worked out again from the window: a page that said 40 keeps 40 even here.
    const told = await renderHook(() => useWindowPageSides(theme, 40));
    expect(told.result.current.side).toBe(40);
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 839, height: 1000, scale: 2, fontScale: 1 });
    const under = await renderHook(() => useWindowPageSides(theme));
    // No wide page: the 720 column, ceil((839 - 720) / 2) = 60, so 719 between, never 721.
    expect(under.result.current.side).toBe(60);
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
