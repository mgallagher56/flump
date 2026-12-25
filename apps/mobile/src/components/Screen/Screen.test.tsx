import { dark, spacing } from "@flump/tokens/native";
import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react-native";
import { BottomTabBarHeightContext } from "expo-router/build/react-navigation/bottom-tabs/utils/BottomTabBarHeightContext";
import { NavigationRouteContext } from "expo-router/react-navigation";
import { createRef, useContext, useEffect, useRef } from "react";
import type { ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  Dimensions,
  Keyboard,
  Modal,
  Platform,
  StatusBar,
  TextInput,
  View,
} from "react-native";
import type {
  ScrollViewInstance,
  ScrollViewProps,
  StyleProp,
  ViewInstance,
  ViewStyle,
} from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { FieldFrame, useScrollFieldIntoView } from "../../device/keyboardInset";
import {
  QuickActionsRoomContext,
  QuickActionsRoomFilledContext,
} from "../../navigation/pageActions";
import { useRouteWideSide } from "../../navigation/routeColumn";
import { setScrollingTitle } from "../../navigation/scrollingTitle";
import { useShowInPage } from "../../navigation/showInPage";
import { asElement, callProp, hostElements, rootChildren } from "../../testing/hostTree";
import { refreshControl } from "../../testing/refresh";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { usePageLayout } from "../../theme/pageColumn";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ColourWheel } from "../ColourWheel/ColourWheel";
import { colourWheelStates } from "../ColourWheel/ColourWheel.states";
import { FormField } from "../FormField/FormField";
import type { OrbArea } from "../OrbGroup/OrbGroup.styles";
import { sheetUp } from "../SheetModal/openSheets";
import { Text } from "../Text/Text";
import { Toast, TOAST_MS } from "../Toast/Toast";
import { Screen, ScreenPane } from "./Screen";
import type { ScreenHandle } from "./Screen";
import { screenStates } from "./Screen.states";

const flat = (style: StyleProp<ViewStyle>) => viewStyle(style);

const view = () => {
  const [v] = rootChildren();
  if (!v) {
    throw new Error("expected the scroll view");
  }
  return v;
};

const scroller = () => rootChildren()[0];

const pageSaying = (message: string | null, tone?: "done" | "notice", own?: ReactNode) => (
  <ThemeProvider scheme="light">
    <Screen testID="s" overlay={own}>
      {message === null ? null : <Toast message={message} tone={tone} testID="toast" />}
      <Text>Page</Text>
    </Screen>
  </ThemeProvider>
);

const HIDDEN_TOO = { includeHiddenElements: true } as const;
const foot = () => screen.queryByTestId("page-foot-bubbles", HIDDEN_TOO);
const firstByTitle = () => viewStyle(screen.getByTestId("header-orbs-1", HIDDEN_TOO).props.style);

const drawWithTitle = async (
  {
    area,
    plus,
    opensWithCard,
    underButtons = true,
    filled = false,
  }: {
    area?: OrbArea;
    plus: number;
    opensWithCard?: boolean;
    underButtons?: boolean;
    filled?: boolean;
  },
  textScale = 1,
) => {
  setScrollingTitle("home-1", "Your money", { orbArea: area, underButtons });
  await render(
    <ThemeProvider scheme="light" textScale={textScale}>
      <NavigationRouteContext.Provider value={{ key: "home-1", name: "index" }}>
        <QuickActionsRoomContext.Provider value={plus}>
          <QuickActionsRoomFilledContext.Provider value={filled}>
            <Screen testID="s" opensWithCard={opensWithCard}>
              <Text>Page</Text>
            </Screen>
          </QuickActionsRoomFilledContext.Provider>
        </QuickActionsRoomContext.Provider>
      </NavigationRouteContext.Provider>
    </ThemeProvider>,
  );
  await act(async () => {});
};

/** Lays the page out at a width, as the phone does on first draw, a turn or a window resize. */
const layOut = async (width: number) =>
  act(async () => {
    await fireEvent(screen.getByTestId("s"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width, height: 1000 } },
    });
  });

/** The room either side of the page's content. */
const side = () => Number(flat(rootChildren()[0]?.props.contentContainerStyle).paddingHorizontal);

/** The keyboard's show and hide listeners, as the screens add them: each event reaches them all. */
const keyboardListeners = () => {
  const listeners = new Map<string, (e: unknown) => void>();
  const added = new Map<string, Array<(e: unknown) => void>>();
  jest.spyOn(Keyboard, "addListener").mockImplementation((name, fn) => {
    const all = [...(added.get(name) ?? []), fn as (e: unknown) => void];
    added.set(name, all);
    listeners.set(name, (e) => {
      for (const listener of all) {
        listener(e);
      }
    });
    return { remove: jest.fn() };
  });
  return listeners;
};

/** A 336 point keyboard opening. */
const openKeyboard = async (listeners: Map<string, (e: unknown) => void>) => {
  const show = listeners.get("keyboardWillShow") ?? listeners.get("keyboardDidShow");
  await act(async () => show?.({ endCoordinates: { height: 336, screenY: 500 } }));
};

/** The room below the first scroll view's content. */
const bottomPadding = () => flat(scroller()?.props.contentContainerStyle).paddingBottom;

/** Every scroll view drawn, the page's first. */
const scrollViews = () => hostElements().filter((node) => node.type === "RCTScrollView");

/** As `bottomPadding`, for a page with a backdrop, whose scroll view is not its first child. */
const pageBottomPadding = () => flat(scrollViews()[0]?.props.contentContainerStyle).paddingBottom;
const footerLift = () => flat(screen.getByTestId("s-footer").props.style).marginBottom;

/** A focused field `y` down the scroll content and `height` high. */
const focusFieldAt = (y: number, height: number) =>
  jest.spyOn(TextInput.State, "currentlyFocusedInput").mockReturnValue({
    measureLayout: (_to: unknown, done: (x: number, y: number, w: number, h: number) => void) =>
      done(0, y, 300, height),
  } as never);

/**
 * A text control's stand-in: hands over the way it brings itself above the keyboard, and the
 * view of the `FormField` around it, if any.
 */
function Probe({
  onReady,
}: {
  onReady: (show: () => void, frame: ViewInstance | null | undefined) => void;
}) {
  const show = useScrollFieldIntoView();
  const frame = useContext(FieldFrame);
  useEffect(() => onReady(show, frame?.view.current), [onReady, show, frame]);
  return null;
}

/** The page saying it is now scrolled this far down. */
const scrolledTo = (y: number) =>
  callProp(view(), "onScroll", { nativeEvent: { contentOffset: { y } } });

/** Hands over the page's way to show a line that answers a press. */
function LineProbe({
  lineY,
  onReady,
}: {
  /** Null once the line is off the page, so it cannot be measured. */
  lineY: () => number | null;
  onReady: (show: () => void) => void;
}) {
  const show = useShowInPage();
  const line = useRef<ViewInstance>(null);
  useEffect(() => {
    const view = line.current;
    if (view) {
      Object.assign(view, {
        measureLayout: (
          _to: unknown,
          done: (x: number, y: number, w: number, h: number) => void,
          fail: () => void,
        ) => {
          const y = lineY();
          if (y === null) {
            fail();
          } else {
            done(0, y, 300, 40);
          }
        },
      });
      onReady(() => show(view));
    }
  }, [lineY, onReady, show]);
  return <View ref={line} />;
}

/** Until the field hands its own over. */
const notYet = () => {};

/** A keyboard opening on Android: 300 above a 24 dp navigation bar it does not count. */
const openAndroidKeyboard = async (listeners: Map<string, (e: unknown) => void>) => {
  const show = listeners.get("keyboardDidShow");
  await act(async () => show?.({ endCoordinates: { height: 300, screenY: 500 } }));
};

/** A sheet's page, in dark so its canvas colour is told from light's. */
const sheet = () =>
  render(
    <ThemeProvider scheme="dark">
      <Screen testID="s" sheet>
        <Text>A</Text>
      </Screen>
    </ThemeProvider>,
  );

function StickyProbe({ onMount, onUnmount }: { onMount: () => void; onUnmount: () => void }) {
  useEffect(() => {
    onMount();
    return () => onUnmount();
  }, [onMount, onUnmount]);
  return <Text testID="sticky-probe">Pinned</Text>;
}

type StickySlot = NonNullable<ScrollViewProps["StickyHeaderComponent"]>;

/** Screen's sticky slot, as the scroll view is handed it. */
const isStickySlot = (value: unknown): value is StickySlot => typeof value === "function";

/** The offset the sticky slot (`nativeID="slot"`) commits to React's tree, if any. */
const committedY = (): number | undefined => {
  const node = hostElements().find((element) => element.props.nativeID === "slot");
  const transform = flat(node?.props.style).transform;
  const first = Array.isArray(transform) ? transform[0] : undefined;
  const offset: unknown = first && "translateY" in first ? first.translateY : undefined;
  return typeof offset === "number" ? offset : undefined;
};

/** A scroll event from the page's scroll view, then the time scrolling takes to settle. */
const scrollPageTo = async (y: number) => {
  await act(async () => {
    callProp(scrollViews()[0], "onScroll", { nativeEvent: { contentOffset: { y } } });
    jest.advanceTimersByTime(100);
  });
};

/** A page with a sticky header, and in its content the slot under test when given. */
const slotPage = (pinned: boolean, slot?: ReactNode, handle?: { current: ScreenHandle | null }) => (
  <ThemeProvider scheme="light">
    <Screen testID="s" ref={handle} stickyHeader={<Text>Held</Text>} stickyHeaderPinned={pinned}>
      {slot ?? <Text>Scrolls</Text>}
    </Screen>
  </ThemeProvider>
);

/** Screen's own sticky slot, drawn in the page: Jest's scroll view draws none. */
const drawSlot = async (handle?: { current: ScreenHandle | null }) => {
  const view = await render(slotPage(true, undefined, handle));
  const Slot: unknown = scrollViews()[0]?.props.StickyHeaderComponent;
  if (!isStickySlot(Slot)) {
    throw new Error("expected Screen to hand the scroll view its sticky slot");
  }
  const slot = (
    <Slot
      scrollAnimatedValue={new Animated.Value(0)}
      onLayout={() => {}}
      nextHeaderLayoutY={undefined}
      inverted={false}
      scrollViewHeight={700}
      nativeID="slot"
    >
      <Text>Outcome</Text>
    </Slot>
  );
  const draw = (pinned: boolean) => view.rerender(slotPage(pinned, slot, handle));
  await draw(true);
  return { view, draw };
};

/** A scroll event from the page's scroll view, with no time for scrolling to settle. */
const scrollEvent = async (y: number) => {
  await act(async () => {
    callProp(scrollViews()[0], "onScroll", { nativeEvent: { contentOffset: { y } } });
  });
};

/** A page with a sticky header, pinned or not. */
const stickyPage = (pinned: boolean) => (
  <ThemeProvider scheme="light">
    <Screen
      testID="s"
      stickyHeader={<Text testID="sticky-text">Held</Text>}
      stickyHeaderPinned={pinned}
    >
      <Text>Scrolls</Text>
    </Screen>
  </ThemeProvider>
);

/** The bottom edge the native SafeAreaView is given: "additive" pads the inset, "off" leaves it. */
const expectBottomEdge = (value: "additive" | "off", id = "s") =>
  expect(screen.getByTestId(id)).toHaveProp("edges", expect.objectContaining({ bottom: value }));

/** What the page tells its content, and the column its route says it runs in. */
function LayoutProbe() {
  const layout = usePageLayout();
  const column = useRouteWideSide("tools-1") ?? "column";
  return (
    <Text testID="probe">{`${layout.wide} ${layout.columns} ${layout.contentWidth} ${column}`}</Text>
  );
}
const layoutProbe = () => String(screen.getByTestId("probe").props.children);
const onRoute = (children: ReactNode) => (
  <NavigationRouteContext.Provider value={{ key: "tools-1", name: "tools" }}>
    <ThemeProvider scheme="light">{children}</ThemeProvider>
  </NavigationRouteContext.Provider>
);

