import { dark, light, spacing } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { AccessibilityInfo, Dimensions, StyleSheet } from "react-native";
import type { ViewStyle } from "react-native";
import {
  SafeAreaCornerAdaptedInsetsContext,
  SafeAreaInsetsContext,
} from "react-native-safe-area-context";
import { memoryMotionPreferenceStore } from "../../device/motionPreference";
import { memoryThemePreferenceStore } from "../../device/themePreference";
import { callProp, stringProp } from "../../testing/hostTree";
import { animateOnJsDriver } from "../../testing/motion";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { expectWholeWords } from "../../testing/wholeWords";
import { MotionProvider } from "../../theme/MotionProvider/MotionProvider";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SavedFiguresFrame } from "../SavedFiguresFrame/SavedFiguresFrame";
import { Screen } from "../Screen/Screen";
import { SheetModal } from "../SheetModal/SheetModal";
import { Text } from "../Text/Text";
import { AppHeader } from "./AppHeader";
import type { AppHeaderProps } from "./AppHeader";
import { appHeaderStates } from "./AppHeader.states";

// The page's route, as the navigator gives it: the header and the page share its key.
jest.mock("expo-router/react-navigation", () => ({
  NavigationRouteContext: require("react").createContext({ key: "accounts-1" }),
}));

const pageTitle = () => within(screen.getByTestId("page")).queryByRole("header");

const stickyTitle = () => within(screen.getByTestId("header-shell")).queryByRole("header");

const headerAlone = (props: AppHeaderProps) => (
  <ThemeProvider scheme="light">
    <AppHeader {...props} />
  </ThemeProvider>
);

// The header and its page, as the tab and stack navigators draw them.
const page = (textScale: number, routeKey?: string, back = true) => (
  <ThemeProvider scheme="light" textScale={textScale}>
    <AppHeader
      title="Net worth history"
      onBack={back ? () => {} : undefined}
      orbArea="accounts"
      routeKey={routeKey}
    />
    <Screen edges={[]} testID="page">
      <Text>First line of the page</Text>
    </Screen>
  </ThemeProvider>
);

const titleStyle = (name: string) => textStyle(screen.getByRole("header", { name }).props.style);

const draw = async (props: Parameters<typeof AppHeader>[0]) => {
  await render(
    <ThemeProvider scheme="light">
      <AppHeader {...props} />
    </ThemeProvider>,
  );
  await act(async () => {});
};

const pause = () => screen.queryByRole("togglebutton", { name: "Pause motion" });

const phone = (fontScale: number) =>
  jest.spyOn(Dimensions, "get").mockReturnValue({ width: 390, height: 844, scale: 3, fontScale });

const titleSide = () =>
  viewStyle(screen.getByTestId("header-title-block").props.style).marginHorizontal;
const wideWindow = () =>
  jest
    .spyOn(Dimensions, "get")
    .mockReturnValue({ width: 1376, height: 1032, scale: 2, fontScale: 1 });

/** A bar with a menu button, and Back when given, over a wide page. */
const incomeOnWidePage = (onBack?: () => void) => (
  <ThemeProvider scheme="light">
    <AppHeader title="Income" routeKey="accounts-1" onOpenMenu={() => {}} onBack={onBack} />
    <Screen edges={[]} testID="page" column="wide">
      <Text>Pay</Text>
    </Screen>
  </ThemeProvider>
);

/** The header over a wide page in a window this wide, with this left safe area. */
const nearTheStep = async (window: number, insetLeft: number) => {
  jest
    .spyOn(Dimensions, "get")
    .mockReturnValue({ width: window, height: 1000, scale: 2, fontScale: 1 });
  await render(
    <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: insetLeft, right: 0 }}>
      <ThemeProvider scheme="light">
        <AppHeader title="Calculators" routeKey="accounts-1" />
        <Screen edges={[]} testID="page" column="wide">
          <Text>Tools</Text>
        </Screen>
      </ThemeProvider>
    </SafeAreaInsetsContext.Provider>,
  );
};

/** The page under the header measured at this width. */
const layPageOut = async (width: number) =>
  act(async () => {
    await fireEvent(screen.getByTestId("page"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width, height: 1000 } },
    });
  });

const windowInsets = { top: 32, right: 0, bottom: 10, left: 0 };
// As an iPad mini reports them: the buttons reach 66 points across, and 75 down.
const withControls = {
  vertical: { ...windowInsets, top: 75 },
  horizontal: { ...windowInsets, left: 66, right: 9.5 },
};
const drawInWindow = (
  adapted: typeof withControls,
  props: Partial<Parameters<typeof AppHeader>[0]>,
) =>
  render(
    <SafeAreaInsetsContext.Provider value={windowInsets}>
      <SafeAreaCornerAdaptedInsetsContext.Provider value={adapted}>
        <ThemeProvider scheme="light">
          <AppHeader title="Money guides" {...props} />
        </ThemeProvider>
      </SafeAreaCornerAdaptedInsetsContext.Provider>
    </SafeAreaInsetsContext.Provider>,
  );
