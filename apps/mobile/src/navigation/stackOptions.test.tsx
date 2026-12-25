import { renderHook } from "@testing-library/react-native";
import type { ReactElement, ReactNode } from "react";
import { Dimensions } from "react-native";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { SidebarModeContext } from "./sidebarMode";
import { useSignedInStackOptions } from "./signedInStackOptions";
import { useStackScreenOptions } from "./stackOptions";

const wrapper = ({ children }: { children: ReactNode }) => (
  <ThemeProvider scheme="light">{children}</ThemeProvider>
);

/** The header the signed-in stack draws for a More page. */
const headerFor = async (key: string) => {
  const { result } = await renderHook(() => useSignedInStackOptions(), { wrapper });
  return result.current.header({
    options: { title: "A page" },
    navigation: { goBack: () => {}, getState: () => ({ routes: [] }) },
    route: { key: `page-${key}`, name: "page/[key]", params: { key } },
    back: {},
  }) as ReactElement<{ titleAlwaysScrolls: boolean; routeKey: string }>;
};

describe("useSignedInStackOptions", () => {
  it("Mortgage estimates' title scrolls with its page even where the header would keep it; other pages keep the rule (S22)", async () => {
    const estimates = await headerFor("mortgage-estimates");
    expect(estimates.props.titleAlwaysScrolls).toBe(true);
    expect(estimates.props.routeKey).toBe("page-mortgage-estimates");
    const mortgage = await headerFor("mortgage");
    expect(mortgage.props.titleAlwaysScrolls).toBe(false);
  });
});

describe("useSignedInStackOptions Send feedback", () => {
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ["on its side", { width: 1133, height: 744 }, true],
    ["upright", { width: 744, height: 1133 }, false],
  ])(
    "an iPad mini %s: whether its title scrolls even where the header would keep it, so the message and Send fit above the keyboard",
    async (_, size, scrolls) => {
      jest.spyOn(Dimensions, "get").mockReturnValue({ ...size, scale: 2, fontScale: 1 });
      expect((await headerAt(false, "feedback")).props.titleAlwaysScrolls).toBe(scrolls);
      expect((await headerAt(false, "profile")).props.titleAlwaysScrolls).toBe(false);
    },
  );
});

describe("useStackScreenOptions status bar", () => {
  it.each([
    ["light", "dark"],
    ["dark", "light"],
  ] as const)(
    "gives every screen its own %s-scheme status bar text colour",
    async (scheme, text) => {
      const { result } = await renderHook(() => useStackScreenOptions(), {
        wrapper: ({ children }: { children: ReactNode }) => (
          <ThemeProvider scheme={scheme}>{children}</ThemeProvider>
        ),
      });
      expect(result.current.statusBarStyle).toBe(text);
    },
  );
});

/** The header of a page opened over `under`: the tabs, or another page over them. */
const headerAt = async (sidebar: boolean, name: string, key?: string, under = "(tabs)") => {
  const { result } = await renderHook(() => useSignedInStackOptions(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <SidebarModeContext.Provider value={sidebar}>
        <ThemeProvider scheme="light">{children}</ThemeProvider>
      </SidebarModeContext.Provider>
    ),
  });
  return result.current.header({
    options: { title: "A page" },
    navigation: {
      goBack: () => {},
      getState: () => ({
        routes: [
          { key: under, name: under },
          { key: name, name },
        ],
      }),
    },
    route: { key: name, name, params: key ? { key } : undefined },
    back: {},
  }) as ReactElement<{ onBack?: () => void; titleAlwaysScrolls: boolean }>;
};

describe("useSignedInStackOptions Back beside the sidebar", () => {
  it.each([
    ["settings/index", undefined],
    ["profile", undefined],
    ["page/[key]", "tools"],
  ])(
    "%s %s is a place of its own: no Back beside the sidebar, Back without it",
    async (name, key) => {
      expect((await headerAt(true, name, key)).props.onBack).toBeUndefined();
      expect((await headerAt(false, name, key)).props.onBack).toBeDefined();
    },
  );

  it.each([
    ["profile", undefined],
    ["page/[key]", "connectAi"],
  ])("%s %s opened from Settings keeps Back to Settings", async (name, key) => {
    expect((await headerAt(true, name, key, "settings/index")).props.onBack).toBeDefined();
  });

  it.each([
    ["settings/data", undefined],
    ["calculators/[slug]", undefined],
    ["accounts/history", undefined],
    ["accounts/your-year", undefined],
    ["plan-a-change/index", undefined],
    ["plan-a-change/[id]", undefined],
  ])("%s sits under a place: it keeps Back to it", async (name, key) => {
    expect((await headerAt(true, name, key)).props.onBack).toBeDefined();
  });
});