/** The room below the content of the first scroll view drawn: a pane's, where the page fills. */
const paneBottom = () => flat(scrollViews()[0]?.props.contentContainerStyle).paddingBottom;

/** Lays out the page around a pane (`page`) at a width. */
const layOutPage = (width: number) =>
  act(async () => {
    await fireEvent(screen.getByTestId("page"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width, height: 1000 } },
    });
  });

const drawWithEdges = (edges?: ReadonlyArray<"bottom">, sheet = false) =>
  render(
    <ThemeProvider scheme="light">
      <Screen edges={edges} sheet={sheet} testID="page">
        <Text>First line</Text>
      </Screen>
    </ThemeProvider>,
  );

describe("Screen", () => {
  it("fills the canvas colour of the theme", async () => {
    await render(
      <ThemeProvider scheme="dark">
        <Screen testID="s">
          <Text>Body</Text>
        </Screen>
      </ThemeProvider>,
    );
    expect(flat(screen.getByTestId("s").props.style).backgroundColor).toBe(
      dark.colors["surface.canvas"],
    );
  });

  it("scrolls by default with the phone gutter, and can stop scrolling", async () => {
    // A phone's width (the test window is 750 wide, a small tablet's).
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
    await render(
      <ThemeProvider scheme="light">
        <Screen testID="s">
          <Text>Scrolls</Text>
        </Screen>
      </ThemeProvider>,
    );
    const [scroller] = rootChildren();
    expect(scroller?.type).toBe("RCTScrollView");
    // page.gutter.sm (16), page.top.sm (20) and density.gap (16) in the tokens.
    expect(flat(scroller?.props.contentContainerStyle)).toMatchObject({
      paddingHorizontal: 16,
      paddingVertical: 20,
      gap: 16,
    });

    await render(
      <ThemeProvider scheme="light">
        <Screen testID="s" scroll={false} centred>
          <Text>Still</Text>
        </Screen>
      </ThemeProvider>,
    );
    const [still] = rootChildren();
    expect(still?.type).toBe("View");
    expect(flat(still?.props.style)).toMatchObject({
      paddingHorizontal: 16,
      justifyContent: "center",
    });
    jest.restoreAllMocks();
  });

  describe("on a tablet (tablet plan, piece 1)", () => {
    it("keeps one column of at most 720 in the middle of a wide page, with the canvas either side", async () => {
      await render(
        <ThemeProvider scheme="light">
          <Screen testID="s">
            <Text>Wide</Text>
          </Screen>
        </ThemeProvider>,
      );
      await layOut(1376);
      expect(side()).toBe(328);
      expect(1376 - 2 * side()).toBe(720);
    });

    it("follows the page's own width, not the window's: a narrow Split View window, or a page sheet", async () => {
      await render(
        <ThemeProvider scheme="light">
          <Screen testID="s" sheet>
            <Text>Sheet</Text>
          </Screen>
        </ThemeProvider>,
      );
      // A sheet starts on the phone gutter until it has been laid out.
      expect(side()).toBe(spacing["page.gutter.sm"]);
      await layOut(768);
      expect(side()).toBe(spacing["page.gutter.md"]);
      await layOut(375);
      expect(side()).toBe(spacing["page.gutter.sm"]);
    });

    it("centres the column between the side safe areas it pads (a side cutout, iPhone Duo's rail)", async () => {
      await render(
        <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 84, right: 0 }}>
          <ThemeProvider scheme="light">
            <Screen testID="s">
              <Text>Railed</Text>
            </Screen>
          </ThemeProvider>
        </SafeAreaInsetsContext.Provider>,
      );
      await layOut(1376);
      expect(1376 - 84 - 2 * side()).toBe(720);
    });

    it("a pinned header's canvas still runs the page's full width", async () => {
      await render(
        <ThemeProvider scheme="light">
          <Screen testID="s" stickyHeader={<Text>Held</Text>} stickyHeaderPinned>
            <Text>Rows</Text>
          </Screen>
        </ThemeProvider>,
      );
      await layOut(1180);
      expect(flat(screen.getByTestId("s-sticky-header").props.style)).toMatchObject({
        marginHorizontal: -side(),
        paddingHorizontal: side(),
      });
    });
  });

  describe("a wide page (tablet plan, piece 3)", () => {
    it("runs up to 1200 from 840 and spreads its content out, in two columns then three", async () => {
      await render(
        onRoute(
          <Screen testID="s" column="wide">
            <LayoutProbe />
          </Screen>,
        ),
      );
      // 839: the 720 column, ceil((839 - 720) / 2) = 60 either side, one column of 719 (never
      // past 720), and the route is not claimed wide.
      await layOut(839);
      expect(side()).toBe(60);
      expect(layoutProbe()).toBe("false 1 719 column");
      // 840: wide, the 40 gutter, 840 - 80 = 760 between, two columns; the route gets the 40.
      await layOut(840);
      expect(side()).toBe(spacing["page.gutter.lg"]);
      expect(layoutProbe()).toBe("true 2 760 40");
      await layOut(1023);
      expect(layoutProbe()).toBe("true 2 943 40");
      await layOut(1024);
      expect(layoutProbe()).toBe("true 3 944 40");
      // 1376: (1376 - 1200) / 2 = 88 either side.
      await layOut(1376);
      expect(side()).toBe(88);
      expect(layoutProbe()).toBe("true 3 1200 88");
      // Back under 840 the claim goes with the wide layout.
      await layOut(839);
      expect(layoutProbe()).toBe("false 1 719 column");
    });

    it("a page left in its one column stays at 720 and tells its content so", async () => {
      await render(
        onRoute(
          <Screen testID="s">
            <LayoutProbe />
          </Screen>,
        ),
      );
      await layOut(1376);
      expect(side()).toBe(328);
      expect(layoutProbe()).toBe("false 1 720 column");
    });

    it("a sheet never goes wide and leaves the page's column to the page", async () => {
      await render(
        onRoute(
          <Screen testID="s" sheet column="wide">
            <LayoutProbe />
          </Screen>,
        ),
      );
      await layOut(1376);
      expect(side()).toBe(328);
      expect(layoutProbe()).toBe("false 1 720 column");
    });

    it("a sheet's page inside a wide page stays one column and does not take the route back", async () => {
      await render(
        onRoute(
          <Screen testID="page" column="wide">
            <Screen testID="s" column="wide">
              <LayoutProbe />
            </Screen>
          </Screen>,
        ),
      );
      await act(async () => {
        await fireEvent(screen.getByTestId("page"), "layout", {
          nativeEvent: { layout: { x: 0, y: 0, width: 1376, height: 1000 } },
        });
      });
      await layOut(1376);
      // 720 between its sides: the inner Screen did not go wide, nor did it change the route's
      // column, which the page around it claimed wide with its 88 either side.
      expect(layoutProbe()).toBe("false 1 720 88");
    });

    it("gives the route back to the one column when the wide page goes", async () => {
      const { unmount } = await render(
        onRoute(
          <Screen testID="s" column="wide">
            <Text>Tools</Text>
          </Screen>,
        ),
      );
      await layOut(1376);
      const { result } = await renderHook(() => useRouteWideSide("tools-1"));
      expect(result.current).toBe(88);
      await unmount();
      expect(result.current).toBeNull();
    });

    describe("two Screens on one route", () => {
      type Kind = "wide" | "column" | "wide2";
      const pages = (shown: ReadonlyArray<Kind>) =>
        onRoute(
          <>
            {shown.map((kind) => (
              <Screen key={kind} testID={kind} column={kind === "column" ? "column" : "wide"}>
                <Text>{kind}</Text>
              </Screen>
            ))}
          </>,
        );
      beforeEach(() => {
        jest
          .spyOn(Dimensions, "get")
          .mockReturnValue({ width: 1376, height: 1000, scale: 2, fontScale: 1 });
      });
      afterEach(() => jest.restoreAllMocks());

      it.each<[Kind, Kind]>([
        ["wide", "column"],
        ["column", "wide"],
        ["wide", "wide2"],
      ])(
        "%s then %s: each going takes back only its own claim, in either order",
        async (first, second) => {
          for (const goesFirst of [first, second]) {
            const { result } = await renderHook(() => useRouteWideSide("tools-1"));
            await render(pages([first]));
            await screen.rerender(pages([first, second]));
            // A wide page in the 1376 window: (1376 - 1200) / 2 = 88 either side.
            expect(result.current).toBe(88);
            const left = goesFirst === first ? second : first;
            await screen.rerender(pages([left]));
            expect(result.current).toBe(left === "column" ? null : 88);
            await screen.rerender(pages([]));
            expect(result.current).toBeNull();
            await screen.unmount();
          }
        },
      );
    });

    it("on a phone a wide page is the same as any other", async () => {
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
      await render(
        onRoute(
          <Screen testID="s" column="wide">
            <LayoutProbe />
          </Screen>,
        ),
      );
      expect(side()).toBe(spacing["page.gutter.sm"]);
      await layOut(390);
      expect(side()).toBe(spacing["page.gutter.sm"]);
      expect(layoutProbe()).toBe("false 1 358 column");
      jest.restoreAllMocks();
    });
  });

  it("centred aligns content both vertically and horizontally when scrolling or still (S18)", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Screen testID="still" scroll={false} centred>
          <Text>Still</Text>
        </Screen>
      </ThemeProvider>,
    );
    const [still] = rootChildren();
    expect(flat(still?.props.style)).toMatchObject({
      justifyContent: "center",
      alignItems: "center",
    });

    await render(
      <ThemeProvider scheme="light">
        <Screen testID="scrolling" centred>
          <Text>Scrolling</Text>
        </Screen>
      </ThemeProvider>,
    );
    const [scrolling] = rootChildren();
    expect(flat(scrolling?.props.contentContainerStyle)).toMatchObject({
      justifyContent: "center",
      alignItems: "center",
    });
  });

  it("a form scrolls clear of the keyboard: its height is added below the content (S8 device check)", async () => {
    const listeners = new Map<string, (e: unknown) => void>();
    jest.spyOn(Keyboard, "addListener").mockImplementation((name, fn) => {
      listeners.set(name, fn as (e: unknown) => void);
      return { remove: jest.fn() };
    });
    await render(
      <ThemeProvider scheme="light">
        <Screen testID="s" keyboardAware>
          <Text>Form</Text>
        </Screen>
      </ThemeProvider>,
    );
    // page.top.sm (20) below the content while the keyboard is closed.
    expect(flat(scroller()?.props.contentContainerStyle).paddingBottom).toBe(20);
    expect(scroller()?.props.keyboardShouldPersistTaps).toBe("handled");
    // Dragging the page puts the keyboard away (iOS number pads have no return key).
    expect(scroller()?.props.keyboardDismissMode).toBe("on-drag");
    const show = listeners.get("keyboardWillShow") ?? listeners.get("keyboardDidShow");
    const hide = listeners.get("keyboardWillHide") ?? listeners.get("keyboardDidHide");
    // A 336 point keyboard: 20 + 336 = 356, so the last button can scroll above it.
    await act(async () => show?.({ endCoordinates: { height: 336, screenY: 500 } }));
    expect(flat(scroller()?.props.contentContainerStyle).paddingBottom).toBe(356);
    await act(async () => hide?.({}));
    expect(flat(scroller()?.props.contentContainerStyle).paddingBottom).toBe(20);
    jest.restoreAllMocks();
  });

  it("a field near the end scrolls above the keyboard once the room below it is laid out (device re-check)", async () => {
    const listeners = keyboardListeners();
    // The 0% date's year box near the end of a short form: 600 down, 56 high.
    focusFieldAt(600, 56);
    // A scroll view as the phone's: it cannot scroll past its content's end.
    let content = 800;
    let at = 0;
    const ref = { current: null as unknown };
    await render(
      <ThemeProvider scheme="light">
        <Screen testID="s" keyboardAware scrollRef={ref as never}>
          <Text>Form</Text>
        </Screen>
      </ThemeProvider>,
    );
    const scroller = ref.current as Record<string, unknown>;
    scroller.getInnerViewRef = () => ({});
    scroller.scrollTo = ({ y }: { y: number }) => {
      at = Math.max(0, Math.min(y, content - 700));
    };
    const [view] = rootChildren();
    if (!view) {
      throw new Error("expected the scroll view");
    }
    await act(async () => callProp(view, "onLayout", { nativeEvent: { layout: { height: 700 } } }));
    const show = listeners.get("keyboardWillShow") ?? listeners.get("keyboardDidShow");
    await act(async () => show?.({ endCoordinates: { height: 330, screenY: 500 } }));
    // The keyboard's 330 below the content lays out: 800 + 330 = 1,130.
    content = 1130;
    // The scroll view as it renders now, with the keyboard open.
    const [opened] = rootChildren();
    await act(async () => callProp(opened, "onContentSizeChange", 400, 1130));
    // 600 + 56 + 16 - (700 - 330) = 302, reachable now that the content is 1,130 long.
    expect(at).toBe(302);
    jest.restoreAllMocks();
  });

  it("every content-size change while the keyboard is open brings a hidden field into view (device race)", async () => {
    // Device check after PR 973: tapping the 0% date's year box without scrolling first left it
    // behind the keyboard 2 times in 4. The second try was a one-shot flag set in an effect, so a
    // size change that came before it, or another that spent it, meant the room's own size change
    // never scrolled. Here an earlier change (the content only part grown) spends that one try.
    const listeners = new Map<string, (e: unknown) => void>();
    jest.spyOn(Keyboard, "addListener").mockImplementation((name, fn) => {
      listeners.set(name, fn as (e: unknown) => void);
      return { remove: jest.fn() };
    });
    jest.spyOn(TextInput.State, "currentlyFocusedInput").mockReturnValue({
      measureLayout: (_to: unknown, done: (x: number, y: number, w: number, h: number) => void) =>
        done(0, 600, 300, 56),
    } as never);
    // A scroll view as the phone's: it cannot scroll past its content's end.
    let content = 800;
    let at = 0;
    const ref = { current: null as unknown };
    await render(
      <ThemeProvider scheme="light">
        <Screen testID="s" keyboardAware scrollRef={ref as never}>
          <Text>Form</Text>
        </Screen>
      </ThemeProvider>,
    );
    const scroller = ref.current as Record<string, unknown>;
    scroller.getInnerViewRef = () => ({});
    scroller.scrollTo = ({ y }: { y: number }) => {
      at = Math.max(0, Math.min(y, content - 700));
    };
    const [view] = rootChildren();
    if (!view) {
      throw new Error("expected the scroll view");
    }
    await act(async () => callProp(view, "onLayout", { nativeEvent: { layout: { height: 700 } } }));
    const show = listeners.get("keyboardWillShow") ?? listeners.get("keyboardDidShow");
    await act(async () => show?.({ endCoordinates: { height: 330, screenY: 500 } }));
    const [opened] = rootChildren();
    // First the content is only part grown (900): the scroll stops at its end, 900 - 700 = 200.
    content = 900;
    await act(async () => callProp(opened, "onContentSizeChange", 400, 900));
    expect(at).toBe(200);
    // Then the keyboard's whole room is laid out (1,130): the field must still come into view,
    // 600 + 56 + 16 - (700 - 330) = 302.
    content = 1130;
    await act(async () => callProp(opened, "onContentSizeChange", 400, 1130));
    expect(at).toBe(302);
    jest.restoreAllMocks();
  });

  it("a scroll the phone cut short at the old end is sent again until the field is in view (device trace)", async () => {
    // Device trace on the 0% date's year box (E12 S10, 27 November 2026), 6 tries in 12: the
    // content-size event reached JS before the room effect, both scrolls went out within 10 ms, and
    // the scroll view, not yet holding the taller content (898.7 of 1,211), stopped both at its old
    // end (115.8 for 212.6). No later event came, so the box stayed behind the keyboard.
    jest.useFakeTimers();
    const listeners = new Map<string, (e: unknown) => void>();
    jest.spyOn(Keyboard, "addListener").mockImplementation((name, fn) => {
      listeners.set(name, fn as (e: unknown) => void);
      return { remove: jest.fn() };
    });
    jest.spyOn(TextInput.State, "currentlyFocusedInput").mockReturnValue({
      measureLayout: (_to: unknown, done: (x: number, y: number, w: number, h: number) => void) =>
        done(0, 600, 300, 56),
    } as never);
    // The phone's scroll view: it stops at the end of the content it holds now, and reports where
    // it got to, as Android does after a scroll that moves.
    let native = 800;
    let at = 0;
    const ref = { current: null as unknown };
    await render(
      <ThemeProvider scheme="light">
        <Screen testID="s" keyboardAware scrollRef={ref as never}>
          <Text>Form</Text>
        </Screen>
      </ThemeProvider>,
    );
    const scroller = ref.current as Record<string, unknown>;
    scroller.getInnerViewRef = () => ({});
    scroller.scrollTo = ({ y }: { y: number }) => {
      const next = Math.max(0, Math.min(y, native - 700));
      if (next === at) {
        return;
      }
      at = next;
      callProp(view(), "onScroll", {
        nativeEvent: { contentOffset: { y: at }, contentSize: { height: native } },
      });
    };
    await act(async () =>
      callProp(view(), "onLayout", { nativeEvent: { layout: { height: 700 } } }),
    );
    const show = listeners.get("keyboardWillShow") ?? listeners.get("keyboardDidShow");
    await act(async () => show?.({ endCoordinates: { height: 330, screenY: 500 } }));
    // The size event reaches JS while the scroll view still holds the old content: cut short at
    // 800 - 700 = 100.
    await act(async () => callProp(view(), "onContentSizeChange", 400, 1130));
    expect(at).toBe(100);
    // A frame later the phone holds the taller content, and no event says so.
    native = 1130;
    await act(async () => jest.advanceTimersByTime(100));
    // 600 + 56 + 16 - (700 - 330) = 302.
    expect(at).toBe(302);
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("when the keyboard opens, the field being typed in scrolls above it", async () => {
    const listeners = new Map<string, (e: unknown) => void>();
    jest.spyOn(Keyboard, "addListener").mockImplementation((name, fn) => {
      listeners.set(name, fn as (e: unknown) => void);
      return { remove: jest.fn() };
    });
    // The 0% date's year box, 1,500 points down the form and 56 high.
    // Measured against the scroll view's content, so y is the field's place in the whole form.
    const inner = { name: "content" };
    const measuredAgainst: Array<unknown> = [];
    jest.spyOn(TextInput.State, "currentlyFocusedInput").mockReturnValue({
      measureLayout: (to: unknown, done: (x: number, y: number, w: number, h: number) => void) => {
        measuredAgainst.push(to);
        done(0, 1500, 300, 56);
      },
    } as never);
    const scrollTo = jest.fn();
    const ref = { current: null as unknown };
    await render(
      <ThemeProvider scheme="light">
        <Screen testID="s" keyboardAware scrollRef={ref as never}>
          <Text>Form</Text>
        </Screen>
      </ThemeProvider>,
    );
    const scroller = ref.current as Record<string, unknown>;
    scroller.scrollTo = scrollTo;
    scroller.getInnerViewRef = () => inner;
    const [view] = rootChildren();
    if (!view) {
      throw new Error("expected the scroll view");
    }
    await act(async () => callProp(view, "onLayout", { nativeEvent: { layout: { height: 700 } } }));
    // Already scrolled 1,000 down: the field's bottom (1,572) is past 1,000 + 370 = 1,370.
    await act(async () =>
      callProp(view, "onScroll", { nativeEvent: { contentOffset: { y: 1000 } } }),
    );
    const show = listeners.get("keyboardWillShow") ?? listeners.get("keyboardDidShow");
    await act(async () => show?.({ endCoordinates: { height: 330, screenY: 500 } }));
    // 700 high, 330 of keyboard, 16 of room (density.gap): 1,500 + 56 + 16 - 370 = 1,202, the same
    // target from any scroll position below the field.
    expect(scrollTo).toHaveBeenCalledWith({ y: 1202, animated: false });
    expect(measuredAgainst).toEqual([inner]);
    // Scrolled to 1,300, the field (1,500 to 1,572) sits inside 1,300 to 1,670: no scroll.
    scrollTo.mockClear();
    await act(async () =>
      callProp(view, "onScroll", { nativeEvent: { contentOffset: { y: 1300 } } }),
    );
    const hide = listeners.get("keyboardWillHide") ?? listeners.get("keyboardDidHide");
    await act(async () => hide?.({}));
    await act(async () => show?.({ endCoordinates: { height: 330, screenY: 500 } }));
    expect(scrollTo).not.toHaveBeenCalled();
    jest.restoreAllMocks();
  });

  it("under the quick actions plus, a page keeps its room below the content; a sheet does not", async () => {
    await render(
      <ThemeProvider scheme="light">
        <QuickActionsRoomContext.Provider value={72}>
          <Screen testID="s">
            <Text>Page</Text>
          </Screen>
          <Screen testID="sheet" sheet>
            <Text>Sheet</Text>
          </Screen>
        </QuickActionsRoomContext.Provider>
      </ThemeProvider>,
    );
    // page.top.sm (20) plus the plus's 72 (56 high and a 16 point gap): 92.
    expect(flat(scrollViews()[0]?.props.contentContainerStyle).paddingBottom).toBe(92);
    expect(flat(scrollViews()[1]?.props.contentContainerStyle).paddingBottom).toBeUndefined();
  });

  describe("background bubbles", () => {
    beforeEach(() => {
      jest.spyOn(AccessibilityInfo, "isReduceTransparencyEnabled").mockResolvedValue(false);
      jest.spyOn(AccessibilityInfo, "isHighTextContrastEnabled").mockResolvedValue(false);
      jest.spyOn(AccessibilityInfo, "isDarkerSystemColorsEnabled").mockResolvedValue(false);
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width: 360, height: 800, scale: 3, fontScale: 1 });
    });
    afterEach(async () => {
      await act(async () => setScrollingTitle("home-1", null));
      jest.restoreAllMocks();
    });

    it("the title's run past the block, larger where the page opens with a card", async () => {
      await drawWithTitle({ area: "home", plus: 68 });
      expect(firstByTitle()).toMatchObject({ width: 60, right: -28, top: 0 });
      expect(viewStyle(screen.getByTestId("page-title-block").props.style).overflow).toBe(
        undefined,
      );
      expect(viewStyle(screen.getByTestId("page-title").props.style).paddingRight).toBe(62);
      await screen.unmount();
      await drawWithTitle({ area: "home", plus: 68, opensWithCard: true });
      expect(firstByTitle()).toMatchObject({ width: 80, right: -32, top: 0 });
    });

    it.each([
      // The title's line 36.8, 4 under it, the title's margin 8 and the page's gap 16: 64.8.
      ["under the header's buttons", true, 1, 60],
      // No margin with no buttons over the title: 56.8.
      ["with the header's notice above it", false, 1, 54],
      // Android draws a 32 point title barely taller at 130%, so no more room is counted.
      ["at larger text", false, 1.3, 54],
      // 36.8 x 0.85 = 31.28, so 59.28.
      ["at small text", true, 0.85, 56],
    ] as const)(
      "the title's end above the page's first words %s",
      async (_why, buttons, scale, size) => {
        await drawWithTitle({ area: "budget", plus: 68, underButtons: buttons }, scale);
        expect(firstByTitle().width).toBe(size);
      },
    );

    it("two sit in the empty room at the foot, where the plus keeps it", async () => {
      await drawWithTitle({ area: "home", plus: 68 });
      expect(foot()?.children).toHaveLength(2);
      expect(viewStyle(foot()?.parent?.props.style)).toMatchObject({
        height: 88,
        bottom: 0,
      });
    });

    it.each([
      ["with no plus, so no empty room", { area: "home", plus: 0 }, 1],
      ["on a page with no area, such as Settings", { plus: 68 }, 1],
      ["at large text", { area: "home", plus: 68 }, 2],
      ["where a control runs across that room", { area: "home", plus: 68, filled: true }, 1],
    ] as const)("none at the foot %s", async (_why, page, textScale) => {
      await drawWithTitle(page, textScale);
      expect(foot()).toBeNull();
    });
  });

  it("with the keyboard closed a plain page adds no room below its content, and taps still act while a keyboard is open", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Screen testID="s">
          <Text>Page</Text>
        </Screen>
      </ThemeProvider>,
    );
    const [plain] = rootChildren();
    expect(plain?.type).toBe("RCTScrollView");
    expect(flat(plain?.props.contentContainerStyle).paddingBottom).toBeUndefined();
    expect(plain?.props.keyboardShouldPersistTaps).toBe("handled");
  });

  it("any scrolling page, form or not, makes room for the keyboard and scrolls the field above it (S22 device check)", async () => {
    // Mortgage estimates was not marked a form: its loan amount and term stayed under the keyboard.
    const listeners = keyboardListeners();
    focusFieldAt(900, 56);
    const scrollTo = jest.fn();
    let scroller: { scrollTo?: unknown; getInnerViewRef?: unknown } | null = null;
    await render(
      <ThemeProvider scheme="light">
        <Screen
          testID="s"
          scrollRef={(node) => {
            scroller = node;
          }}
        >
          <Text>Page</Text>
        </Screen>
      </ThemeProvider>,
    );
    if (!scroller) {
      throw new Error("expected the scroll view");
    }
    Object.assign(scroller, { scrollTo, getInnerViewRef: () => ({ name: "content" }) });
    const [view] = rootChildren();
    if (!view) {
      throw new Error("expected the scroll view");
    }
    await act(async () => callProp(view, "onLayout", { nativeEvent: { layout: { height: 700 } } }));
    await act(async () =>
      callProp(view, "onScroll", { nativeEvent: { contentOffset: { y: 400 } } }),
    );
    const show = listeners.get("keyboardWillShow") ?? listeners.get("keyboardDidShow");
    const hide = listeners.get("keyboardWillHide") ?? listeners.get("keyboardDidHide");
    await act(async () => show?.({ endCoordinates: { height: 330, screenY: 500 } }));
    // page.top.sm (20) + 330 of keyboard = 350 below the content while it is open.
    expect(flat(rootChildren()[0]?.props.contentContainerStyle).paddingBottom).toBe(350);
    // Field 900 to 956 plus 16 of room (density.gap) = 972; visible 400 to 770: 972 - 370 = 602.
    expect(scrollTo).toHaveBeenCalledWith({ y: 602, animated: false });
    await act(async () => hide?.({}));
    expect(flat(rootChildren()[0]?.props.contentContainerStyle).paddingBottom).toBeUndefined();
    // Closed, the page growing leaves the field where it is.
    scrollTo.mockClear();
    await act(async () => callProp(rootChildren()[0], "onContentSizeChange", 400, 1130));
    expect(scrollTo).not.toHaveBeenCalled();
    jest.restoreAllMocks();
  });

  describe("room for only the part of the keyboard that covers the page (S22 review)", () => {
    afterEach(() => jest.restoreAllMocks());

    const INSETS = { top: 47, right: 0, bottom: 34, left: 0 };

    it("a tab page: the tab bar, bottom safe area included, already sits under the keyboard", async () => {
      const listeners = keyboardListeners();
      await render(
        <SafeAreaInsetsContext.Provider value={INSETS}>
          <BottomTabBarHeightContext.Provider value={98}>
            <ThemeProvider scheme="light">
              <Screen testID="s" edges={["right", "left"]}>
                <Text>Tab page</Text>
              </Screen>
            </ThemeProvider>
          </BottomTabBarHeightContext.Provider>
        </SafeAreaInsetsContext.Provider>,
      );
      await openKeyboard(listeners);
      // 336 of keyboard less the 98 point tab bar = 238 over the page; page.top.sm (20) + 238 = 258.
      expect(bottomPadding()).toBe(258);
    });

    it("a stack page that pads the bottom safe area: only the keyboard above it covers the page", async () => {
      const listeners = keyboardListeners();
      await render(
        <SafeAreaInsetsContext.Provider value={INSETS}>
          <ThemeProvider scheme="light">
            <Screen testID="s" edges={["right", "bottom", "left"]}>
              <Text>Stack page</Text>
            </Screen>
          </ThemeProvider>
        </SafeAreaInsetsContext.Provider>,
      );
      await openKeyboard(listeners);
      // 336 less the 34 point bottom safe area = 302; 20 + 302 = 322.
      expect(bottomPadding()).toBe(322);
    });

    it("a stack page that does not pad the bottom: the whole keyboard covers it", async () => {
      const listeners = keyboardListeners();
      await render(
        <SafeAreaInsetsContext.Provider value={INSETS}>
          <ThemeProvider scheme="light">
            <Screen testID="s" edges={["right", "left"]}>
              <Text>Stack page</Text>
            </Screen>
          </ThemeProvider>
        </SafeAreaInsetsContext.Provider>,
      );
      await openKeyboard(listeners);
      // 20 + 336 = 356.
      expect(bottomPadding()).toBe(356);
    });
  });

  describe("the bottom safe area is padded once (phone look, PR 1195: Work log as a tab)", () => {
    const INSETS = { top: 47, right: 0, bottom: 34, left: 0 };
    const draw = (page: ReactNode, tabBar?: number) =>
      render(
        <SafeAreaInsetsContext.Provider value={INSETS}>
          <BottomTabBarHeightContext.Provider value={tabBar}>
            <ThemeProvider scheme="light">{page}</ThemeProvider>
          </BottomTabBarHeightContext.Provider>
        </SafeAreaInsetsContext.Provider>,
      );
    // The native view takes each edge as "additive" (padded) or "off".
    it("a page that is also a pushed page, shown as a tab: the bar holds the bottom, so no bottom edge", async () => {
      await draw(
        <Screen testID="s" edges={["right", "bottom", "left"]}>
          <Text>Work log</Text>
        </Screen>,
        98,
      );
      expectBottomEdge("off");
    });

    it("the same page pushed, with no bar under it: it pads the bottom safe area itself", async () => {
      await draw(
        <Screen testID="s" edges={["right", "bottom", "left"]}>
          <Text>Work log</Text>
        </Screen>,
      );
      expectBottomEdge("additive");
    });

    it("a tab beside the tablet sidebar, whose tabs report no bar: it pads the bottom itself", async () => {
      await draw(
        <Screen testID="s" edges={["right", "bottom", "left"]}>
          <Text>Work log</Text>
        </Screen>,
        0,
      );
      expectBottomEdge("additive");
    });

    it("its overlay under a tab bar pads no bottom either", async () => {
      await draw(
        <Screen testID="s" edges={["right", "bottom", "left"]} overlay={<Text>Notice</Text>}>
          <Text>Work log</Text>
        </Screen>,
        98,
      );
      expectBottomEdge("off", "s-overlay");
    });

    it("its overlay keeps the bottom edge over an open keyboard, whose room leaves that edge out", async () => {
      const listeners = keyboardListeners();
      await draw(
        <Screen testID="s" edges={["right", "bottom", "left"]} overlay={<Text>Saved</Text>}>
          <Text>Page</Text>
        </Screen>,
      );
      await openKeyboard(listeners);
      expectBottomEdge("additive", "s-overlay");
      expect(flat(screen.getByTestId("s-overlay").props.style).bottom).toBe(336 - INSETS.bottom);
      jest.restoreAllMocks();
    });

    it("a sheet inside a tab page is its own window, so it keeps its bottom edge", async () => {
      await draw(
        <Screen testID="s" sheet edges={["right", "bottom", "left"]}>
          <Text>Sheet</Text>
        </Screen>,
        98,
      );
      expectBottomEdge("additive");
    });
  });

  describe("on Android the keyboard also covers the navigation bar it is reported above (S22 device re-check)", () => {
    afterEach(() => jest.restoreAllMocks());

    // React Native's root view reports the IME inset less the system bars: 300 here, over a 24 dp
    // navigation bar, so the keyboard covers 324 dp of the edge-to-edge window.
    const INSETS = { top: 24, right: 0, bottom: 24, left: 0 };
    const draw = (page: ReactNode, tabBar?: number) =>
      render(
        <SafeAreaInsetsContext.Provider value={INSETS}>
          <BottomTabBarHeightContext.Provider value={tabBar}>
            <ThemeProvider scheme="light">{page}</ThemeProvider>
          </BottomTabBarHeightContext.Provider>
        </SafeAreaInsetsContext.Provider>,
      );

    it("a tab page: 300 + 24 = 324 of keyboard less the 80 dp tab bar = 244; 20 + 244 = 264", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      const listeners = keyboardListeners();
      await draw(
        <Screen testID="s" edges={["right", "left"]}>
          <Text>Tab page</Text>
        </Screen>,
        80,
      );
      await openAndroidKeyboard(listeners);
      expect(bottomPadding()).toBe(264);
    });

    it("a stack page padding the bottom inset: 324 less 24 = 300; 20 + 300 = 320", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      const listeners = keyboardListeners();
      await draw(
        <Screen testID="s" edges={["right", "bottom", "left"]}>
          <Text>Stack page</Text>
        </Screen>,
      );
      await openAndroidKeyboard(listeners);
      expect(bottomPadding()).toBe(320);
    });

    it("a sheet, whose window pads no bottom inset on Android: all 324; 20 + 324 = 344", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      const listeners = keyboardListeners();
      await draw(
        <Screen testID="s" keyboardAware sheet>
          <Text>Sheet</Text>
        </Screen>,
      );
      await openAndroidKeyboard(listeners);
      expect(bottomPadding()).toBe(344);
    });
  });

  it("brings the focused field's whole frame (its FormField lines) above the keyboard, again as it grows (S22 device re-check)", async () => {
    const listeners = keyboardListeners();
    // The text input: 1,500 down, 48 high.
    focusFieldAt(1500, 48);
    const scrollTo = jest.fn();
    let showInField = notYet;
    let showAlone = notYet;
    let fieldView: ViewInstance | null | undefined = null;
    await render(
      <ThemeProvider scheme="light">
        <Screen
          testID="s"
          keyboardAware
          scrollRef={(node) => {
            if (node) {
              Object.assign(node, { scrollTo, getInnerViewRef: () => ({}) });
            }
          }}
        >
          <FormField label="Mortgage term" testID="term-field">
            <Probe
              onReady={(show, frame) => {
                showInField = show;
                fieldView = frame;
              }}
            />
          </FormField>
          <Probe
            onReady={(show) => {
              showAlone = show;
            }}
          />
        </Screen>
      </ThemeProvider>,
    );
    // Its FormField: from its label at 1,450, 140 high with its hint, until a held line grows it.
    let frameHeight = 140;
    expect(fieldView).toBeTruthy();
    Object.assign(fieldView ?? {}, {
      measureLayout: (_to: unknown, done: (x: number, y: number, w: number, h: number) => void) =>
        done(0, 1450, 300, frameHeight),
    });
    const [view] = rootChildren();
    if (!view) {
      throw new Error("expected the scroll view");
    }
    await act(async () =>
      callProp(scroller() ?? view, "onLayout", { nativeEvent: { layout: { height: 700 } } }),
    );
    // The field gains focus with its frame, then the 336 point keyboard opens: 364 of room.
    await act(async () => showInField());
    await openKeyboard(listeners);
    // 1,450 + 140 + 16 - 364 = 1,242 (the input alone would be 1,500 + 48 + 16 - 364 = 1,200).
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 1242, animated: false });
    await act(async () =>
      callProp(scroller() ?? view, "onScroll", { nativeEvent: { contentOffset: { y: 1242 } } }),
    );
    // The held line appears under the box while typing: the frame is 180 high and the content
    // grows, so 1,450 + 180 + 16 - 364 = 1,282.
    frameHeight = 180;
    await act(async () => callProp(scroller() ?? view, "onContentSizeChange", 300, 2000));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 1282, animated: false });
    // A frame taller than the room (400 + 16 > 364) shows the box instead: 1,200.
    await act(async () =>
      callProp(scroller() ?? view, "onScroll", { nativeEvent: { contentOffset: { y: 0 } } }),
    );
    frameHeight = 400;
    await act(async () => callProp(scroller() ?? view, "onContentSizeChange", 300, 2100));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 1200, animated: false });
    // A field with no frame: the text input alone, from 0 again.
    frameHeight = 140;
    await act(async () =>
      callProp(scroller() ?? view, "onScroll", { nativeEvent: { contentOffset: { y: 0 } } }),
    );
    await act(async () => showAlone());
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 1200, animated: false });
    jest.restoreAllMocks();
  });

  it("a frame marked keepEnd that is taller than the room brings its end up, not the box alone (Send feedback review)", async () => {
    const listeners = keyboardListeners();
    // The message box: 1,100 down, 116 high.
    focusFieldAt(1100, 116);
    const scrollTo = jest.fn();
    let show = notYet;
    // The message down to Send, from 1,000 and 400 high (a failed send's alert showing).
    const reach = createRef<ViewInstance>();
    await render(
      <ThemeProvider scheme="light">
        <Screen
          testID="s"
          keyboardAware
          scrollRef={(node) => {
            if (node) {
              Object.assign(node, { scrollTo, getInnerViewRef: () => ({}) });
            }
          }}
        >
          <View ref={reach} />
          <FieldFrame.Provider value={{ view: reach, keepEnd: true }}>
            <Probe
              onReady={(ready) => {
                show = ready;
              }}
            />
          </FieldFrame.Provider>
        </Screen>
      </ThemeProvider>,
    );
    Object.assign(reach.current ?? {}, {
      measureLayout: (_to: unknown, done: (x: number, y: number, w: number, h: number) => void) =>
        done(0, 1000, 300, 400),
    });
    const [view] = rootChildren();
    if (!view) {
      throw new Error("expected the scroll view");
    }
    await act(async () =>
      callProp(scroller() ?? view, "onLayout", { nativeEvent: { layout: { height: 700 } } }),
    );
    await act(async () => show());
    await openKeyboard(listeners);
    // 364 of room; 400 + 16 does not fit. Its end: 1,000 + 400 + 16 - 364 = 1,052, which keeps the
    // box (1,100 to 1,216) in view. The box alone would be 1,100 + 116 + 16 - 364 = 868.
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 1052, animated: false });
    jest.restoreAllMocks();
  });

  it("the page behind a sheet neither pads nor scrolls for a field typed in the sheet (S22 review)", async () => {
    // Budget, Pay and Self Assessment open their forms in a Modal the tab page renders itself.
    const listeners = keyboardListeners();
    focusFieldAt(900, 56);
    const scrolledBehind = jest.fn();
    const page = (open: boolean) => (
      <BottomTabBarHeightContext.Provider value={98}>
        <ThemeProvider scheme="light">
          <Screen
            testID="page"
            edges={["right", "left"]}
            scrollRef={(node) => {
              if (node) {
                Object.assign(node, {
                  scrollTo: scrolledBehind,
                  getInnerViewRef: () => ({ name: "page content" }),
                });
              }
            }}
          >
            <Text>Page</Text>
            <Modal visible={open} presentationStyle="pageSheet">
              {open ? (
                <Screen testID="sheet" keyboardAware sheet edges={["right", "left"]}>
                  <Text>Sheet</Text>
                </Screen>
              ) : null}
            </Modal>
          </Screen>
        </ThemeProvider>
      </BottomTabBarHeightContext.Provider>
    );
    const view = await render(page(true));
    const padding = (index: number) =>
      flat(scrollViews()[index]?.props.contentContainerStyle).paddingBottom;
    await openKeyboard(listeners);
    expect(scrollViews()).toHaveLength(2);
    // The page behind: no room, no scroll.
    expect(padding(0)).toBeUndefined();
    expect(scrolledBehind).not.toHaveBeenCalled();
    // The sheet is its own window over the tab bar: the whole keyboard, 20 + 336 = 356.
    expect(padding(1)).toBe(356);
    // Once the sheet closes, the page makes room again: 20 + 336 - 98 = 258.
    await view.rerender(page(false));
    expect(padding(0)).toBe(258);
    jest.restoreAllMocks();
  });

  it("pads every safe-area edge unless told otherwise", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Screen testID="all">
          <Text>A</Text>
        </Screen>
      </ThemeProvider>,
    );
    expect(screen.getByTestId("all").props.edges).toEqual({
      top: "additive",
      right: "additive",
      bottom: "additive",
      left: "additive",
    });
    await render(
      <ThemeProvider scheme="light">
        <Screen testID="header" edges={["bottom"]}>
          <Text>B</Text>
        </Screen>
      </ThemeProvider>,
    );
    expect(screen.getByTestId("header").props.edges).toMatchObject({
      top: "off",
      bottom: "additive",
    });
  });

  describe("a full-screen sheet (S13 device check: content scrolled behind the status bar)", () => {
    afterEach(() => jest.restoreAllMocks());

    it("on Android the top is the status bar's height on the canvas, not the safe area's", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      jest.replaceProperty(StatusBar, "currentHeight", 24);
      await sheet();
      const page = screen.getByTestId("s");
      expect(page.props.edges).toMatchObject({ top: "off", bottom: "additive" });
      expect(flat(page.props.style)).toMatchObject({
        paddingTop: 24,
        backgroundColor: dark.colors["surface.canvas"],
      });
    });

    it("on iOS the page sheet keeps the safe area's top", async () => {
      jest.replaceProperty(Platform, "OS", "ios");
      await sheet();
      const page = screen.getByTestId("s");
      expect(page.props.edges).toMatchObject({ top: "additive" });
      expect(flat(page.props.style).paddingTop).toBeUndefined();
    });
  });

  it.each(Object.entries(screenStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<Screen {...props} />);
  });

  it("pull to refresh: the control spins until the refresh settles, then stops, even on failure", async () => {
    let settle: (ok: boolean) => void = () => {};
    const onRefresh = jest.fn(
      () =>
        new Promise<void>((resolve, reject) => {
          settle = (ok) => (ok ? resolve() : reject(new Error("refused")));
        }),
    );
    await render(
      <ThemeProvider scheme="light">
        <Screen testID="s" onRefresh={onRefresh}>
          <Text>Body</Text>
        </Screen>
      </ThemeProvider>,
    );
    expect(refreshControl()?.refreshing).toBe(false);
    await act(async () => {
      void refreshControl()?.onRefresh();
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(refreshControl()?.refreshing).toBe(true);
    // The content stays while it refreshes.
    expect(screen.getByText("Body")).toBeOnTheScreen();
    await act(async () => settle(false));
    expect(refreshControl()?.refreshing).toBe(false);
    expect(screen.getByText("Body")).toBeOnTheScreen();
  });

  it("no refresh control unless asked for", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Screen testID="s">
          <Text>Body</Text>
        </Screen>
      </ThemeProvider>,
    );
    expect(refreshControl()).toBeUndefined();
  });

  it("renders overlay outside the scroll view in an absolute container without top safe-area padding", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Screen
          testID="s"
          edges={["top", "right", "bottom", "left"]}
          overlay={<Text testID="floating">Saved</Text>}
        >
          <Text>Body</Text>
        </Screen>
      </ThemeProvider>,
    );
    const tree = screen.toJSON();
    expect(tree?.children).toHaveLength(2);
    expect(asElement(tree?.children[0])?.type).toBe("RCTScrollView");
    const overlay = screen.getByTestId("s-overlay");
    expect(flat(overlay.props.style)).toMatchObject({
      position: "absolute",
      bottom: 0,
      left: 0,
      right: 0,
    });
    expect(overlay.props.edges).toEqual({
      top: "off",
      right: "additive",
      bottom: "additive",
      left: "additive",
    });
    expect(overlay.props.pointerEvents).toBe("box-none");
    expect(screen.getByTestId("floating")).toBeOnTheScreen();
  });

  it("a saved message sits above the quick actions plus, and the page scrolls clear of both; a sheet's stays at its foot", async () => {
    await render(
      <ThemeProvider scheme="light">
        <QuickActionsRoomContext.Provider value={72}>
          <Screen testID="s" overlay={<Text>Saved</Text>}>
            <Text>Page</Text>
          </Screen>
          <Screen testID="sheet" sheet overlay={<Text>Saved</Text>}>
            <Text>Sheet</Text>
          </Screen>
        </QuickActionsRoomContext.Provider>
      </ThemeProvider>,
    );
    expect(flat(screen.getByTestId("s-overlay").props.style).bottom).toBe(72);
    expect(screen.getByTestId("s-overlay").props.edges.bottom).toBe("off");
    expect(flat(screen.getByTestId("sheet-overlay").props.style).bottom).toBe(0);
    await fireEvent(screen.getByTestId("s-overlay"), "layout", {
      nativeEvent: { layout: { x: 0, y: 528, width: 390, height: 64 } },
    });
    // page.top.sm (20) + the plus's 72 + the message's 64 = 156.
    expect(flat(scrollViews()[0]?.props.contentContainerStyle).paddingBottom).toBe(156);
  });

  describe("a message drawn in the page", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("floats over the page when it will go by itself, and leaves no room behind", async () => {
      await render(pageSaying("Saved"));
      expect(within(screen.getByTestId("s-overlay")).getByTestId("toast")).toBeOnTheScreen();
      expect(screen.getAllByText("Saved")).toHaveLength(1);
      await act(() => jest.advanceTimersByTimeAsync(TOAST_MS));
      expect(screen.queryByTestId("s-overlay")).toBeNull();
      expect(screen.queryByTestId("toast")).toBeNull();
    });

    it("sits in the page while a screen reader is on, known before the first one is drawn", async () => {
      const reader = jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
      const drawn = await render(pageSaying(null));
      // Asked again as the message is drawn, the phone has not answered yet.
      reader.mockReturnValue(new Promise(() => {}));
      await drawn.rerender(pageSaying("Saved"));
      expect(screen.queryByTestId("s-overlay")).toBeNull();
      expect(screen.getByTestId("toast")).toBeOnTheScreen();
      await drawn.unmount();
      // The last answer is kept, so the next test starts from the usual one.
      reader.mockResolvedValue(false);
      await render(pageSaying(null));
    });

    it("sits in the page when it stays", async () => {
      await render(pageSaying("Changed on the website.", "notice"));
      expect(screen.queryByTestId("s-overlay")).toBeNull();
      expect(screen.getByTestId("toast")).toBeOnTheScreen();
    });

    it("gives the page's own overlay back when it goes", async () => {
      await render(pageSaying("Saved", "done", <Text>Own</Text>));
      expect(screen.queryByText("Own")).toBeNull();
      await act(() => jest.advanceTimersByTimeAsync(TOAST_MS));
      expect(screen.getByText("Own")).toBeOnTheScreen();
    });

    it("goes with what drew it", async () => {
      const drawn = await render(pageSaying("Saved"));
      await drawn.rerender(
        <ThemeProvider scheme="light">
          <Screen testID="s">
            <Text>Page</Text>
          </Screen>
        </ThemeProvider>,
      );
      expect(screen.queryByTestId("s-overlay")).toBeNull();
    });
  });

  it("pads scroll content bottom by the measured overlay height while shown and restores it when gone", async () => {
    const view = await render(
      <ThemeProvider scheme="light">
        <Screen testID="s" overlay={<Text testID="floating">Saved</Text>}>
          <Text>Body</Text>
        </Screen>
      </ThemeProvider>,
    );
    const scroller = () => rootChildren()[0];
    expect(flat(scroller()?.props.contentContainerStyle).paddingBottom).toBeUndefined();

    // page.top.sm (20) + measured overlay height (64) = 84.
    await fireEvent(screen.getByTestId("s-overlay"), "layout", {
      nativeEvent: { layout: { x: 0, y: 600, width: 390, height: 64 } },
    });
    expect(flat(scroller()?.props.contentContainerStyle).paddingBottom).toBe(84);

    // Overlay grows (e.g. 200% text): 20 + 88 = 108.
    await fireEvent(screen.getByTestId("s-overlay"), "layout", {
      nativeEvent: { layout: { x: 0, y: 576, width: 390, height: 88 } },
    });
    expect(flat(scroller()?.props.contentContainerStyle).paddingBottom).toBe(108);

    await view.rerender(
      <ThemeProvider scheme="light">
        <Screen testID="s" overlay={null}>
          <Text>Body</Text>
        </Screen>
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("s-overlay")).toBeNull();
    expect(flat(scroller()?.props.contentContainerStyle).paddingBottom).toBeUndefined();
  });

  it("adds overlay height on top of keyboard room when keyboardAware is also set", async () => {
    const listeners = new Map<string, (e: unknown) => void>();
    jest.spyOn(Keyboard, "addListener").mockImplementation((name, fn) => {
      listeners.set(name, fn as (e: unknown) => void);
      return { remove: jest.fn() };
    });
    const view = await render(
      <ThemeProvider scheme="light">
        <Screen testID="s" keyboardAware overlay={<Text testID="floating">Saved</Text>}>
          <Text>Form</Text>
        </Screen>
      </ThemeProvider>,
    );
    const scroller = () => rootChildren()[0];
    const show = listeners.get("keyboardWillShow") ?? listeners.get("keyboardDidShow");
    await act(async () => show?.({ endCoordinates: { height: 336, screenY: 500 } }));
    await fireEvent(screen.getByTestId("s-overlay"), "layout", {
      nativeEvent: { layout: { x: 0, y: 600, width: 390, height: 64 } },
    });
    // Over the keyboard, not behind it.
    expect(flat(screen.getByTestId("s-overlay").props.style).bottom).toBe(336);
    // 20 + 336 + 64 = 420.
    expect(flat(scroller()?.props.contentContainerStyle).paddingBottom).toBe(420);

    await view.rerender(
      <ThemeProvider scheme="light">
        <Screen testID="s" keyboardAware overlay={null}>
          <Text>Form</Text>
        </Screen>
      </ThemeProvider>,
    );
    // Overlay gone while keyboard remains open: 20 + 336 = 356.
    expect(flat(scroller()?.props.contentContainerStyle).paddingBottom).toBe(356);
    jest.restoreAllMocks();
  });

  it("scrollToTop resets scrollY, stops following, and prevents contentSizeChange from scrolling back down", async () => {
    jest.useFakeTimers();
    const listeners = new Map<string, (e: unknown) => void>();
    jest.spyOn(Keyboard, "addListener").mockImplementation((name, fn) => {
      listeners.set(name, fn as (e: unknown) => void);
      return { remove: jest.fn() };
    });
    const focused = {
      measureLayout: (_to: unknown, done: (x: number, y: number, w: number, h: number) => void) =>
        done(0, 150, 300, 56),
    };
    jest.spyOn(TextInput.State, "currentlyFocusedInput").mockReturnValue(focused as never);
    jest.spyOn(TextInput.State, "blurTextInput").mockImplementation(() => {});
    const scrollTo = jest.fn();
    const scrollRef = { current: null as unknown };
    const handleRef = { current: null as ScreenHandle | null };
    await render(
      <ThemeProvider scheme="light">
        <Screen testID="s" keyboardAware ref={handleRef as never} scrollRef={scrollRef as never}>
          <Text>Form</Text>
        </Screen>
      </ThemeProvider>,
    );
    const scroller = scrollRef.current as Record<string, unknown>;
    scroller.getInnerViewRef = () => ({});
    scroller.scrollTo = scrollTo;
    const [view] = rootChildren();
    if (!view) {
      throw new Error("expected the scroll view");
    }
    await act(async () => callProp(view, "onLayout", { nativeEvent: { layout: { height: 700 } } }));
    const show = listeners.get("keyboardWillShow") ?? listeners.get("keyboardDidShow");
    await act(async () => show?.({ endCoordinates: { height: 330, screenY: 500 } }));
    await act(async () =>
      callProp(view, "onScroll", {
        nativeEvent: { contentOffset: { y: 300 } },
      }),
    );
    scrollTo.mockClear();

    await act(async () => handleRef.current?.scrollToTop());
    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });

    const [opened] = rootChildren();
    if (!opened) {
      throw new Error("expected the opened scroll view");
    }
    await act(async () => callProp(opened, "onContentSizeChange", 400, 1130));
    await act(async () => jest.advanceTimersByTime(400));

    const callsAboveZero = scrollTo.mock.calls.filter(
      ([arg]: [{ y: number }]) => typeof arg?.y === "number" && arg.y > 0,
    );
    expect(callsAboveZero).toEqual([]);
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("scrollToTop blurs the currently focused input when one is focused", async () => {
    const focused = { tag: 42 };
    const currentSpy = jest
      .spyOn(TextInput.State, "currentlyFocusedInput")
      .mockReturnValue(focused as never);
    const blurSpy = jest.spyOn(TextInput.State, "blurTextInput").mockImplementation(() => {});
    const scrollRef = { current: null as unknown };
    const handleRef = { current: null as ScreenHandle | null };
    await render(
      <ThemeProvider scheme="light">
        <Screen testID="s" keyboardAware ref={handleRef as never} scrollRef={scrollRef as never}>
          <Text>Form</Text>
        </Screen>
      </ThemeProvider>,
    );
    const scroller = scrollRef.current as Record<string, unknown>;
    scroller.scrollTo = jest.fn();

    await act(async () => handleRef.current?.scrollToTop());
    expect(blurSpy).toHaveBeenCalledWith(focused);

    blurSpy.mockClear();
    currentSpy.mockReturnValue(null as never);
    await act(async () => handleRef.current?.scrollToTop());
    expect(blurSpy).not.toHaveBeenCalled();
    jest.restoreAllMocks();
  });

  it("holds a header above the scroll view, outside it, in the gutter", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Screen testID="s" header={<Text>Held</Text>}>
          <Text>Scrolls</Text>
        </Screen>
      </ThemeProvider>,
    );
    const [held, scroller] = rootChildren();
    expect(held?.props.testID).toBe("s-header");
    expect(scroller?.type).toBe("RCTScrollView");
    expect(flat(held?.props.style).paddingHorizontal).toBeGreaterThan(0);
    expect(screen.getByText("Held")).toBeOnTheScreen();
  });

  it("adds the page's top space once under a header, not again in the scrolling content", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Screen testID="s" header={<Text>Held</Text>}>
          <Text>Scrolls</Text>
        </Screen>
      </ThemeProvider>,
    );
    const [held, scroller] = rootChildren();
    expect(flat(held?.props.style).paddingTop).toBe(spacing["page.top.sm"]);
    expect(flat(scroller?.props.contentContainerStyle).paddingTop).toBe(spacing["density.gap"]);
  });

  it("draws no header without one", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Screen testID="s">
          <Text>Scrolls</Text>
        </Screen>
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("s-header")).toBeNull();
  });

  it("stickyHeader stays mounted in place when stickyHeaderPinned flips", async () => {
    let mounts = 0;
    let unmounts = 0;
    const onMount = () => {
      mounts += 1;
    };
    const onUnmount = () => {
      unmounts += 1;
    };
    const page = (pinned: boolean) => (
      <ThemeProvider scheme="light">
        <Screen
          testID="s"
          stickyHeader={<StickyProbe onMount={onMount} onUnmount={onUnmount} />}
          stickyHeaderPinned={pinned}
        >
          <Text>Scrolls</Text>
        </Screen>
      </ThemeProvider>
    );
    const view = await render(page(false));
    const node = screen.getByTestId("sticky-probe");
    expect(mounts).toBe(1);
    expect(unmounts).toBe(0);
    expect(screen.queryByTestId("s-sticky-header")).toBeNull();

    await view.rerender(page(true));
    expect(screen.getByTestId("s-sticky-header")).toBeOnTheScreen();
    expect(screen.getByTestId("sticky-probe")).toBe(node);
    expect(mounts).toBe(1);
    expect(unmounts).toBe(0);

    await view.rerender(page(false));
    expect(screen.queryByTestId("s-sticky-header")).toBeNull();
    expect(screen.getByTestId("sticky-probe")).toBe(node);
    expect(mounts).toBe(1);
    expect(unmounts).toBe(0);
  });

  describe("the sticky slot commits where it is drawn (S18 review)", () => {
    // On the phone the slot moves on the native driver: React hears nothing of `scrollValue`, which
    // stays at 0 here as it does in React's tree there. Like React Native's own
    // ScrollViewStickyHeader, the slot commits the stuck offset once scrolling settles, or React's
    // committed tree still holds the pinned outcome where it sat unscrolled.
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("pinned, a drag starting on it reaches the scroll view", async () => {
      await drawSlot();
      expect(committedY()).toBe(0);
      // Laid out at 0 under the page's top space, it sticks from 0: scrolled to 300 it is drawn 300
      // below where it was laid out.
      await scrollPageTo(300);
      expect(committedY()).toBe(300);
      // Pulled down past the top (pull to refresh), it is not stuck: no offset.
      await scrollPageTo(-40);
      expect(committedY()).toBe(0);
    });

    it("unpinned it scrolls with the page: no offset is committed", async () => {
      const { draw } = await drawSlot();
      await scrollPageTo(300);
      await draw(false);
      await scrollPageTo(500);
      expect(committedY()).toBeUndefined();
    });

    it("scroll events 30 ms apart (Android's are about 16) commit nothing until 64 ms pass with none", async () => {
      await drawSlot();
      for (const y of [100, 200, 300, 400]) {
        await scrollEvent(y);
        await act(async () => jest.advanceTimersByTime(30));
      }
      expect(committedY()).toBe(0);
      await act(async () => jest.advanceTimersByTime(33));
      expect(committedY()).toBe(0);
      await act(async () => jest.advanceTimersByTime(1));
      expect(committedY()).toBe(400);
    });

    it("pinned again, it commits the page's offset now, not the one from before it was unpinned", async () => {
      const { draw } = await drawSlot();
      await scrollPageTo(300);
      expect(committedY()).toBe(300);
      await draw(false);
      await scrollPageTo(500);
      await draw(true);
      expect(committedY()).toBe(500);
    });

    it("laid out somewhere else, it commits the offset from its new stuck place at once", async () => {
      await drawSlot();
      await scrollPageTo(500);
      expect(committedY()).toBe(500);
      const node = hostElements().find((element) => element.props.nativeID === "slot");
      await act(async () => callProp(node, "onLayout", { nativeEvent: { layout: { y: 100 } } }));
      // Laid out 100 down, it sticks with the page's top space above it.
      expect(committedY()).toBe(500 - (100 - spacing["page.top.sm"]));
    });

    it("scrollToTop tells it the page is back at the top", async () => {
      const handle = { current: null as ScreenHandle | null };
      await drawSlot(handle);
      await scrollPageTo(300);
      expect(committedY()).toBe(300);
      await act(async () => handle.current?.scrollToTop());
      await act(async () => jest.advanceTimersByTime(100));
      expect(committedY()).toBe(0);
    });

    it("unmounted, it leaves no commit waiting", async () => {
      const { view } = await drawSlot();
      const set = jest.spyOn(globalThis, "setTimeout");
      const clear = jest.spyOn(globalThis, "clearTimeout");
      try {
        await scrollEvent(300);
        expect(set).toHaveBeenCalledTimes(1);
        const waiting = set.mock.results[0]?.value;
        expect(clear).not.toHaveBeenCalledWith(waiting);
        await view.unmount();
        expect(clear).toHaveBeenCalledWith(waiting);
      } finally {
        set.mockRestore();
        clear.mockRestore();
      }
    });
  });

  it("the sticky header's layout box is the same size pinned or not, so nothing below it moves", async () => {
    const LAYOUT = [
      "margin",
      "marginTop",
      "marginBottom",
      "marginHorizontal",
      "marginVertical",
      "padding",
      "paddingTop",
      "paddingBottom",
      "paddingHorizontal",
      "paddingVertical",
      "borderWidth",
      "borderTopWidth",
      "borderBottomWidth",
    ] as const;
    const box = () => {
      let node = screen.getByTestId("sticky-text").parent;
      // The first host view around the header's content is the wrapper Screen draws.
      while (node && node.type !== "View") {
        node = node.parent;
      }
      if (!node) {
        throw new Error("expected the sticky header's wrapper");
      }
      const style = flat(node.props.style);
      return Object.fromEntries(LAYOUT.map((key) => [key, style[key]]));
    };
    const view = await render(stickyPage(false));
    const unpinned = box();
    await view.rerender(stickyPage(true));
    expect(box()).toEqual(unpinned);
  });

  it("a focused field partly under the pinned header scrolls to just below it, only while pinned", async () => {
    const listeners = keyboardListeners();
    const inner = { name: "content" };
    // Scrolled to 1,000; the field at 1,050 is inside 1,000 to 1,370 but under the pinned header.
    focusFieldAt(1050, 56);
    const scrollTo = jest.fn();
    const page = (pinned: boolean) => (
      <ThemeProvider scheme="light">
        <Screen
          testID="s"
          keyboardAware
          scrollRef={(node) => {
            if (node) {
              Object.assign(node, { scrollTo, getInnerViewRef: () => inner });
            }
          }}
          stickyHeader={<Text>Held</Text>}
          stickyHeaderPinned={pinned}
        >
          <Text>Form</Text>
        </Screen>
      </ThemeProvider>
    );
    const view = await render(page(true));
    const scroll = scrollViews()[0];
    if (!scroll) {
      throw new Error("expected the scroll view");
    }
    await act(async () =>
      callProp(scroll, "onLayout", { nativeEvent: { layout: { height: 700 } } }),
    );
    await act(async () =>
      callProp(scroll, "onScroll", { nativeEvent: { contentOffset: { y: 1000 } } }),
    );
    await fireEvent(screen.getByTestId("s-sticky-header"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 120 } },
    });
    await openKeyboard(listeners);
    // Stuck, the header covers the page's top space, its 120 and the gap below its rule.
    const covered = spacing["page.top.sm"] + 120 + spacing["density.gap"];
    expect(scrollTo).toHaveBeenLastCalledWith({
      y: 1050 - spacing["density.gap"] - covered,
      animated: false,
    });

    // Not pinned, it scrolls away with the page: the field is in view as it is.
    const hide = listeners.get("keyboardWillHide") ?? listeners.get("keyboardDidHide");
    await act(async () => hide?.({}));
    await view.rerender(page(false));
    await act(async () =>
      callProp(scroll, "onScroll", { nativeEvent: { contentOffset: { y: 1000 } } }),
    );
    scrollTo.mockClear();
    await openKeyboard(listeners);
    expect(scrollTo).not.toHaveBeenCalled();
    jest.restoreAllMocks();
  });

  describe("a detail pane (ScreenPane, tablet plan, piece 3: Settings)", () => {
    afterEach(() => jest.restoreAllMocks());

    const INSETS = { top: 0, right: 0, bottom: 34, left: 0 };

    /** A wide page of panes, 1376 wide, with a page in its detail pane. */
    const panes = (pane: ReactNode) => (
      <SafeAreaInsetsContext.Provider value={INSETS}>
        <QuickActionsRoomContext.Provider value={72}>
          {onRoute(
            <Screen testID="page" edges={["right", "bottom", "left"]} column="wide" fillWhenWide>
              <ScreenPane>{pane}</ScreenPane>
            </Screen>,
          )}
        </QuickActionsRoomContext.Provider>
      </SafeAreaInsetsContext.Provider>
    );

    it("the wide page fills and does not scroll; under 840 it scrolls as any other page", async () => {
      await render(panes(null));
      await layOutPage(1376);
      expect(scrollViews()).toHaveLength(0);
      await layOutPage(839);
      expect(scrollViews()).toHaveLength(1);
    });

    it("pads no safe-area edge, keeps the plus's room and makes room for the keyboard over the page's bottom", async () => {
      const listeners = keyboardListeners();
      await render(
        panes(
          <Screen testID="s" edges={["right", "bottom", "left"]}>
            <Text>Pane</Text>
          </Screen>,
        ),
      );
      await layOutPage(1376);
      expect(screen.getByTestId("s")).toHaveProp("edges", {
        top: "off",
        right: "off",
        bottom: "off",
        left: "off",
      });
      // A sheet opened from the pane is its own page, with its own edges.
      await screen.rerender(
        panes(
          <Screen testID="s" edges={["right", "bottom", "left"]}>
            <Text>Pane</Text>
            <Screen testID="sheet" sheet edges={["right", "bottom", "left"]}>
              <Text>Sheet</Text>
            </Screen>
          </Screen>,
        ),
      );
      expectBottomEdge("additive", "sheet");
      await screen.rerender(
        panes(
          <Screen testID="s" edges={["right", "bottom", "left"]}>
            <Text>Pane</Text>
          </Screen>,
        ),
      );
      // The page's own scroll is gone: the pane's is the only one.
      expect(scrollViews()).toHaveLength(1);
      // page.top.sm (20) plus the plus's 72.
      expect(paneBottom()).toBe(92);
      await openKeyboard(listeners);
      // The page pads the 34 point bottom safe area under the pane: 336 - 34 = 302 of keyboard
      // over it, so 20 + 302 + 72 = 394.
      expect(paneBottom()).toBe(394);
    });

    it("a sheet drawn beside the pane's Screen, not inside it, is not a pane: it keeps its edges and title", async () => {
      setScrollingTitle("tools-1", "Settings");
      await render(
        panes(
          <>
            <Screen testID="s" edges={["right", "bottom", "left"]}>
              <Text>Pane</Text>
            </Screen>
            <Screen testID="sheet" sheet edges={["right", "bottom", "left"]}>
              <Text>Sheet</Text>
            </Screen>
          </>,
        ),
      );
      await layOutPage(1376);
      expect(screen.getByTestId("s")).toHaveProp("edges", {
        top: "off",
        right: "off",
        bottom: "off",
        left: "off",
      });
      expect(screen.getByTestId("sheet")).not.toHaveProp("edges", {
        top: "off",
        right: "off",
        bottom: "off",
        left: "off",
      });
      expectBottomEdge("additive", "sheet");
      // The page's title, and the sheet's own; the pane draws none.
      expect(screen.getAllByTestId("page-title")).toHaveLength(2);
      await act(async () => setScrollingTitle("tools-1", null));
    });

    it("a low field in the pane scrolls above the keyboard", async () => {
      const listeners = keyboardListeners();
      focusFieldAt(900, 56);
      const scrollTo = jest.fn();
      await render(
        panes(
          <Screen
            testID="s"
            scrollRef={(node) => {
              if (node) {
                Object.assign(node, {
                  scrollTo,
                  getInnerViewRef: () => ({ name: "pane content" }),
                });
              }
            }}
          >
            <Text>Pane</Text>
          </Screen>,
        ),
      );
      await layOutPage(1376);
      expect(scrollViews()).toHaveLength(1);
      await act(async () => {
        callProp(scrollViews()[0], "onLayout", { nativeEvent: { layout: { height: 700 } } });
      });
      await openKeyboard(listeners);
      // The field's end (956) clears the keyboard's 302 over a 700 high pane, with the 16 gap:
      // 956 + 16 - (700 - 302) = 574.
      expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ y: 574 }));
    });

    it("never goes wide, never takes its route's column, and draws no title of its own", async () => {
      setScrollingTitle("tools-1", "Settings");
      const view = await render(
        panes(
          <Screen testID="s">
            <LayoutProbe />
          </Screen>,
        ),
      );
      await layOutPage(1376);
      await layOut(1000);
      // 1000 wide in one column of 720; the route keeps the page's wide side, 88.
      expect(layoutProbe()).toBe("false 1 720 88");
      // The page draws the title once, above its panes.
      expect(screen.getAllByTestId("page-title")).toHaveLength(1);
      const { result } = await renderHook(() => useRouteWideSide("tools-1"));
      await view.rerender(panes(null));
      expect(result.current).toBe(88);
      await act(async () => setScrollingTitle("tools-1", null));
    });
  });

  it("a page with no header starts under a resized iPad window's own buttons; one under a header, or a sheet, does not", async () => {
    await drawWithEdges();
    expect(screen.getByTestId("page").props.cornerAdaptation).toBe("vertical");
    await screen.unmount();
    await drawWithEdges(["bottom"]);
    expect(screen.getByTestId("page").props.cornerAdaptation).toBeUndefined();
    await screen.unmount();
    await drawWithEdges(undefined, true);
    expect(screen.getByTestId("page").props.cornerAdaptation).toBeUndefined();
  });
});