const shellTop = () => viewStyle(screen.getByTestId("header-shell").props.style).paddingTop;
const rowPadding = () => viewStyle(screen.getByTestId("header-bar").props.style).paddingLeft;
const rowStart = () => viewStyle(screen.getByTestId("header-bar").props.style).marginLeft;

const inBar = () => screen.getByTestId("header-bar-title", { includeHiddenElements: true });
const opacity = (id: string) =>
  viewStyle(screen.getByTestId(id, { includeHiddenElements: true }).props.style).opacity;
const settle = () => act(async () => jest.advanceTimersByTime(1000));
/** The title laid out right under the bar, 45 points tall. */
const open = async () => {
  await render(page(1, "accounts-1"));
  await act(async () => {});
  await fireEvent(screen.getByTestId("page-title-block"), "layout", {
    nativeEvent: { layout: { x: 16, y: 0, width: 358, height: 45 } },
  });
};
/** Scrolls the page to `y`, with no time passing. */
const scrollPage = (y: number) =>
  act(async () => {
    const scroller = screen
      .getByTestId("page")
      .queryAll((node) => typeof node.props.onScroll === "function")[0];
    callProp(scroller, "onScroll", { nativeEvent: { contentOffset: { y } } });
  });
const scrollTo = async (y: number) => {
  await scrollPage(y);
  await settle();
};

const offline = (savedAt: number | null) => (
  <ThemeProvider scheme="light">
    <AppHeader title="Accounts" onBack={() => {}} routeKey="accounts-1" />
    <SavedFiguresFrame savedAt={savedAt} now={1000} checking={false} onTryAgain={() => {}}>
      <Screen edges={[]} testID="page">
        <Text>Figures</Text>
      </Screen>
    </SavedFiguresFrame>
  </ThemeProvider>
);

const keyed = (key: string) => (
  <ThemeProvider scheme="light">
    <AppHeader key={key} title="Accounts" onBack={() => {}} routeKey="accounts-1" />
    <Screen edges={[]} testID="page">
      <Text>Figures</Text>
    </Screen>
  </ThemeProvider>
);

const layTitleOut = () =>
  fireEvent(screen.getByTestId("page-title-block"), "layout", {
    nativeEvent: { layout: { x: 16, y: 0, width: 358, height: 45 } },
  });

