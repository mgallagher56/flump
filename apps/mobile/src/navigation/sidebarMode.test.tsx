import { renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Dimensions } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { isSidebarWidth, SidebarModeContext, useSidebarNav, useSidebarWidth } from "./sidebarMode";

describe("isSidebarWidth", () => {
  it.each([
    [390, false],
    [599, false],
    [600, true],
    [744, true],
    [1366, true],
  ])("a %i point window with no side safe areas has the sidebar: %s", (width, sidebar) => {
    expect(isSidebarWidth(width)).toBe(sidebar);
  });

  it("takes the left and right safe areas off the width first", () => {
    // 648 less 24 either side is 600: just wide enough.
    expect(isSidebarWidth(648, 24, 24)).toBe(true);
    // 647 less the same is 599.
    expect(isSidebarWidth(647, 24, 24)).toBe(false);
    expect(isSidebarWidth(640, 41, 0)).toBe(false);
    expect(isSidebarWidth(640, 0, 41)).toBe(false);
    expect(isSidebarWidth(640, 40, 0)).toBe(true);
  });

  it("at a larger text size needs room for the wider sidebar and the pages beside it", () => {
    // At 200% the sidebar is 528: the pages keep 336 beside it from 864, so an iPad mini in
    // portrait (744) keeps the tab bar and a 13-inch iPad in portrait (1032) the sidebar.
    expect(isSidebarWidth(863, 0, 0, 2)).toBe(false);
    expect(isSidebarWidth(864, 0, 0, 2)).toBe(true);
    expect(isSidebarWidth(744, 0, 0, 2)).toBe(false);
    expect(isSidebarWidth(1032, 0, 0, 2)).toBe(true);
    // Smaller text never moves the step below 600.
    expect(isSidebarWidth(599, 0, 0, 0.85)).toBe(false);
    expect(isSidebarWidth(600, 0, 0, 0.85)).toBe(true);
  });
});

/** The window's safe areas: 48 either side, as a landscape camera cutout and its mirror. */
function WideInsets({ children }: { children: ReactNode }) {
  return (
    <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 48, right: 48 }}>
      {children}
    </SafeAreaInsetsContext.Provider>
  );
}

/** Narrower safe areas: 30 either side. */
function NarrowInsets({ children }: { children: ReactNode }) {
  return (
    <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 30, right: 30 }}>
      {children}
    </SafeAreaInsetsContext.Provider>
  );
}

/** A window this wide, as useWindowDimensions reads it, at this text size. */
const windowOf = (width: number, fontScale = 1) =>
  jest.spyOn(Dimensions, "get").mockReturnValue({ width, height: 800, scale: 2, fontScale });

describe("useSidebarWidth", () => {
  afterEach(() => jest.restoreAllMocks());

  it("is false at 599 and true at 600 with no safe area provider", async () => {
    windowOf(599);
    expect((await renderHook(() => useSidebarWidth())).result.current).toBe(false);
    windowOf(600);
    expect((await renderHook(() => useSidebarWidth())).result.current).toBe(true);
  });

  it("follows the text size: an 800 point window has the tab bar at 200% text", async () => {
    windowOf(800, 2);
    expect((await renderHook(() => useSidebarWidth())).result.current).toBe(false);
    windowOf(864, 2);
    expect((await renderHook(() => useSidebarWidth())).result.current).toBe(true);
  });

  it("reads the window's side safe areas", async () => {
    windowOf(660);
    // 660 less 96 is 564: a phone's layout.
    const wideInsets = await renderHook(() => useSidebarWidth(), { wrapper: WideInsets });
    expect(wideInsets.result.current).toBe(false);
    // 660 less 60 is 600: the sidebar.
    const narrowInsets = await renderHook(() => useSidebarWidth(), { wrapper: NarrowInsets });
    expect(narrowInsets.result.current).toBe(true);
  });
});

describe("useSidebarNav", () => {
  it("is false outside the signed-in layout", async () => {
    expect((await renderHook(() => useSidebarNav())).result.current).toBe(false);
  });

  it("is what the signed-in layout decided", async () => {
    const { result } = await renderHook(() => useSidebarNav(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <SidebarModeContext.Provider value>{children}</SidebarModeContext.Provider>
      ),
    });
    expect(result.current).toBe(true);
  });
});