it.each([
  ["a press on the page is kept clear of the message that answers it", false, 1],
  ["a press in a sheet over the page moves nothing on the page", true, 0],
])("%s", async (_name, inSheet, times) => {
  const scrollRef = createRef<ScrollViewInstance>();
  const page = (overlay: ReactNode) => (
    <ThemeProvider scheme="light">
      <Screen testID="s" scrollRef={scrollRef} overlay={overlay}>
        <Text>Page</Text>
      </Screen>
    </ThemeProvider>
  );
  const drawn = await render(page(null));
  const measured = jest.fn();
  Object.assign(scrollRef.current ?? {}, { measureInWindow: measured });
  const close = inSheet ? sheetUp({ close: undefined }) : undefined;
  await act(async () =>
    callProp(view(), "onTouchStart", { nativeEvent: { pageY: 600, touches: [{}] } }),
  );
  close?.();
  await drawn.rerender(page(<Text>Saved</Text>));
  await fireEvent(screen.getByTestId("s-overlay"), "layout", {
    nativeEvent: { layout: { x: 0, y: 600, width: 390, height: 64 } },
  });
  expect(measured).toHaveBeenCalledTimes(times);
});

describe("a line that answers a press", () => {
  const TOP = 100;
  const VIEWPORT = 600;
  const measured = {
    getInnerViewRef: () => ({}),
    measureInWindow: (done: (x: number, y: number) => void) => done(0, TOP),
  };
  /** A page 100 down the window and 600 high, pressed at `press`, then scrolled to `scrolled`. */
  const showLine = async ({
    lineY,
    press,
    drags = [],
    inSheet,
    toast = 0,
  }: {
    lineY: number;
    press?: number;
    /** After the press: where each drag started, and how far down the page it left it. */
    drags?: ReadonlyArray<{ from: number; to: number; fingers?: number }>;
    /** After the press: a touch in a sheet it opened. */
    inSheet?: number;
    /** How tall an earlier save's toast still is. */
    toast?: number;
  }) => {
    let show = notYet;
    const scrollTo = jest.fn((_to: { y: number }) => {});
    const scrollRef = createRef<ScrollViewInstance>();
    await render(
      <ThemeProvider scheme="light">
        <Screen testID="s" scrollRef={scrollRef} overlay={toast ? <Text>Saved</Text> : null}>
          <LineProbe
            lineY={() => lineY}
            onReady={(showInPage) => {
              show = showInPage;
            }}
          />
        </Screen>
      </ThemeProvider>,
    );
    Object.assign(scrollRef.current ?? {}, {
      ...measured,
      scrollTo,
    });
    const page = view();
    await act(async () =>
      callProp(page, "onLayout", { nativeEvent: { layout: { height: VIEWPORT } } }),
    );
    if (toast) {
      await fireEvent(screen.getByTestId("s-overlay"), "layout", {
        nativeEvent: { layout: { height: toast } },
      });
    }
    const touch = (pageY: number, touches = [{}]) =>
      act(async () => callProp(view(), "onTouchStart", { nativeEvent: { pageY, touches } }));
    if (press !== undefined) {
      await touch(press);
    }
    for (const { from, to, fingers = 1 } of drags) {
      for (let finger = 1; finger <= fingers; finger += 1) {
        await touch(
          from,
          Array.from({ length: finger }, () => ({})),
        );
      }
      await act(async () => {
        callProp(view(), "onScrollBeginDrag");
        callProp(view(), "onScroll", { nativeEvent: { contentOffset: { y: to } } });
      });
    }
    if (inSheet !== undefined) {
      const close = sheetUp({ close: undefined });
      await touch(inSheet);
      close();
    }
    await act(async () => show());
    return scrollTo.mock.calls[0]?.[0];
  };

  it("below the bottom of the page scrolls just far enough to show whole", async () => {
    const to = await showLine({ lineY: 800, press: 650 });
    expect(to?.y).toBeGreaterThanOrEqual(800 + 40 - VIEWPORT);
    expect(to?.y).toBeLessThan(800 + 40 - VIEWPORT + 48);
  });

  it("already in view moves nothing", async () => {
    expect(await showLine({ lineY: 300, press: 350 })).toBeUndefined();
  });

  it("clears an earlier save's toast", async () => {
    // In view of the page, but behind the toast.
    const to = await showLine({ lineY: 540, press: 350, toast: 66 });
    expect(to?.y).toBeGreaterThanOrEqual(540 + 40 - (VIEWPORT - 66));
  });

  it("moves nothing once what was pressed has been scrolled away, however many drags it took", async () => {
    const drags = [
      { from: 600, to: 900 },
      // Short, so where this drag began is still on screen.
      { from: 500, to: 1100 },
    ];
    expect(await showLine({ lineY: 2600, press: 650, drags })).toBeUndefined();
  });

  it("is shown with a screen reader on, whose activation leaves an older press behind", async () => {
    const reader = jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
    const drags = [{ from: 600, to: 1500 }];
    const to = await showLine({ lineY: 2600, press: 650, drags });
    expect(to?.y).toBeGreaterThanOrEqual(2600 + 40 - VIEWPORT);
    reader.mockResolvedValue(false);
    await render(pageSaying(null));
  });

  it("a two-finger drag is not a press either", async () => {
    const drags = [
      { from: 600, to: 900 },
      { from: 500, to: 1100, fingers: 2 },
    ];
    expect(await showLine({ lineY: 2600, press: 650, drags })).toBeUndefined();
  });

  it("is shown when the page was only ever dragged, from a screen reader's activation", async () => {
    expect(await showLine({ lineY: 2600, drags: [{ from: 600, to: 900 }] })).toBeDefined();
  });

  it("is shown after a short drag that left what was pressed on screen", async () => {
    const drags = [{ from: 300, to: 60 }];
    expect(await showLine({ lineY: 800, press: 650, drags })).toBeDefined();
  });

  it("is shown when what was pressed opened a sheet, wherever the sheet was touched", async () => {
    expect(await showLine({ lineY: 800, press: 650, inSheet: 20 })).toBeDefined();
  });

  it("is shown when no touch came first, as from a screen reader", async () => {
    expect(await showLine({ lineY: 800 })).toBeDefined();
  });

  /** A line in view at 500 that has answered a press, on a page that says where it is scrolled. */
  const answered = async (press: number | null = 450, scrolled = 0) => {
    let show = notYet;
    let focusField = notYet;
    let lineY = scrolled + 500;
    let onPage = true;
    const scrollRef = createRef<ScrollViewInstance>();
    const handle = createRef<ScreenHandle>();
    const tree = (
      <ThemeProvider scheme="light">
        <Screen testID="s" ref={handle} scrollRef={scrollRef}>
          <LineProbe
            lineY={() => (onPage ? lineY : null)}
            onReady={(showInPage) => {
              show = showInPage;
            }}
          />
          <Probe
            onReady={(showField) => {
              focusField = showField;
            }}
          />
        </Screen>
      </ThemeProvider>
    );
    await render(tree);
    const scrollTo = jest.fn(({ y }: { y: number }) => scrolledTo(y));
    Object.assign(scrollRef.current ?? {}, {
      ...measured,
      scrollTo,
    });
    await act(async () =>
      callProp(view(), "onLayout", { nativeEvent: { layout: { height: VIEWPORT } } }),
    );
    await act(async () => scrolledTo(scrolled));
    const touch = () =>
      act(async () =>
        callProp(view(), "onTouchStart", { nativeEvent: { pageY: press, touches: [{}] } }),
      );
    if (press !== null) {
      await touch();
    }
    await act(async () => show());
    expect(scrollTo).not.toHaveBeenCalled();
    return {
      scrollTo,
      touch,
      handle,
      scrolledTo: (y: number) => act(async () => scrolledTo(y)),
      focus: () => act(async () => focusField()),
      takeOff: () => {
        onPage = false;
      },
      grow: (by: number) => {
        lineY += by;
        return act(async () => callProp(view(), "onContentSizeChange", 400, 2000));
      },
    };
  };
  /** The scroll that shows a line whole, with 16 of room under it. */
  const shows = (lineY: number) => ({ y: lineY + 40 + 16 - VIEWPORT, animated: false });

  describe("pushed down once the figures above it are drawn (device look, 24 December 2026)", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("is brought back into view each time the page grows, on a page with no form", async () => {
      const { grow, scrollTo } = await answered();
      await grow(304);
      expect(scrollTo).toHaveBeenLastCalledWith(shows(804));
      await grow(900);
      expect(scrollTo).toHaveBeenLastCalledWith(shows(1704));
    });

    it("is brought back when a screen reader pressed", async () => {
      const { grow, scrollTo } = await answered(null);
      await grow(304);
      expect(scrollTo).toHaveBeenLastCalledWith(shows(804));
    });

    it("moves nothing for a line since taken off the page", async () => {
      const { grow, takeOff, scrollTo } = await answered();
      takeOff();
      await grow(304);
      expect(scrollTo).not.toHaveBeenCalled();
    });

    it("a field that gains focus with no touch wins over it, as the keyboard opens", async () => {
      const { grow, focus, scrollTo } = await answered(null);
      focusFieldAt(20, 56);
      await focus();
      await grow(304);
      expect(scrollTo).not.toHaveBeenCalled();
      jest.restoreAllMocks();
    });

    it("moves nothing once the page has scrolled itself to another place", async () => {
      const { grow, handle, scrollTo } = await answered();
      await act(async () => handle.current?.scrollTo(0));
      scrollTo.mockClear();
      await grow(304);
      expect(scrollTo).not.toHaveBeenCalled();
    });

    it("moves nothing after another touch", async () => {
      const { grow, touch, scrollTo } = await answered();
      await touch();
      await grow(304);
      expect(scrollTo).not.toHaveBeenCalled();
    });

    it("moves nothing after a scroll away with no touch, as a screen reader's", async () => {
      for (const to of [200, 600]) {
        const { grow, scrolledTo, scrollTo } = await answered(450, 400);
        await scrolledTo(to);
        await grow(904);
        expect(scrollTo).not.toHaveBeenCalled();
        await screen.unmount();
      }
    });

    it("moves nothing once the page has scrolled itself to the top", async () => {
      const { grow, handle, scrollTo } = await answered();
      await act(async () => handle.current?.scrollToTop());
      scrollTo.mockClear();
      await grow(304);
      expect(scrollTo).not.toHaveBeenCalled();
    });

    it("follows figures drawn up to a second later, above where the page was scrolled too", async () => {
      const { grow, scrollTo } = await answered(450, 400);
      await act(async () => jest.advanceTimersByTime(1000));
      await grow(304);
      expect(scrollTo).toHaveBeenLastCalledWith(shows(1204));
      // Lines taken away above it: the page goes back up, and still follows from there.
      await grow(-1000);
      expect(scrollTo).toHaveBeenLastCalledWith({ y: 204 - 16, animated: false });
      await grow(1000);
      expect(scrollTo).toHaveBeenLastCalledWith(shows(1204));
    });

    it("moves nothing a second on, as when other data arrives", async () => {
      const { grow, scrollTo } = await answered();
      await act(async () => jest.advanceTimersByTime(1001));
      await grow(304);
      expect(scrollTo).not.toHaveBeenCalled();
    });
  });

  it("a footer is held below the page and lifted by the keyboard, and the field above it still shows", async () => {
    const listeners = keyboardListeners();
    focusFieldAt(600, 56);
    const ref = createRef<ScrollViewInstance>();
    await render(
      <ThemeProvider scheme="light">
        <Screen
          testID="s"
          keyboardAware
          scrollRef={ref}
          footer={<Text>Total</Text>}
          backdrop={<Text>Wash</Text>}
        >
          <Text>Form</Text>
        </Screen>
      </ThemeProvider>,
    );
    const scrollTo = jest.fn();
    Object.assign(ref.current ?? {}, { getInnerViewRef: () => ({}), scrollTo });
    expect(pageBottomPadding()).toBe(0);
    expect(footerLift()).toBeUndefined();
    // Decoration only, so never read out.
    expect(screen.queryByText("Wash")).toBeNull();
    await openKeyboard(listeners);
    expect(footerLift()).toBe(336);
    expect(pageBottomPadding()).toBe(0);
    // The footer leaves 300 for the page: 600 + 56 + 16 - 300 = 372.
    await act(async () =>
      callProp(scrollViews()[0], "onLayout", { nativeEvent: { layout: { height: 300 } } }),
    );
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ y: 372 }));
    jest.restoreAllMocks();
  });

  it("stops scrolling while a finger is on the colour wheel, and starts again", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Screen>
          <ColourWheel {...colourWheelStates.orchid} />
        </Screen>
      </ThemeProvider>,
    );
    const wheel = screen.getByTestId("colour-wheel", { includeHiddenElements: true });
    const touch = { nativeEvent: { locationX: 9, locationY: 9, pageX: 9, pageY: 9 } };
    expect(scrollViews()[0]).toHaveProp("scrollEnabled", true);
    await fireEvent(wheel, "responderGrant", touch);
    expect(scrollViews()[0]).toHaveProp("scrollEnabled", false);
    await fireEvent(wheel, "responderRelease", touch);
    expect(scrollViews()[0]).toHaveProp("scrollEnabled", true);
  });
});
