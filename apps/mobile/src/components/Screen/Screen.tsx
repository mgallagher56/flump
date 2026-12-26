// The context file alone: the package's tabs entry loads the whole navigator and Expo's runtime.
import { BottomTabBarHeightContext } from "expo-router/build/react-navigation/bottom-tabs/utils/BottomTabBarHeightContext";
import { NavigationRouteContext } from "expo-router/react-navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode, Ref } from "react";
import {
  Animated,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import type {
  GestureResponderEvent,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollViewInstance,
  ScrollViewProps,
  ViewInstance,
  ViewStyle,
} from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import type { Edge } from "react-native-safe-area-context";
import { FloatOverPageContext } from "../../device/floatOverPage";
import {
  ScrollFieldIntoView,
  scrollToKeepPress,
  scrollToShowField,
  scrollToShowFrame,
  useKeyboardInset,
} from "../../device/keyboardInset";
import { SafeArea } from "../../device/safeArea";
import { useScreenReaderOn } from "../../device/useScreenReaderOn";
import {
  QuickActionsRoomContext,
  QuickActionsRoomFilledContext,
  QuickActionsScrollContext,
} from "../../navigation/pageActions";
import { claimWideRoute } from "../../navigation/routeColumn";
import {
  setTitleFolded,
  useKeepTitleInHeader,
  useScrollingTitle,
  useTitleFolded,
} from "../../navigation/scrollingTitle";
import type { ScrollingTitle } from "../../navigation/scrollingTitle";
import { ShowInPage } from "../../navigation/showInPage";
import { HoldScrollContext } from "../../theme/holdScroll";
import {
  PageAreaWidthContext,
  PAGE_COLUMN_MAX,
  pageColumnMax,
  pageLayoutFor,
  PageLayoutContext,
  pageSide,
  PageSideContext,
} from "../../theme/pageColumn";
import type { PageColumn } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { OrbCluster } from "../OrbCluster/OrbCluster";
import { footBubbles, titleBubbles } from "../OrbCluster/pageBubbles";
import type { TitleBubbles } from "../OrbCluster/pageBubbles";
import { PageTitle } from "../PageTitle/PageTitle";
import { titleLineHeight } from "../PageTitle/PageTitle.styles";
import { InSheetContext } from "../SheetModal/inSheet";
import { isSheetUp } from "../SheetModal/openSheets";
import { createStyles, stickySlotStyle } from "./Screen.styles";

export interface ScreenHandle {
  scrollToTop(): void;
  /**
   * Scrolls to a place in the content, tried again for a few frames: Android stops at the old end
   * while content just laid out has not reached the scroll view.
   */
  scrollTo(y: number): void;
}

export interface ScreenProps {
  children: ReactNode;
  ref?: Ref<ScreenHandle>;
  /**
   * Scrolls by default, so content at 200% text or on a 320 point screen is never cut off. Turn it
   * off only for a screen that manages its own scrolling (a list).
   */
  scroll?: boolean;
  /** Centres short content vertically and horizontally, as on the first screen and the lock cover. */
  centred?: boolean;
  /**
   * Which safe-area edges to pad. Defaults to all four; a screen under a stack header leaves out
   * `top`, because the header already clears it.
   */
  edges?: ReadonlyArray<Edge>;
  /**
   * Pull to refresh: the platform's own control, which spins until the promise settles. The figures
   * stay on screen while it runs. Only on a screen that scrolls.
   */
  onRefresh?: () => Promise<unknown>;
  refreshPaused?: boolean;
  /**
   * A form: the keyboard's room below the content is kept laid out (the page's own space below the
   * content is set even while the keyboard is closed). Every scrolling screen adds the part of the
   * keyboard over its content (less the tab bar or bottom safe area already under it) below its
   * content while the keyboard is open and scrolls the field being typed in above it (S22 device
   * check: a low field on Mortgage estimates stayed under the keyboard).
   */
  keyboardAware?: boolean;
  /** The scroll view, for a screen that opens at one of its groups (Settings' net worth choices). */
  scrollRef?: Ref<ScrollViewInstance>;
  /** Rendered over the page outside the scroll view so status notices never shift scroll content. */
  overlay?: ReactNode;
  /**
   * Held above the scroll view, in the gutter, so it stays in view while the page scrolls under it
   * (a calculator's outcome, S14 ruling 9). Keep it short: it takes room from the scrolling page.
   */
  header?: ReactNode;
  /**
   * Held below the scroll view, in the gutter, and lifted above the keyboard while it is open (the
   * set-up form's total and its buttons). The page scrolls in the room above it, and its content
   * ends right at the footer. Not at large text, where it would leave the page no room.
   */
  footer?: ReactNode;
  /** Drawn behind the whole page, its header and footer, which then have no rule. Decoration only. */
  backdrop?: ReactNode;
  /**
   * Rendered in-place inside the scroll view so pinning can toggle via `stickyHeaderPinned`
   * without remounting the subtree (a screen reader hears changes once).
   */
  stickyHeader?: ReactNode;
  /** Pins `stickyHeader` at the top of the scroll view when true while keeping it mounted. */
  stickyHeaderPinned?: boolean;
  /**
   * The page of a full-screen sheet (a `Modal`). Android draws the sheet's window under a
   * transparent status bar but tells the safe area there nothing of it, so content scrolled behind
   * the clock (S13 device check, pay details and add record). There the top is padded by the
   * status bar's own height on the canvas colour instead. iOS's page sheet starts below the bar.
   */
  sheet?: boolean;
  /**
   * "wide" lets the page run up to `PAGE_WIDE_MAX` (1200) once it is 840 or more wide, and tells
   * its content (`usePageLayout`) so a `PageGrid` or `SimulatorSplitLayout` spreads out. Under 840,
   * and always in a sheet, it is the one column of at most 720 like any other page.
   */
  column?: PageColumn;
  /**
   * With `column="wide"`, once the page is wide its content fills the page and does not scroll:
   * the page holds panes that scroll themselves (`ListDetailLayout`). Under 840 it scrolls as any
   * other page.
   */
  fillWhenWide?: boolean;
  /**
   * Whatever the page shows first is an opaque card, so the bubbles beside its title may run
   * behind it. Any other page may open with words, which bubbles never sit behind.
   */
  opensWithCard?: boolean;
  testID?: string;
}

const ALL_EDGES: ReadonlyArray<Edge> = ["top", "right", "bottom", "left"];

/**
 * A Screen inside another (a sheet's page in a `Modal` the page renders: Budget, Pay and Self
 * Assessment) claims the keyboard from the Screens around it while it is shown, so the page
 * behind the sheet neither pads nor scrolls for a field typed in the sheet. Returns the release.
 */
const KeyboardClaim = createContext<(() => () => void) | null>(null);

/**
 * What already sits under a page's content and so under the keyboard too (the tab bar, or the
 * bottom safe area the page pads), for a pane in it, whose bottom is the page's.
 */
const PageBelow = createContext(0);

/** True inside a detail pane (`ScreenPane`). */
const PaneContext = createContext(false);

/**
 * The detail pane of a list and detail page (`ListDetailLayout`): a `Screen` inside it is a pane of
 * the page around it, not a page of its own. It pads no safe-area edge and no gutter (the page
 * already does), never goes wide nor publishes a column for its route, draws no scrolling title,
 * and still makes room for the keyboard over the page's bottom, so a low field scrolls above it.
 */
export function ScreenPane({ children }: { children: ReactNode }) {
  return <PaneContext.Provider value>{children}</PaneContext.Provider>;
}

const NO_EDGES: ReadonlyArray<Edge> = [];

/** Where the page is scrolled, read now or followed as it changes; for the sticky slot. */
interface ScrollFollower {
  current(): number;
  /** Calls `onScroll` on every scroll event until the returned function is called. */
  follow(onScroll: () => void): () => void;
}

const NO_SCROLL: ScrollFollower = { current: () => 0, follow: () => () => {} };

/**
 * Whether the sticky header is pinned, how far its backdrop reaches above its slot (the page's top
 * space, or the gap under a scrolling title), so it sticks with that space above it, and the
 * page's scroll, so the slot can tell React where it is drawn.
 */
const StickyPinnedContext = createContext<{
  pinned: boolean;
  above: number;
  scroll: ScrollFollower;
}>({ pinned: false, above: 0, scroll: NO_SCROLL });

/**
 * How long scrolling holds still before the stuck slot's place is committed. The commit only has to
 * land before the next touch, so one wait serves both platforms: React Native's own
 * `ScrollViewStickyHeader` waits 15 ms on Android, under the ~16 ms between its scroll events, so
 * it commits every frame while stuck.
 */
const COMMIT_SETTLE_MS = 64;

type StickyHeaderSlotProps = Parameters<NonNullable<ScrollViewProps["StickyHeaderComponent"]>>[0];

/**
 * The pinned header's slot in the scroll view. The phone moves it on the native driver, which React
 * never hears of, so (as React Native's own `ScrollViewStickyHeader` does) it also commits where it
 * is drawn once scrolling settles. Without that, the new architecture's committed tree still holds
 * the pinned block where it was laid out, scrolled away above the page, so touches that start on it
 * are placed there, and a drag starting on the pinned outcome did not scroll the page (S18
 * simulator check).
 */
function StickyHeaderSlot({
  ref,
  children,
  onLayout,
  scrollAnimatedValue,
  nativeID,
}: StickyHeaderSlotProps) {
  const { pinned, above, scroll } = useContext(StickyPinnedContext);
  const [layoutY, setLayoutY] = useState(0);
  const [committedY, setCommittedY] = useState(0);
  useImperativeHandle(ref, () => ({ setNextHeaderY: () => {} }), []);
  const start = Math.max(0, layoutY - above);
  const translateY = useMemo(
    () =>
      scrollAnimatedValue.interpolate({
        inputRange: [-1, start, start + 1],
        outputRange: [0, 0, 1],
      }),
    [scrollAnimatedValue, start],
  );
  useEffect(() => {
    if (!pinned) {
      return;
    }
    // The same offset as `translateY`: none until the slot reaches its stuck place, then the scroll past it.
    const commit = () => setCommittedY(Math.max(0, scroll.current() - start));
    // Where the page stands now (pinning on, or the slot moved), at once, so an offset from before
    // is never committed; then once each run of scroll events settles.
    commit();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = scroll.follow(() => {
      clearTimeout(timer);
      timer = setTimeout(commit, COMMIT_SETTLE_MS);
    });
    return () => {
      stop();
      clearTimeout(timer);
      // Unpinned (or about to commit from a new place), the last offset is forgotten.
      setCommittedY(0);
    };
  }, [pinned, scroll, start]);
  return (
    <Animated.View
      collapsable={false}
      nativeID={nativeID}
      onLayout={(event) => {
        setLayoutY(event.nativeEvent.layout.y);
        onLayout(event);
      }}
      // Inline: an animated value cannot live in a StyleSheet.
      style={pinned ? [stickySlotStyle, { transform: [{ translateY }] }] : undefined}
      passthroughAnimatedPropExplicitValues={
        pinned ? { style: { transform: [{ translateY: committedY }] } } : undefined
      }
    >
      {children}
    </Animated.View>
  );
}

/** How much of the title's foot may still show when the name moves into the bar. */
const FOLD_EARLY = 8;

/** The page's title and orbs, first in its content (`setScrollingTitle`); the orbs rest once it is under the bar. */
function TitleInPage({
  routeKey,
  title: { title, orbArea, large, areaPages },
  bubbles,
  style,
  areaPagesStyle,
  onLayout,
}: {
  routeKey: string | undefined;
  title: ScrollingTitle;
  bubbles: TitleBubbles;
  style: ViewStyle | null;
  areaPagesStyle: ViewStyle;
  onLayout: (event: LayoutChangeEvent) => void;
}) {
  const outOfSight = useTitleFolded(routeKey);
  if (!areaPages) {
    return (
      <PageTitle
        title={title}
        orbArea={orbArea}
        bubbles={bubbles}
        large={large}
        outOfSight={outOfSight}
        style={style}
        onLayout={onLayout}
      />
    );
  }
  return (
    <View style={style} onLayout={onLayout}>
      <View style={areaPagesStyle}>{areaPages}</View>
      <PageTitle
        title={title}
        orbArea={orbArea}
        bubbles={bubbles}
        large={large}
        outOfSight={outOfSight}
      />
    </View>
  );
}

/** How many frames a scroll to a field is followed up for: about a third of a second. */
const FOLLOW_FRAMES = 20;
/** How long after a press a new bottom overlay still counts as its answer (a save's round trip). */
const PRESS_ANSWER_MS = 5000;
/**
 * How long a line that answers a press is kept in view as the page grows. The figures a save
 * changed are drawn within 50 ms of its answer (device trace), so this leaves a slow phone room.
 */
const ANSWER_SETTLES_MS = 1000;

function giveRef(ref: Ref<ScrollViewInstance> | undefined, node: ScrollViewInstance | null) {
  if (typeof ref === "function") {
    ref(node);
  } else if (ref) {
    ref.current = node;
  }
}

/**
 * The page around every screen: the canvas colour, safe areas, the gutter and spacing. On a tablet
 * the content is one column of at most `PAGE_COLUMN_MAX` in the middle of the page, or up to
 * `PAGE_WIDE_MAX` on a wide page (`column`) from 840. The header hands over the page title and its
 * orbs (`AppHeader`), drawn here first in the content so they scroll away under the bar, and is told
 * when they have, to show the name in their place.
 */
export function Screen({
  children,
  ref,
  scroll = true,
  centred = false,
  edges = ALL_EDGES,
  onRefresh,
  refreshPaused = false,
  keyboardAware = false,
  scrollRef,
  overlay: ownOverlay,
  header,
  footer,
  backdrop,
  stickyHeader,
  stickyHeaderPinned = false,
  sheet = false,
  column = "column",
  fillWhenWide = false,
  opensWithCard = false,
  testID,
}: ScreenProps) {
  const theme = useTheme();
  // The page's own width, not the window's: a sheet on an iPad, or a page beside a sidebar, is
  // narrower than the window. Until the page has been laid out, a page takes the window's width
  // (most pages fill it, so nothing moves; beside the sidebar, the area right of it) and a sheet
  // the phone gutter.
  const { width: windowWidth } = useWindowDimensions();
  const areaWidth = useContext(PageAreaWidthContext) ?? windowWidth;
  const [laidOutWidth, setLaidOutWidth] = useState<number | null>(null);
  const onPageLayout = useCallback((event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.width;
    setLaidOutWidth((now) => (now === next ? now : next));
  }, []);
  // A sheet's Screen inside this one handles the keyboard itself while it is shown.
  const claimAround = useContext(KeyboardClaim);
  // A sheet drawn beside the pane's Screen (not inside it) still reads the pane context: it is not a pane.
  const pane = useContext(PaneContext) && !sheet;
  const belowAround = useContext(PageBelow);
  // A pane is part of its page, whose title is already drawn.
  const routeTitle = useScrollingTitle();
  const scrollingTitle = pane ? null : routeTitle;
  // The tab bar under a tab page. A sheet is its own window over the tab bar, so not below it.
  const tabBarAround = useContext(BottomTabBarHeightContext);
  // Beside the tablet sidebar the tabs draw no bar and report 0: nothing under the page holds the
  // bottom safe area, so the page pads it itself.
  const tabBar = sheet || claimAround || !tabBarAround ? undefined : tabBarAround;
  // On a tab page the bar sits under the page and already holds the bottom safe area. A
  // SafeAreaView pads its provider's insets, not its own overlap, so a bottom edge here added that
  // inset again: a blank strip above the bar (phone look, PR 1195: Work log as a tab). A page that
  // is both a tab and a pushed page (`useOnBarTab`) passes its edges once; the bar decides.
  // A page that draws its header's title is under that header, which already clears the top: one
  // that keeps the default edges (`Loading`) would put the title a status bar's height too low.
  const underTitle = scrollingTitle !== null;
  const withBar = useMemo(
    () =>
      pane
        ? NO_EDGES
        : edges.filter(
            (edge) =>
              (edge !== "bottom" || tabBar === undefined) && (edge !== "top" || !underTitle),
          ),
    [pane, tabBar, edges, underTitle],
  );
  const overlayEdges = useMemo(() => withBar.filter((edge) => edge !== "top"), [withBar]);
  const overlaySides = useMemo(
    () => overlayEdges.filter((edge) => edge !== "bottom"),
    [overlayEdges],
  );
  const statusBarTop = sheet && Platform.OS === "android" && edges.includes("top");
  const pageEdges = useMemo(
    () => (statusBarTop ? overlayEdges : withBar),
    [statusBarTop, overlayEdges, withBar],
  );
  const insets = useContext(SafeAreaInsetsContext);
  // The measured width includes the left and right safe areas this page pads (a side camera
  // cutout, iPhone Duo's rail): the column is centred in what is left between them.
  const paddedSides =
    (pageEdges.includes("left") ? (insets?.left ?? 0) : 0) +
    (pageEdges.includes("right") ? (insets?.right ?? 0) : 0);
  const width = Math.max(0, (laidOutWidth ?? (sheet || pane ? 0 : areaWidth)) - paddedSides);
  // A sheet (or a Screen inside another, which is a sheet's page or a pane) is narrower than the
  // page under it and never goes wide.
  const ownColumn: PageColumn = sheet || claimAround ? "column" : column;
  // A pane keeps no gutter of its own (the page's is around it): its content runs the pane's
  // width, at most one column of 720 in its middle.
  const side = pane
    ? Math.max(0, Math.ceil((width - PAGE_COLUMN_MAX) / 2))
    : pageSide(theme, width, pageColumnMax(ownColumn, width));
  const layout = useMemo(() => pageLayoutFor(ownColumn, width, side), [ownColumn, width, side]);
  // A page whose own layout came out wide claims its route before it is drawn, with the side it
  // worked out, so the header above takes the same room in the same frame (never deciding "wide"
  // again from another width). Only a wide layout claims, and each cleanup takes back only its own
  // claim, so a page in its one column (or a second Screen on the route) cannot clear it. A sheet's
  // layout is never wide, so it leaves the page's column alone.
  const routeKey = useContext(NavigationRouteContext)?.key;
  const wideSide = layout.wide ? side : null;
  useLayoutEffect(() => {
    if (routeKey === undefined || wideSide === null) {
      return;
    }
    return claimWideRoute(routeKey, wideSide);
  }, [routeKey, wideSide]);
  const styles = useMemo(() => createStyles(theme, side), [theme, side]);
  // A wide page of panes fills the page; the panes scroll, and keep the page's top space themselves.
  const fills = fillWhenWide && layout.wide;
  const scrolls = scroll && !fills;
  // The page around does not scroll, so its title could never go under the bar. (A sheet's page and
  // a pane are not the route's page.)
  useKeepTitleInHeader(!scrolls && !pane && !sheet && !claimAround);
  // Under a held header the page's top space is already above the header: the content starts
  // the same gap below the header's rule as the header ends above it, not the page's top again.
  const content = [
    styles.content,
    centred && !scrollingTitle ? styles.centred : null,
    header ? styles.underHeader : null,
    footer ? styles.overFooter : null,
    fills ? styles.fill : null,
  ];
  const scrollY = useRef(0);
  // Where the title ends in the content: scrolled past it, the title is under the bar.
  const titleEnd = useRef<number | null>(null);
  const reportFold = useCallback(() => {
    if (routeKey !== undefined && underTitle && titleEnd.current !== null) {
      setTitleFolded(routeKey, scrollY.current >= titleEnd.current - FOLD_EARLY);
    }
  }, [routeKey, underTitle]);
  // The page's scroll view goes (a page of panes turned wide): the next one starts at its top.
  useEffect(
    () => () => {
      scrollY.current = 0;
    },
    [scrolls],
  );
  // The page goes, or stops scrolling its title: the next page on this route starts at its top.
  useEffect(() => {
    if (routeKey === undefined || !underTitle) {
      return;
    }
    return () => {
      titleEnd.current = null;
      setTitleFolded(routeKey, false);
    };
  }, [routeKey, underTitle]);
  const textScale = useTextScale();
  // From the title's top to what the page opens with, for a title of one line (longer only adds).
  // Android grows large type less than the text size asks, so larger text counts as no taller.
  const toWords =
    titleLineHeight(theme, Math.min(textScale, 1)) +
    (scrollingTitle?.underButtons ? (styles.titleUnderButtons.marginBottom ?? 0) : 0) +
    theme.spacing["density.gap"];
  const titleNode = scrollingTitle ? (
    <TitleInPage
      routeKey={routeKey}
      title={scrollingTitle}
      bubbles={titleBubbles({ width, side, opensWithCard, toWords })}
      style={
        scrollingTitle.underButtons
          ? styles.titleUnderButtons
          : scrollingTitle.large
            ? styles.largeTitleAlone
            : null
      }
      areaPagesStyle={styles.areaPages}
      onLayout={({ nativeEvent: { layout: box } }) => {
        titleEnd.current = box.y + box.height;
        reportFold();
      }}
    />
  ) : null;
  const body =
    centred && scrollingTitle ? <View style={styles.centredUnderTitle}>{children}</View> : children;
  // Pinned, the header's canvas and rule are drawn by a backdrop that takes no room (up over the
  // page's top space, or the gap under a title, and down over the gap below), so pinning or unpinning
  // moves nothing on the page.
  const stickyAbove = theme.spacing[scrollingTitle ? "density.gap" : "page.top.sm"];
  const stickyHeight = useRef(0);
  const stickyNode = stickyHeader ? (
    <View
      key="screen-sticky-header"
      testID={stickyHeaderPinned && testID ? `${testID}-sticky-header` : undefined}
      style={styles.stickyHeader}
      onLayout={(event) => {
        stickyHeight.current = event.nativeEvent.layout.height;
      }}
    >
      {stickyHeaderPinned ? (
        <View
          pointerEvents="none"
          style={[
            styles.stickyBackdrop,
            scrollingTitle ? styles.stickyBackdropUnderTitle : styles.stickyBackdropTop,
          ]}
        />
      ) : null}
      {stickyHeader}
    </View>
  ) : null;
  // The sticky slot follows the page's scroll to tell React where it is drawn while pinned.
  const scrollFollowers = useRef(new Set<() => void>());
  const scrollFollower = useMemo<ScrollFollower>(
    () => ({
      current: () => scrollY.current,
      follow: (onScroll) => {
        scrollFollowers.current.add(onScroll);
        return () => scrollFollowers.current.delete(onScroll);
      },
    }),
    [],
  );
  const sticky = useMemo(
    () => ({
      pinned: Boolean(stickyHeader) && stickyHeaderPinned,
      above: stickyAbove,
      scroll: scrollFollower,
    }),
    [stickyHeader, stickyHeaderPinned, stickyAbove, scrollFollower],
  );
  const [refreshing, setRefreshing] = useState(false);
  const own = useRef<ScrollViewInstance | null>(null);
  const setScroller = useCallback(
    (node: ScrollViewInstance | null) => {
      own.current = node;
      giveRef(scrollRef, node);
    },
    [scrollRef],
  );
  const inset = useKeyboardInset();
  useEffect(() => claimAround?.(), [claimAround]);
  const [claims, setClaims] = useState(0);
  const claim = useCallback(() => {
    setClaims((n) => n + 1);
    return () => setClaims((n) => n - 1);
  }, []);
  // What already sits under this page's content and so under the keyboard too: the tab bar
  // (its height includes the bottom safe area) on a tab page, or the bottom safe area this page
  // pads. Only the rest of the keyboard covers the content.
  const bottomInset = insets?.bottom ?? 0;
  // Android tells the keyboard's height above the system bars (React Native's root view reports the
  // IME inset less the navigation bar), but edge to edge the window runs under the navigation bar,
  // so the keyboard covers that much more of it (S22 device check: a focused field's bottom stayed
  // under the keyboard). iOS tells the keyboard's whole height.
  const keyboard = inset > 0 && Platform.OS === "android" ? inset + bottomInset : inset;
  // Android's sheet window is told nothing of the safe area (see `sheet`), so it pads no bottom
  // inset under its content: the whole keyboard covers it.
  const padsBottom = pageEdges.includes("bottom") && !(sheet && Platform.OS === "android");
  // A pane's bottom is its page's: what sits under the page sits under the pane.
  const below = pane ? belowAround : (tabBar ?? (padsBottom ? bottomInset : 0));
  const overlap = Math.max(0, keyboard - below);
  // Every scrolling page makes room for the keyboard while it is open, form or not.
  const covered = (keyboardAware || scrolls) && claims === 0 ? overlap : 0;
  // A footer takes the keyboard's room itself, so the page above it is not covered.
  const room = footer ? 0 : covered;
  const [floating, setFloating] = useState<ReactNode>(null);
  const floatOverPage = useCallback((node: ReactNode) => {
    setFloating(node);
    return () => setFloating((now) => (now === node ? null : now));
  }, []);
  // Asked for by every page, so the answer is known before the page's first message is drawn.
  const readerOn = useScreenReaderOn();
  const overlay = floating ?? ownOverlay;
  const [overlayHeight, setOverlayHeight] = useState(0);
  if (!overlay && overlayHeight !== 0) {
    setOverlayHeight(0);
  }
  const overlayRoom = overlay ? overlayHeight : 0;
  // The quick actions plus floats over the bottom of a tab or stacked page: room below the content
  // lets the last row scroll clear of it. A sheet is its own window, with no plus over it.
  const quickActionsAround = useContext(QuickActionsRoomContext);
  // The plus fades while the page under it scrolls down; a sheet's scrolling is not the page's.
  const tellPlus = useContext(QuickActionsScrollContext);
  const reportScroll = sheet || claimAround ? null : tellPlus;
  // A pane runs to the bottom of its page, under the plus too.
  const quickActionsRoom = sheet || (claimAround && !pane) ? 0 : quickActionsAround;
  // The plus's room is empty at the end of the page, but for the plus on its right, unless a control
  // runs across it: bubbles never sit behind one.
  const roomFilled = useContext(QuickActionsRoomFilledContext);
  const footArea = quickActionsRoom > 0 && !roomFilled ? scrollingTitle?.orbArea : undefined;
  const footHeight = theme.spacing["page.top.sm"] + quickActionsRoom;
  const footNode = footArea ? (
    <View style={[styles.foot, { height: footHeight }]} pointerEvents="none">
      <OrbCluster
        orbs={footBubbles(footArea, footHeight)}
        width={width}
        quiet
        testID="page-foot-bubbles"
      />
    </View>
  ) : null;
  const viewport = useRef(0);
  // Where the page was last pressed (window points), how far it was scrolled then, and when. A
  // drag clears it: only a press that stays put counts.
  const lastTouch = useRef<{ y: number; scrollY: number; at: number } | null>(null);
  // The last press, for a line that answers it (`ShowInPage`). A drag is not one, so the press
  // before it is put back.
  const lastPress = useRef<{ y: number; scrollY: number } | null>(null);
  const pressBefore = useRef<{ y: number; scrollY: number } | null>(null);
  const inSheet = useContext(InSheetContext);
  const overlayView = useRef<ViewInstance | null>(null);
  const margin = theme.spacing["density.gap"];
  // While pinned, the header covers the top of the scroll area once stuck: its backdrop, from the
  // top space above it to the gap below it. A field under it is not in view.
  const coveredTop = useCallback(
    () => (sticky.pinned ? sticky.above + stickyHeight.current + margin : 0),
    [sticky, margin],
  );
  // A scroll to a field, followed up on the next frames until the scroll view gets there. The
  // content-size event reaches JS from layout before the phone's scroll view holds the taller
  // content, so a scroll sent then stops at the old end, and nothing says when the phone catches
  // up (device trace, 27 November 2026: 6 tries in 12 stopped at 115.8 for 212.6).
  const wanted = useRef<number | null>(null);
  const frame = useRef<number | null>(null);
  // The line that last answered a press, kept in view while what the press changed is still being
  // drawn: a save can say it saved before the page draws the new figures above it, which push it
  // down again (device trace, 24 December 2026: 304 lower within 50 ms). `from` to `to` is as far as
  // the page has scrolled to keep it in view, so outside that something else scrolled the page,
  // such as a screen reader, which sends no touch or drag.
  const answer = useRef<{ line: ViewInstance; from: number; to: number; at: number } | null>(null);
  const stopFollowing = useCallback(() => {
    wanted.current = null;
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
    }
    frame.current = null;
  }, []);
  const scrollToTop = useCallback(() => {
    answer.current = null;
    stopFollowing();
    const focused = TextInput.State.currentlyFocusedInput();
    if (focused) {
      TextInput.State.blurTextInput(focused);
    }
    scrollY.current = 0;
    reportFold();
    for (const onScroll of scrollFollowers.current) {
      onScroll();
    }
    own.current?.scrollTo({ y: 0, animated: false });
  }, [stopFollowing, reportFold]);
  const scrollUntilThere = useCallback(
    (to: number) => {
      stopFollowing();
      wanted.current = to;
      own.current?.scrollTo({ y: to, animated: false });
      let frames = 0;
      const check = () => {
        frame.current = null;
        const target = wanted.current;
        if (target === null) {
          return;
        }
        // There (to the pixel), or given up after about a third of a second: stop.
        if (scrollY.current >= target - 1 || frames >= FOLLOW_FRAMES) {
          wanted.current = null;
          return;
        }
        frames += 1;
        own.current?.scrollTo({ y: target, animated: false });
        frame.current = requestAnimationFrame(check);
      };
      frame.current = requestAnimationFrame(check);
    },
    [stopFollowing],
  );
  // A page that scrolls itself somewhere means to be there, whatever answered the last press.
  const scrollTo = useCallback(
    (to: number) => {
      answer.current = null;
      scrollUntilThere(to);
    },
    [scrollUntilThere],
  );
  useImperativeHandle(ref, () => ({ scrollToTop, scrollTo }), [scrollToTop, scrollTo]);
  useEffect(() => stopFollowing, [stopFollowing]);
  // The frame (`FormField`) of the field that last gained focus, kept with that field so every
  // later try (the keyboard opening, a content-size change as its error line appears) brings the
  // whole frame up while that field still has focus.
  const focusedFrame = useRef<{ field: unknown; frame: ViewInstance; keepEnd: boolean } | null>(
    null,
  );
  const showFocusedField = useCallback(
    (frame?: ViewInstance | null, options?: { keepEnd?: boolean }) => {
      if (frame !== undefined) {
        const focused = TextInput.State.currentlyFocusedInput();
        // A field was just reached, so it matters more than what answered the last press.
        answer.current = null;
        focusedFrame.current =
          frame && focused ? { field: focused, frame, keepEnd: options?.keepEnd ?? false } : null;
      }
      if (covered === 0) {
        return;
      }
      const field = TextInput.State.currentlyFocusedInput();
      const scroller = own.current;
      const content = scroller?.getInnerViewRef?.();
      if (!field || !scroller || !content) {
        return;
      }
      const scrollTo = (to: number | null) => {
        if (to !== null) {
          scrollUntilThere(to);
        }
      };
      const inView = () => ({
        scrollY: scrollY.current,
        viewport: viewport.current,
        inset: room,
        margin,
        covered: coveredTop(),
      });
      const showInput = () =>
        field.measureLayout(
          content,
          (_x, y, _w, height) =>
            scrollTo(scrollToShowField({ ...inView(), fieldY: y, fieldHeight: height })),
          () => {},
        );
      const held = focusedFrame.current;
      if (!held || held.field !== field) {
        showInput();
        return;
      }
      // The frame while it fits; when it does not (long lines at 200% text, a small phone), the box
      // itself, or with `keepEnd` the frame's end as far as the box allows (`scrollToShowFrame`).
      held.frame.measureLayout(
        content,
        (_x, frameY, _w, frameHeight) =>
          field.measureLayout(
            content,
            (_fx, fieldY, _fw, fieldHeight) =>
              scrollTo(
                scrollToShowFrame({
                  ...inView(),
                  frameY,
                  frameHeight,
                  fieldY,
                  fieldHeight,
                  keepEnd: held.keepEnd,
                }),
              ),
            () =>
              scrollTo(
                scrollToShowField({ ...inView(), fieldY: frameY, fieldHeight: frameHeight }),
              ),
          ),
        showInput,
      );
    },
    [covered, room, margin, coveredTop, scrollUntilThere],
  );
  // When the keyboard opens, the field that opened it comes into view: now, and again on every
  // content-size change while it is open. Until the keyboard's room below the content is laid out, a
  // field near the end cannot be scrolled far enough: the scroll view stops at its old end (device
  // re-check, 27 Nov 2026). The second try used to be a one-shot flag set here, which a size change
  // arriving before this effect, or another size change, could spend, leaving the field behind the
  // keyboard 2 times in 4 (device check after PR 973). Each try scrolls only when the field is
  // hidden, so trying on every size change is safe.
  useEffect(() => {
    if (covered === 0) {
      stopFollowing();
      return;
    }
    showFocusedField();
  }, [covered, showFocusedField, stopFollowing]);
  // A bottom overlay (a "Saved" toast) arrives after a press, over the bottom of the page: what
  // was just pressed can be under it, such as a switch near the bottom at 200% text (device check,
  // 20 Dec 2026). The room below the content lets the page scroll clear, so when the overlay
  // appears or grows, the page scrolls just far enough to keep the control that was pressed above
  // it, as a focused field is kept above the keyboard. Nothing moves when it is already in view.
  useEffect(() => {
    const touch = lastTouch.current;
    const view = overlayView.current;
    const scroller = own.current;
    if (overlayRoom === 0 || !touch || !view || !scroller || !scrolls) {
      return;
    }
    lastTouch.current = null;
    // Only an overlay that answers the press: one arriving long after it (a sync) moves nothing.
    if (Date.now() - touch.at > PRESS_ANSWER_MS) {
      return;
    }
    scroller.measureInWindow((_sx, viewportTop) =>
      view.measureInWindow((_ox, overlayTop) => {
        // The press's place in the content, from the scroll when it was pressed, now on screen.
        const pressedInView = touch.y - (scrollY.current - touch.scrollY);
        const to = scrollToKeepPress({
          touchY: pressedInView,
          overlayTop,
          viewportTop,
          viewport: viewport.current,
          scrollY: scrollY.current,
          margin,
          covered: coveredTop(),
        });
        if (to !== null) {
          scrollUntilThere(to);
        }
      }),
    );
    // `overlay` too: a second message of the same height is a new answer to a new press.
  }, [overlay, overlayRoom, scrolls, margin, coveredTop, scrollUntilThere]);
  const showLine = useCallback(
    (line: ViewInstance) => {
      const inner = own.current?.getInnerViewRef?.();
      if (!inner) {
        return;
      }
      line.measureLayout(
        inner,
        (_x, y, _w, height) => {
          const to = scrollToShowField({
            fieldY: y,
            fieldHeight: height,
            scrollY: scrollY.current,
            viewport: viewport.current,
            // An earlier save's "Saved" toast can still be over the bottom of the page.
            inset: room + overlayRoom + quickActionsRoom,
            margin,
            covered: coveredTop(),
          });
          if (to !== null) {
            const held = answer.current;
            if (held) {
              held.from = Math.min(held.from, to);
              held.to = Math.max(held.to, to);
            }
            scrollUntilThere(to);
          }
        },
        // Taken off the page since.
        () => {},
      );
    },
    [room, overlayRoom, quickActionsRoom, margin, coveredTop, scrollUntilThere],
  );
  // A line that answers a press (a save that failed) can appear below the bottom of the page, where
  // nobody would see why their switch went back. The page scrolls just far enough to show it, unless
  // what was pressed has been scrolled away. With a screen reader on it is always shown: its
  // activation sends no touch, so the last press is an older one.
  const showInPage = useCallback(
    (line: ViewInstance) => {
      const scroller = own.current;
      if (!scroller) {
        return;
      }
      scroller.measureInWindow((_sx, viewportTop) => {
        const press = lastPress.current;
        if (press && !readerOn) {
          const pressedAt = press.y - viewportTop - (scrollY.current - press.scrollY);
          if (pressedAt < 0 || pressedAt > viewport.current) {
            return;
          }
        }
        answer.current = { line, from: scrollY.current, to: scrollY.current, at: Date.now() };
        showLine(line);
      });
    },
    [showLine, readerOn],
  );
  /** Whether a line is still being kept in view, which it then is. */
  const keepAnswerInView = () => {
    const held = answer.current;
    if (!held) {
      return false;
    }
    const scrolledAway = scrollY.current < held.from - 1 || scrollY.current > held.to + 1;
    if (scrolledAway || Date.now() - held.at > ANSWER_SETTLES_MS) {
      answer.current = null;
      return false;
    }
    showLine(held.line);
    return true;
  };
  const [scrollHeld, setScrollHeld] = useState(false);
  const refresh = useCallback(async () => {
    if (!onRefresh || refreshPaused) {
      return;
    }
    setRefreshing(true);
    try {
      await onRefresh();
    } catch {
      // A failed refresh keeps what is on screen; the screen's own state says what failed.
    } finally {
      setRefreshing(false);
    }
  }, [onRefresh, refreshPaused]);

  // Where the page is scrolled and how tall it is are followed on every scrolling page, so a
  // field can be brought above the keyboard the moment it opens.
  const keyboardProps = {
    scrollEventThrottle: 16,
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollY.current = e.nativeEvent.contentOffset.y;
      reportFold();
      reportScroll?.(scrollY.current);
      for (const onScroll of scrollFollowers.current) {
        onScroll();
      }
    },
    onLayout: (e: LayoutChangeEvent) => {
      viewport.current = e.nativeEvent.layout.height;
      // A footer lifted by the keyboard leaves the page less height: the field may now be under it.
      if (footer) {
        showFocusedField();
      }
    },
    onTouchStart: (e: GestureResponderEvent) => {
      answer.current = null;
      const press = { y: e.nativeEvent.pageY, scrollY: scrollY.current };
      // React hands a sheet's touches on to the page under it, which was not pressed: what opened
      // the sheet was.
      if (!inSheet && isSheetUp()) {
        return;
      }
      lastTouch.current = { ...press, at: Date.now() };
      // A second finger is part of a drag, not a press.
      if (e.nativeEvent.touches.length < 2) {
        pressBefore.current = lastPress.current;
        lastPress.current = press;
      }
    },
    onScrollBeginDrag: () => {
      lastTouch.current = null;
      lastPress.current = pressBefore.current;
    },
    onContentSizeChange: () => {
      if (!keepAnswerInView() && (keyboardAware || room > 0)) {
        showFocusedField();
      }
    },
  };
  const page = scrolls ? (
    <HoldScrollContext.Provider value={setScrollHeld}>
      <StickyPinnedContext.Provider value={sticky}>
        <ScrollView
          ref={setScroller}
          scrollEnabled={!scrollHeld}
          // Persist taps on every Screen so buttons on non-form screens and inside nested modal sheets
          // act on the first tap while a keyboard is open.
          keyboardShouldPersistTaps="handled"
          // Dragging the page puts the keyboard away, as people expect on both platforms. iOS's
          // number pads also get a Done button above them (`numericKeyboardProps`); the e2e flows tap that,
          // not a drag (subflows/hide-keyboard.yaml).
          keyboardDismissMode="on-drag"
          stickyHeaderIndices={stickyHeader ? [scrollingTitle ? 1 : 0] : undefined}
          StickyHeaderComponent={stickyHeader ? StickyHeaderSlot : undefined}
          contentContainerStyle={[
            content,
            // Below the content: the page's own space, plus keyboard height, any bottom overlay height
            // and the quick actions plus.
            keyboardAware || room > 0 || overlayRoom > 0 || quickActionsRoom > 0
              ? {
                  paddingBottom:
                    (footer ? 0 : theme.spacing["page.top.sm"]) +
                    room +
                    overlayRoom +
                    quickActionsRoom,
                }
              : null,
          ]}
          {...keyboardProps}
          refreshControl={
            onRefresh ? (
              <RefreshControl
                enabled={!refreshPaused}
                refreshing={refreshing}
                onRefresh={refresh}
                tintColor={theme.colors["text.secondary"]}
                colors={[theme.colors.primary]}
                progressBackgroundColor={theme.colors["surface.card"]}
              />
            ) : undefined
          }
        >
          {titleNode}
          {stickyNode}
          {body}
          {footNode}
        </ScrollView>
      </StickyPinnedContext.Provider>
    </HoldScrollContext.Provider>
  ) : (
    <View style={content}>
      {titleNode}
      {stickyHeader}
      {body}
    </View>
  );

  return (
    <SafeArea
      style={[styles.screen, statusBarTop ? { paddingTop: StatusBar.currentHeight ?? 0 } : null]}
      edges={pageEdges}
      // A page with no header above it starts under a resized iPad window's own buttons. A sheet
      // sits inside the window, clear of them.
      cornerAdaptation={!sheet && pageEdges.includes("top") ? "vertical" : undefined}
      testID={testID}
      onLayout={onPageLayout}
    >
      {backdrop ? (
        <View
          style={styles.backdrop}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          testID={testID ? `${testID}-backdrop` : undefined}
        >
          {backdrop}
        </View>
      ) : null}
      <PageLayoutContext.Provider value={layout}>
        {header ? (
          <View
            style={[styles.header, backdrop ? styles.headerOnBackdrop : null]}
            testID={testID ? `${testID}-header` : undefined}
          >
            {header}
          </View>
        ) : null}
        {/* The room beside the page's column, for what runs across it to the screen's edge. */}
        <PageSideContext.Provider value={side}>
          <KeyboardClaim.Provider value={claim}>
            {/* Only the Screen right inside a pane is one: a sheet opened from it is its own page. */}
            <PaneContext.Provider value={false}>
              <PageBelow.Provider value={below}>
                <FloatOverPageContext.Provider value={readerOn ? null : floatOverPage}>
                  <ShowInPage.Provider value={showInPage}>
                    {keyboardAware || scrolls ? (
                      <ScrollFieldIntoView.Provider value={showFocusedField}>
                        {page}
                      </ScrollFieldIntoView.Provider>
                    ) : (
                      page
                    )}
                  </ShowInPage.Provider>
                </FloatOverPageContext.Provider>
              </PageBelow.Provider>
            </PaneContext.Provider>
          </KeyboardClaim.Provider>
        </PageSideContext.Provider>
        {footer ? (
          <View
            style={[styles.footer, covered > 0 ? { marginBottom: covered } : null]}
            testID={testID ? `${testID}-footer` : undefined}
          >
            {footer}
          </View>
        ) : null}
      </PageLayoutContext.Provider>
      {overlay ? (
        <SafeArea
          ref={overlayView}
          pointerEvents="box-none"
          edges={quickActionsRoom > room ? overlaySides : overlayEdges}
          style={[styles.overlay, { bottom: Math.max(quickActionsRoom, room) }]}
          testID={testID ? `${testID}-overlay` : undefined}
          onLayout={(event) => {
            const next = event.nativeEvent.layout.height;
            setOverlayHeight((prev) => (prev === next ? prev : next));
          }}
        >
          {overlay}
        </SafeArea>
      ) : null}
    </SafeArea>
  );
}