describe("AppHeader", () => {
  it("names the screen as a header and has a named 48 point menu button that opens More", async () => {
    jest.useRealTimers();
    const user = userEvent.setup();
    const onOpenMenu = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <AppHeader title="Budget" onOpenMenu={onOpenMenu} />
      </ThemeProvider>,
    );
    expect(screen.getByRole("header", { name: "Budget" })).toBeOnTheScreen();
    const menu = screen.getByRole("button", { name: "Open More" });
    expect(StyleSheet.flatten(menu.props.style)).toMatchObject({ minHeight: 48, minWidth: 48 });
    await user.press(menu);
    expect(onOpenMenu).toHaveBeenCalledTimes(1);
  });

  it("every header button keeps its glyph off the screen edge by the same padding", async () => {
    // Device check at 200% text: the icon grows to fill its 48 point button, so the end button
    // sat against the right edge. Each button pads its glyph alike, and grows instead.
    await render(
      <ThemeProvider scheme="light">
        <AppHeader title="Pension" onBack={() => {}} onOpenMenu={() => {}} />
      </ThemeProvider>,
    );
    for (const name of ["Back", "Open More"]) {
      const control = screen.getByRole("button", { name });
      expect(StyleSheet.flatten(control.props.style)).toMatchObject({
        padding: spacing["2"],
      });
    }
  });

  it("on a stacked page: a named 48 point Back button before the title", async () => {
    jest.useRealTimers();
    const onBack = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <AppHeader title="Pension" onBack={onBack} />
      </ThemeProvider>,
    );
    const back = screen.getByRole("button", { name: "Back" });
    expect(StyleSheet.flatten(back.props.style)).toMatchObject({ minHeight: 48, minWidth: 48 });
    expect(screen.getByRole("header", { name: "Pension" })).toBeOnTheScreen();
    await userEvent.setup().press(back);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("with no title (an unknown link) has no empty heading for a screen reader to land on", async () => {
    await render(
      <ThemeProvider scheme="light">
        <AppHeader title="" onBack={jest.fn()} />
      </ThemeProvider>,
    );
    expect(screen.queryByRole("header")).toBeNull();
    expect(screen.getByRole("button", { name: "Back" })).toBeOnTheScreen();
  });

  it("draws no button row where there is no button (More itself, a tab beside the tablet sidebar)", async () => {
    // The strip above the title (12 December 2026): the row held only the theme button there.
    await render(
      <ThemeProvider scheme="light">
        <AppHeader title="More" />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("header-bar")).toBeNull();
    expect(screen.queryAllByRole("button")).toEqual([]);
    expect(screen.getByRole("header", { name: "More" })).toBeOnTheScreen();
  });

  it("has no colour theme button: the choice is in the menu and on This phone", async () => {
    await render(
      <ThemeProvider store={memoryThemePreferenceStore("system")}>
        <AppHeader title="Pension" onBack={() => {}} onOpenMenu={() => {}} />
      </ThemeProvider>,
    );
    expect(screen.getAllByRole("button").map((b) => stringProp(b, "accessibilityLabel"))).toEqual([
      "Back",
      "Open More",
    ]);
    expect(screen.queryByLabelText(/Colour theme/)).toBeNull();
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)(
    "%s: one band on the canvas with one line at its foot, none between the buttons and the title",
    async (scheme, set) => {
      await render(
        <ThemeProvider scheme={scheme}>
          <AppHeader title="Home" onOpenMenu={() => {}} />
        </ThemeProvider>,
      );
      const bar = StyleSheet.flatten(
        (screen.toJSON() as unknown as { props: { style: ViewStyle } }).props.style,
      );
      // The header's lower edge is a line, as web's sticky top bar, so rows scroll under a line.
      expect(bar).toMatchObject({
        backgroundColor: set.colors["surface.canvas"],
        borderBottomWidth: 1,
        borderBottomColor: set.colors.border,
      });
      // No second line under the buttons: two lines drew a strip of buttons over a title bar.
      expect(
        StyleSheet.flatten(screen.getByTestId("header-bar").props.style).borderBottomWidth,
      ).toBeUndefined();
      // The title is below the buttons' row, in the same band.
      expect(within(screen.getByTestId("header-bar")).queryByRole("header")).toBeNull();
      expect(screen.getByRole("header", { name: "Home" })).toBeOnTheScreen();
    },
  );

  it("draws the title at web's pageTitle size on a phone: 32 bold, line height 36.8", async () => {
    // pageTitle at 390 points: clamp(2rem, 1.45rem + 1.8vw, 3rem) is 32; 32 x 1.15 = 36.8;
    // 32 x -0.02em = -0.64 (packages/tokens typography.ts).
    await render(
      <ThemeProvider scheme="light">
        <AppHeader title="Accounts" onOpenMenu={() => {}} />
      </ThemeProvider>,
    );
    expect(
      StyleSheet.flatten(screen.getByRole("header", { name: "Accounts" }).props.style),
    ).toMatchObject({ fontSize: 32, fontWeight: "700", lineHeight: 36.8, letterSpacing: -0.64 });
  });

  it("the title breaks only between words: a word too wide at the largest text shrinks instead", async () => {
    // Device check (M1 step 5, iOS AX5): "Your accou / nts", "Add accou / nt".
    await render(
      <ThemeProvider scheme="light">
        <AppHeader title="Your accounts" onOpenMenu={() => {}} />
      </ThemeProvider>,
    );
    expect(
      screen.getByRole("header", { name: "Your accounts" }).props.maxFontSizeMultiplier,
    ).toBeUndefined();
    await expectWholeWords(() => screen.getByRole("header", { name: "Your accounts" }), 0.5);
  });

  // These two draw no words in the bar: their title is the page's.
  const titleOnPage = new Set(["titleAlwaysScrolls", "largeTitle"]);
  it.each(Object.entries(appHeaderStates).filter(([name]) => !titleOnPage.has(name)))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<AppHeader {...props} />);
    },
  );

  it.each([
    [1, "in the bar"],
    [2, "over the title on the page, where its name has the whole width"],
  ])("at text scale %s the switch to the business is %s", async (textScale) => {
    phone(textScale);
    await render(
      <ThemeProvider scheme="light">
        <AppHeader {...appHeaderStates.spaceSwitch} routeKey="accounts-1" />
        <Screen edges={[]} testID="page">
          <Text>First line of the page</Text>
        </Screen>
      </ThemeProvider>,
    );
    const inTheBar = within(screen.getByTestId("header-bar")).queryByTestId("space-switch");
    const onThePage = within(screen.getByTestId("page")).queryByTestId("space-switch");
    expect([inTheBar !== null, onThePage !== null]).toEqual(
      textScale === 1 ? [true, false] : [false, true],
    );
  });

  it("keeps the bar the same height when the switch comes, once the business's name is read", async () => {
    phone(1);
    const { spaceSwitch, ...beforeTheName } = appHeaderStates.spaceSwitch;
    await render(headerAlone(beforeTheName));
    const before = viewStyle(screen.getByTestId("header-bar").props.style);
    await screen.rerender(headerAlone({ ...beforeTheName, spaceSwitch }));
    expect(viewStyle(screen.getByTestId("header-bar").props.style)).toEqual(before);
    // The switch itself is the menu button's height, with its outline inside that.
    const target = viewStyle(screen.getByTestId("space-switch").props.style);
    expect(target.minHeight).toBe(48);
    expect(target.paddingVertical).toBeGreaterThan(0);
  });

  it("the gallery's title-always-scrolls state: the bar keeps its back button and hands its title to the page", async () => {
    await render(
      <ThemeProvider scheme="light">
        <AppHeader {...appHeaderStates.titleAlwaysScrolls} />
      </ThemeProvider>,
    );
    await act(async () => {});
    expect(screen.queryByText("Mortgage estimates")).toBeNull();
    expect(screen.getByRole("button", { name: "Back" })).toBeOnTheScreen();
  });
  describe("the area's orbs beside the title", () => {
    beforeEach(() => {
      jest.spyOn(AccessibilityInfo, "isReduceTransparencyEnabled").mockResolvedValue(false);
      jest.spyOn(AccessibilityInfo, "isHighTextContrastEnabled").mockResolvedValue(false);
    });
    afterEach(() => jest.restoreAllMocks());

    it("at the normal text size: two bubbles, and the title stops short of them", async () => {
      phone(1);
      await draw({ title: "Accounts", onOpenMenu: () => {}, orbArea: "accounts" });
      const orbs = screen.getByTestId("header-orbs", { includeHiddenElements: true });
      expect(orbs.children).toHaveLength(2);
      expect(orbs.props.pointerEvents).toBe("none");
      expect(screen.queryByTestId("header-orbs")).toBeNull();
      const reach = Math.max(
        ...[1, 2].map((slot) => {
          const { right, width } = viewStyle(
            screen.getByTestId(`header-orbs-${slot}`, { includeHiddenElements: true }).props.style,
          );
          return Number(right) + Number(width);
        }),
      );
      expect(Number(titleStyle("Accounts").paddingRight)).toBeGreaterThanOrEqual(reach);
    });

    it("the bubbles end inside the header, never over the notice or rows under it", async () => {
      phone(1);
      await draw({ title: "Accounts", onOpenMenu: () => {}, orbArea: "accounts" });
      const { marginBottom } = viewStyle(screen.getByTestId("header-title-block").props.style);
      const { lineHeight, paddingBottom } = titleStyle("Accounts");
      const room = Number(lineHeight) + Number(paddingBottom) + Number(marginBottom);
      for (const slot of [1, 2]) {
        const { top, height } = viewStyle(
          screen.getByTestId(`header-orbs-${slot}`, { includeHiddenElements: true }).props.style,
        );
        // They drift 2 points down and grow by 2.5% about their middle.
        expect(Number(top) + Number(height) * 1.0125 + 2).toBeLessThanOrEqual(room);
      }
    });

    it("at large text the title takes their room, as web hides them under 16rem", async () => {
      phone(1.5);
      await draw({ title: "Accounts", onOpenMenu: () => {}, orbArea: "accounts" });
      expect(screen.queryByTestId("header-orbs", { includeHiddenElements: true })).toBeNull();
      expect(titleStyle("Accounts").paddingRight).toBeUndefined();
    });

    it("none at large text on a wide screen either, where the title would leave them room", async () => {
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width: 744, height: 1133, scale: 2, fontScale: 1.5 });
      await draw({ title: "Accounts", onOpenMenu: () => {}, orbArea: "accounts" });
      expect(screen.queryByTestId("header-orbs", { includeHiddenElements: true })).toBeNull();
    });

    it("none in Settings, and none where no area is given", async () => {
      phone(1);
      await draw({ title: "Settings", onBack: () => {}, orbArea: "settings" });
      expect(screen.queryByTestId("header-orbs", { includeHiddenElements: true })).toBeNull();
      expect(titleStyle("Settings").paddingRight).toBeUndefined();
      await draw({ title: "Budget", onOpenMenu: () => {} });
      expect(screen.queryByTestId("header-orbs", { includeHiddenElements: true })).toBeNull();
    });
  });

  describe("Pause motion (A4, G6; web's PauseMotionButton)", () => {
    let systemReduced = false;
    beforeEach(() => {
      systemReduced = false;
      jest.spyOn(AccessibilityInfo, "isReduceTransparencyEnabled").mockResolvedValue(false);
      jest.spyOn(AccessibilityInfo, "isHighTextContrastEnabled").mockResolvedValue(false);
      jest
        .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
        .mockImplementation(() => Promise.resolve(systemReduced));
      phone(1);
    });
    afterEach(() => jest.restoreAllMocks());

    it("comes first in the bar's actions where orbs move, and writes the lasting choice", async () => {
      jest.useRealTimers();
      const store = memoryMotionPreferenceStore();
      await render(
        <ThemeProvider scheme="light">
          <MotionProvider store={store}>
            <AppHeader title="Accounts" onOpenMenu={() => {}} orbArea="accounts" />
          </MotionProvider>
        </ThemeProvider>,
      );
      await act(async () => {});
      const bar = screen.getByTestId("header-bar");
      const controls = within(bar)
        .getAllByRole(/button|togglebutton/)
        .map((control) => stringProp(control, "testID"));
      expect(controls).toEqual(["header-pause-motion", "header-menu"]);
      expect(pause()?.props.accessibilityState).toMatchObject({ checked: false });
      await userEvent.setup().press(screen.getByRole("togglebutton", { name: "Pause motion" }));
      expect(store.read()).toBe(true);
      expect(pause()?.props.accessibilityState).toMatchObject({ checked: true });
    });

    it("How this page works sits after Pause motion and before the menu, and opens the page's help", async () => {
      jest.useRealTimers();
      await render(
        <ThemeProvider scheme="light">
          <MotionProvider store={memoryMotionPreferenceStore()}>
            <AppHeader {...appHeaderStates.withHelp} />
          </MotionProvider>
        </ThemeProvider>,
      );
      await act(async () => {});
      const controls = within(screen.getByTestId("header-bar"))
        .getAllByRole(/button|togglebutton/)
        .map((control) => stringProp(control, "testID"));
      expect(controls).toEqual(["header-pause-motion", "page-help-button", "header-menu"]);
      await userEvent.setup().press(screen.getByRole("button", { name: "How this page works" }));
      expect(screen.getByTestId("page-help-budget")).toBeOnTheScreen();
    });

    it("draws the bar for How this page works alone, and none without help", async () => {
      jest.useRealTimers();
      await render(
        <ThemeProvider scheme="light">
          <AppHeader {...appHeaderStates.helpOnly} />
        </ThemeProvider>,
      );
      expect(
        within(screen.getByTestId("header-bar")).getByRole("button", {
          name: "How this page works",
        }),
      ).toBeOnTheScreen();
      await render(
        <ThemeProvider scheme="light">
          <AppHeader title="Home" />
        </ThemeProvider>,
      );
      expect(screen.queryByTestId("header-bar")).toBeNull();
    });

    it("is absent while the phone already asks for reduced motion", async () => {
      systemReduced = true;
      await draw({ title: "Accounts", onOpenMenu: () => {}, orbArea: "accounts" });
      expect(screen.getByTestId("header-orbs", { includeHiddenElements: true })).toBeTruthy();
      expect(pause()).toBeNull();
    });

    it("is absent under Reduce transparency, where the orbs draw nothing to pause", async () => {
      jest.spyOn(AccessibilityInfo, "isReduceTransparencyEnabled").mockResolvedValue(true);
      await draw({ title: "Accounts", onOpenMenu: () => {}, orbArea: "accounts" });
      expect(pause()).toBeNull();
    });

    it("stays in the bar while the title and its orbs scroll with the page", async () => {
      await draw({
        title: "Accounts",
        onOpenMenu: () => {},
        orbArea: "accounts",
        routeKey: "accounts-1",
      });
      expect(screen.queryByTestId("header-orbs", { includeHiddenElements: true })).toBeNull();
      expect(pause()).toBeOnTheScreen();
    });

    it("is absent for the larger title, whose orbs are still", async () => {
      await draw(appHeaderStates.largeTitle);
      expect(pause()).toBeNull();
    });

    it("is absent where no orbs show: Settings, no area, and large text", async () => {
      await draw({ title: "Settings", onBack: () => {}, orbArea: "settings" });
      expect(pause()).toBeNull();
      await draw({ title: "Budget", onOpenMenu: () => {} });
      expect(pause()).toBeNull();
      jest.restoreAllMocks();
      jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
      phone(1.5);
      await draw({ title: "Accounts", onOpenMenu: () => {}, orbArea: "accounts" });
      expect(pause()).toBeNull();
    });
  });
  describe("the title folds into the bar (owner, 22 December 2026)", () => {
    beforeEach(() => {
      jest.useFakeTimers();
      animateOnJsDriver();
      phone(1);
      jest.spyOn(AccessibilityInfo, "isReduceTransparencyEnabled").mockResolvedValue(false);
      jest.spyOn(AccessibilityInfo, "isHighTextContrastEnabled").mockResolvedValue(false);
      jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    });
    afterEach(() => jest.restoreAllMocks());

    it("starts at the top of the page with its orbs, right under the buttons, with no line and no name in the bar", async () => {
      await open();
      expect(stickyTitle()).toBeNull();
      expect(pageTitle()).toHaveTextContent("Net worth history");
      expect(
        within(screen.getByTestId("page")).getByTestId("header-orbs", {
          includeHiddenElements: true,
        }),
      ).toBeTruthy();
      // Up over the page's own top space.
      expect(viewStyle(screen.getByTestId("page-title-block").props.style).marginTop).toBe(
        -spacing["page.top.sm"],
      );
      expect(viewStyle(screen.getByTestId("header-shell").props.style).borderBottomColor).toBe(
        "transparent",
      );
      expect([opacity("header-bar-title"), opacity("header-line")]).toEqual([0, 0]);
    });

    it("once it is under the bar the name and the line fade in, and out again at the top", async () => {
      await open();
      await scrollTo(30);
      expect([opacity("header-bar-title"), opacity("header-line")]).toEqual([0, 0]);
      await scrollTo(40);
      expect([opacity("header-bar-title"), opacity("header-line")]).toEqual([1, 1]);
      expect(
        within(inBar()).getByText("Net worth history", { includeHiddenElements: true }),
      ).toBeTruthy();
      await scrollTo(0);
      expect([opacity("header-bar-title"), opacity("header-line")]).toEqual([0, 0]);
    });

    it("a screen reader meets the name once: the bar's copy is hidden", async () => {
      await open();
      await scrollTo(200);
      expect(screen.getAllByText("Net worth history")).toHaveLength(1);
      expect(screen.getAllByRole("header")).toHaveLength(1);
    });

    it("with reduced motion the name is there at once", async () => {
      await render(
        <MotionProvider store={memoryMotionPreferenceStore(true)}>
          {page(1, "accounts-1")}
        </MotionProvider>,
      );
      await act(async () => {});
      await fireEvent(screen.getByTestId("page-title-block"), "layout", {
        nativeEvent: { layout: { x: 16, y: 0, width: 358, height: 45 } },
      });
      await scrollPage(60);
      expect(opacity("header-bar-title")).toBe(1);
    });

    it("at large text the title only scrolls away: no name beside the buttons", async () => {
      phone(1.5);
      await render(page(1, "accounts-1"));
      await act(async () => {});
      expect(screen.queryByTestId("header-bar-title", { includeHiddenElements: true })).toBeNull();
    });

    it("a sheet over the page never repeats the page's title", async () => {
      await render(
        <ThemeProvider scheme="light">
          <AppHeader title="Net worth history" onBack={() => {}} routeKey="accounts-1" />
          <SheetModal visible>
            <Screen testID="sheet">
              <Text>In the sheet</Text>
            </Screen>
          </SheetModal>
        </ThemeProvider>,
      );
      await act(async () => {});
      expect(screen.getByText("In the sheet")).toBeOnTheScreen();
      expect(within(screen.getByTestId("sheet")).queryByRole("header")).toBeNull();
    });

    it("a page that does not scroll (a list, panes side by side) leaves the title, and the line, in the header", async () => {
      await render(
        <ThemeProvider scheme="light">
          <AppHeader title="Imports" onBack={() => {}} routeKey="accounts-1" />
          <Screen edges={[]} scroll={false} testID="page">
            <Text>A list</Text>
          </Screen>
        </ThemeProvider>,
      );
      await act(async () => {});
      expect(stickyTitle()).toHaveTextContent("Imports");
      expect(pageTitle()).toBeNull();
      expect(viewStyle(screen.getByTestId("header-shell").props.style).borderBottomColor).toBe(
        light.colors.border,
      );
    });

    it("the offline notice comes after the title, which goes back to the page once it is gone", async () => {
      const view = await render(offline(0));
      await act(async () => {});
      expect(stickyTitle()).toHaveTextContent("Accounts");
      expect(pageTitle()).toBeNull();
      await view.rerender(offline(null));
      await act(async () => {});
      expect(stickyTitle()).toBeNull();
      expect(pageTitle()).toHaveTextContent("Accounts");
    });

    it("folded, then offline and back at the top: the name leaves the bar with the title back on the page", async () => {
      const view = await render(offline(null));
      await act(async () => {});
      await layTitleOut();
      await scrollTo(200);
      expect(opacity("header-bar-title")).toBe(1);
      await view.rerender(offline(0));
      await settle();
      await scrollTo(0);
      await view.rerender(offline(null));
      await act(async () => {});
      await layTitleOut();
      await settle();
      expect(pageTitle()).toHaveTextContent("Accounts");
      expect([opacity("header-bar-title"), opacity("header-line")]).toEqual([0, 0]);
    });

    it("a page under its title never clears the status bar again (Loading keeps every edge)", async () => {
      await render(
        <ThemeProvider scheme="light">
          <AppHeader title="Accounts" onBack={() => {}} routeKey="accounts-1" />
          <Screen centred testID="page">
            <Text>Loading</Text>
          </Screen>
        </ThemeProvider>,
      );
      await act(async () => {});
      expect(pageTitle()).toHaveTextContent("Accounts");
      expect(screen.getByTestId("page").props.edges).toMatchObject({ top: "off" });
    });

    it("a page of panes turned wide and back starts unfolded", async () => {
      const panes = (
        <ThemeProvider scheme="light">
          <AppHeader title="Settings" onBack={() => {}} routeKey="accounts-1" />
          <Screen edges={[]} column="wide" fillWhenWide testID="page">
            <Text>Panes</Text>
          </Screen>
        </ThemeProvider>
      );
      await render(panes);
      await layPageOut(800);
      await layTitleOut();
      await scrollTo(200);
      expect(opacity("header-bar-title")).toBe(1);
      await layPageOut(1100);
      await settle();
      expect(stickyTitle()).toHaveTextContent("Settings");
      await layPageOut(800);
      await layTitleOut();
      await settle();
      expect(pageTitle()).toHaveTextContent("Settings");
      expect(opacity("header-bar-title")).toBe(0);
    });

    it("a header replaced by another on the same route still hands its title over", async () => {
      const view = await render(keyed("a"));
      await view.rerender(keyed("b"));
      await act(async () => {});
      expect(pageTitle()).toHaveTextContent("Accounts");
    });

    it("a new page on the route starts unfolded", async () => {
      await open();
      await scrollTo(200);
      await screen.unmount();
      await open();
      await settle();
      expect(opacity("header-bar-title")).toBe(0);
    });
  });
  describe("the sticky part stays small at large text (M1 step 5 round 2, iOS AX5: 40%)", () => {
    const phone = (fontScale: number) =>
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale });
    afterEach(() => jest.restoreAllMocks());

    it("from 150% the title leaves the header for the top of the page, still a header", async () => {
      await render(page(1.5, "accounts-1"));
      await act(async () => {});
      expect(stickyTitle()).toBeNull();
      const title = pageTitle();
      expect(title).toHaveTextContent("Net worth history");
      // First in the page's scroll content, so it scrolls away and is read before the page.
      expect(within(screen.getByTestId("page")).getAllByText(/./)[0]).toHaveTextContent(
        "Net worth history",
      );
      // The bar's buttons stay in the sticky part.
      expect(
        within(screen.getByTestId("header-shell")).getByRole("button", { name: "Back" }),
      ).toBeTruthy();
    });

    it("with no button for the bar, below 150%, the header keeps it while it is at most a quarter of the screen", async () => {
      phone(1);
      await render(page(1.4, "accounts-1", false));
      await fireEvent(screen.getByTestId("header-shell"), "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 211 } },
      });
      expect(stickyTitle()).toHaveTextContent("Net worth history");
      expect(pageTitle()).toBeNull();
    });

    it("a page that asks for it scrolls its title at the normal text size (S22 device check)", async () => {
      phone(1);
      await render(
        <ThemeProvider scheme="light" textScale={1}>
          <AppHeader title="Net worth history" routeKey="accounts-1" titleAlwaysScrolls />
          <Screen edges={[]} testID="page">
            <Text>First line of the page</Text>
          </Screen>
        </ThemeProvider>,
      );
      await act(async () => {});
      expect(stickyTitle()).toBeNull();
      expect(pageTitle()).toHaveTextContent("Net worth history");
    });

    it("a larger title is the page's, drawn large, even with no button in the bar", async () => {
      phone(1);
      await render(
        <ThemeProvider scheme="light" textScale={1}>
          <AppHeader title="Money calculators" routeKey="accounts-1" largeTitle />
          <Screen edges={[]} testID="page">
            <Text>First line of the page</Text>
          </Screen>
        </ThemeProvider>,
      );
      await act(async () => {});
      expect(stickyTitle()).toBeNull();
      expect(pageTitle()).toHaveTextContent("Money calculators");
      expect(titleStyle("Money calculators").fontSize).toBe(36);
      // No line over the title and its orbs until they have passed under the header.
      expect(viewStyle(screen.getByTestId("header-shell").props.style).borderBottomColor).toBe(
        "transparent",
      );
      expect(opacity("header-line")).toBe(0);
    });

    it("a header measured past a quarter of the screen hands its title to the page", async () => {
      phone(1);
      await render(page(1.4, "accounts-1", false));
      await fireEvent(screen.getByTestId("header-shell"), "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 212 } },
      });
      await act(async () => {});
      expect(stickyTitle()).toBeNull();
      expect(pageTitle()).toHaveTextContent("Net worth history");
    });

    it("gives the title back when the header goes, and keeps it with no route (gallery, tests)", async () => {
      const view = await render(page(2, "accounts-1"));
      await act(async () => {});
      expect(pageTitle()).toHaveTextContent("Net worth history");
      await view.rerender(
        <ThemeProvider scheme="light" textScale={2}>
          <Screen edges={[]} testID="page">
            <Text>First line of the page</Text>
          </Screen>
        </ThemeProvider>,
      );
      await act(async () => {});
      expect(pageTitle()).toBeNull();
      await view.unmount();
      await render(page(2));
      await act(async () => {});
      expect(stickyTitle()).toHaveTextContent("Net worth history");
      expect(pageTitle()).toBeNull();
    });
  });

  describe("over a wide page (tablet plan, piece 3)", () => {
    afterEach(() => jest.restoreAllMocks());

    it("lines the title up with the wide page's column under it, and with the one column otherwise", async () => {
      wideWindow();
      await render(
        <ThemeProvider scheme="light">
          <AppHeader title="Calculators" routeKey="accounts-1" />
          <Screen edges={[]} testID="page" column="wide">
            <Text>Tools</Text>
          </Screen>
        </ThemeProvider>,
      );
      // (1376 - 1200) / 2 = 88 either side, as the page's own.
      expect(titleSide()).toBe(88);
      await screen.rerender(
        <ThemeProvider scheme="light">
          <AppHeader title="Calculators" routeKey="accounts-1" />
          <Screen edges={[]} testID="page">
            <Text>Tools</Text>
          </Screen>
        </ThemeProvider>,
      );
      // (1376 - 720) / 2 = 328.
      expect(titleSide()).toBe(328);
    });

    it("the name in the bar starts where the title did, on the page's column; after Back, beside it", async () => {
      wideWindow();
      await render(incomeOnWidePage());
      expect(rowPadding()).toBe(88);
      await screen.rerender(incomeOnWidePage(() => {}));
      expect(rowPadding()).toBe(spacing["1"]);
    });

    it("a sheet over the wide page leaves the title where the page puts it", async () => {
      wideWindow();
      await render(
        <ThemeProvider scheme="light">
          <AppHeader title="Calculators" routeKey="accounts-1" />
          <Screen edges={[]} testID="page" column="wide">
            <Screen edges={[]} sheet testID="sheet">
              <Text>Sheet</Text>
            </Screen>
          </Screen>
        </ThemeProvider>,
      );
      expect(titleSide()).toBe(88);
    });

    it("near 840 follows the page's own wide decision, not one made again from its own width", async () => {
      // The page pads no side safe area, so it is 860 wide and runs wide with the 40 gutter; the
      // header, less the 24 safe area, has 836. Deciding again from that, it would take the
      // one column's ceil((836 - 720) / 2) = 58; it takes the page's 40.
      await nearTheStep(860, 24);
      await layPageOut(860);
      expect(titleSide()).toBe(spacing["page.gutter.lg"]);
      await screen.unmount();
      // The page measured at 839 is its one column, though the window is 860: the header does not
      // go wide either, and keeps the one column's ceil((860 - 720) / 2) = 70.
      await nearTheStep(860, 0);
      await layPageOut(839);
      expect(titleSide()).toBe(70);
      await layPageOut(840);
      expect(titleSide()).toBe(spacing["page.gutter.lg"]);
    });
  });

  describe("a resized iPad window's own buttons (iPad device pass, 21 December 2026)", () => {
    it("Back's row starts past them, and the header grows no taller", async () => {
      await drawInWindow(withControls, { onBack: () => {} });
      expect(rowStart()).toBe(66);
      expect(shellTop()).toBeUndefined();
    });

    it.each([
      // The page's one column starts (1376 - 720) / 2 = 328 in, and the row already starts 66 in.
      [1376, 328 - 66],
      // A narrow window's 16 gutter is behind the buttons: the name keeps that much past them.
      [390, 16],
    ])("in a window %s wide the name starts %s past them", async (width, padding) => {
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width, height: 1000, scale: 2, fontScale: 1 });
      await drawInWindow(withControls, { onOpenMenu: () => {} });
      expect(rowPadding()).toBe(padding);
      jest.restoreAllMocks();
    });

    it("with no row of buttons the title starts under them", async () => {
      await drawInWindow(withControls, {});
      // 75 - 32: the safe area pads the first 32.
      expect(shellTop()).toBe(43);
    });

    it("full screen, nothing moves: rounded corners reach in at the sides only", async () => {
      const fullScreen = {
        vertical: windowInsets,
        horizontal: { ...windowInsets, left: 9.5, right: 9.5 },
      };
      await drawInWindow(fullScreen, { onBack: () => {} });
      expect(rowStart()).toBe(0);
      await screen.unmount();
      await drawInWindow(fullScreen, {});
      expect(shellTop()).toBe(0);
    });
  });
});
