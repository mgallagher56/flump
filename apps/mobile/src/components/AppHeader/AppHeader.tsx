import type { PageHelpKey } from "@flump/api-contract";
import { durations } from "@flump/tokens/native";
import { useContext, useLayoutEffect, useMemo, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { Animated, useWindowDimensions, View } from "react-native";
import type { LayoutChangeEvent, ViewStyle } from "react-native";
import { BACK, OPEN_MENU } from "../../copy/navigation";
import { SafeArea } from "../../device/safeArea";
import { useRouteWideSide } from "../../navigation/routeColumn";
import { setScrollingTitle, useTitleFolded, useTitleKept } from "../../navigation/scrollingTitle";
import { useFill } from "../../theme/entrance";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useWindowPageSides, PageSideContext } from "../../theme/pageColumn";
import { usePlainSurfaces } from "../../theme/plainSurfaces";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { LARGE_TEXT_SCALE, useTextScale } from "../../theme/useTextScale";
import { useWindowControlsRoom } from "../../theme/windowControls";
import { Icon } from "../Icon/Icon";
import { titleBubbles } from "../OrbCluster/pageBubbles";
import { orbsFit, showsOrbs } from "../OrbGroup/OrbGroup.styles";
import type { OrbArea } from "../OrbGroup/OrbGroup.styles";
import { PageHelp } from "../PageHelp/PageHelp";
import { PageTitle } from "../PageTitle/PageTitle";
import { titleLineHeight } from "../PageTitle/PageTitle.styles";
import { PauseMotionButton } from "../PauseMotionButton/PauseMotionButton";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles, HEADER_MAX_SHARE } from "./AppHeader.styles";

export interface AppHeaderProps {
  /** The screen's name, the page title under the bar's buttons. */
  title: string;
  /** Opens More. Left out on More itself. */
  onOpenMenu?: () => void;
  /** A page stacked over the tabs: Back, at the start of the bar. */
  onBack?: () => void;
  /** The screen's area: two bubbles in its tones beside the title. None in Settings. */
  orbArea?: OrbArea;
  /**
   * The route this header belongs to. Given (as the navigators do), the title and orbs move out of
   * the sticky header into the top of that route's page, so they scroll away under the bar.
   */
  routeKey?: string;
  /**
   * The title scrolls with the page even where the header would keep it (with `routeKey`): no button
   * to leave in the bar, or a page that asks for it to be kept (`useKeepTitleInHeader`). For a
   * page whose title wraps and whose results must stay in view above the keyboard (S22 device
   * check: on Mortgage estimates the pinned two-line title took about 22% of the screen).
   */
  titleAlwaysScrolls?: boolean;
  /** A larger title under a band of still orbs (`PageTitle`). It always scrolls with the page. */
  largeTitle?: boolean;
  /**
   * The page's "How this page works" (web's `PageHelp` in its page header's actions): a button in
   * the bar's actions that opens the page's help. Only on a page with help copy.
   */
  help?: PageHelpKey;
  /**
   * The row of the area's pages, between the buttons and the title (web's row under its top bar).
   * It goes wherever the title goes, so it scrolls away with it. The same element between renders.
   */
  areaPages?: ReactElement;
  /**
   * Personal or business, at the start of the bar, for a person with a business. At large text the
   * bar's buttons leave no room for the name, so it takes the row over `areaPages` and scrolls with
   * it. The same element between renders.
   */
  spaceSwitch?: ReactElement;
}

/**
 * Fades in once the title is under the bar, and out as it comes back (STYLE-GUIDE 11.1). The fade
 * lives here with what it fades: React Native stops a value when the view it moves goes, so a fade
 * kept in the header was cut off part-way when the title went back to the header, and the name
 * stayed in the bar. Not read out: the title itself is the page's heading.
 */
function ShownWhenFolded({
  folded,
  style,
  testID,
  children,
}: {
  folded: boolean;
  style: ViewStyle;
  testID: string;
  children?: ReactNode;
}) {
  const shown = useFill(folded ? 1 : 0, { duration: durations.base });
  return (
    <Animated.View
      testID={testID}
      // Inline: an animated value cannot live in a StyleSheet.
      style={[style, { opacity: shown }]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {children}
    </Animated.View>
  );
}

/** The switch between Personal and the business in a row of its own, as wide as its name needs. */
function SwitchRow({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const side = useContext(PageSideContext);
  const styles = useMemo(() => createStyles(theme, side), [theme, side]);
  return (
    <View style={styles.switchRow} testID="header-switch-row">
      {children}
    </View>
  );
}

/**
 * The top of each tab and each page stacked on them (E12 S4, plan 9.7): one band on the canvas
 * with a line under it. Its buttons sit at the top of the band, with no line of their own: Back on
 * a stacked page, the switch between Personal and the business on the tabs of a person with one, Pause motion where orbs drift (A4, G6) and, on a phone's tabs, a menu button that
 * opens More. Under them, the screen's name as the page title at web's `pageTitle` size (W1
 * spec 4), with the area's orbs at its end; at large text the title takes their room, as on web.
 * Where there is no button (More itself, a tab beside the tablet sidebar) there is no button row,
 * so the title starts the band. The colour theme choice is in the menu (More and the sidebar) and
 * on Settings, This phone, not here. One header everywhere, not the platform's on stacked pages.
 *
 * Only the buttons stay put (owner, 22 December 2026). The title and orbs are drawn at the top of the
 * page's scroll content (`Screen`), right under the buttons, and scroll away under the bar, as web's
 * page title and iOS's large title do; once they have, the name fades in between the buttons, with
 * the line under the bar (STYLE-GUIDE 11.1). At large text there is no room for the name beside the
 * buttons, so it only scrolls away, and nor is there beside the switch between Personal and the
 * business. With no button there would be no bar left to say where you are,
 * so the header keeps its title, as it does where the page asks (`useKeepTitleInHeader`: a list, panes
 * side by side, the offline notice), unless the text is large, it would take more than a quarter of the
 * screen, or it is a `largeTitle`, which the page always draws. A screen reader meets the bar's buttons, then the title as a header, then the page; the
 * name in the bar is the same words again, so it is not read.
 */
export function AppHeader({
  title,
  onOpenMenu,
  onBack,
  orbArea,
  routeKey,
  titleAlwaysScrolls = false,
  largeTitle = false,
  help,
  areaPages: areaPagesRow,
  spaceSwitch,
}: AppHeaderProps) {
  const theme = useTheme();
  const motion = useMotionPreference();
  // The orbs draw nothing under Reduce transparency or Increase contrast: nothing to pause then.
  const plainSurfaces = usePlainSurfaces();
  const { width, height } = useWindowDimensions();
  // The title lines up with the page's column under it: the gutter on a phone, centred on a tablet.
  // The bar pads the left and right safe areas, as the page does.
  const { side, left, right } = useWindowPageSides(theme, useRouteWideSide(routeKey));
  const styles = useMemo(() => createStyles(theme, side), [theme, side]);
  const textScale = useTextScale();
  const titleWidth = width - left - right;
  const orbs =
    orbArea !== undefined &&
    showsOrbs(orbArea) &&
    title !== "" &&
    textScale < LARGE_TEXT_SCALE &&
    orbsFit(theme, titleWidth, textScale)
      ? orbArea
      : undefined;
  // The large title's orbs are still, so there is nothing to pause.
  const showPause = !largeTitle && orbs !== undefined && !motion.system && !plainSurfaces;
  const largeText = textScale >= LARGE_TEXT_SCALE;
  const barSwitch = largeText ? undefined : spaceSwitch;
  // One element between renders, as the page follows it (`setScrollingTitle`).
  const areaPages = useMemo(
    () =>
      largeText && spaceSwitch ? (
        <>
          <SwitchRow>{spaceSwitch}</SwitchRow>
          {areaPagesRow}
        </>
      ) : (
        areaPagesRow
      ),
    [largeText, spaceSwitch, areaPagesRow],
  );
  // The row is drawn only for a button: an empty row was the strip above the title on More and
  // beside the tablet sidebar, once the theme button that filled it moved to the menu.
  const hasButtons =
    onBack !== undefined ||
    onOpenMenu !== undefined ||
    barSwitch !== undefined ||
    showPause ||
    help !== undefined;
  // A header measured too tall for this title, text size and window keeps its title out until one
  // of them changes (without the title it is shorter, so measuring again would bring it back).
  const fitKey = `${textScale}\0${width}\0${height}\0${title}`;
  const [tooTallFor, setTooTallFor] = useState<string | null>(null);
  const mayFold = !useTitleKept(routeKey) && hasButtons;
  const titleScrolls =
    routeKey !== undefined &&
    title !== "" &&
    (mayFold || titleAlwaysScrolls || largeTitle || largeText || tooTallFor === fitKey);
  // Before the first paint, so the page is never drawn once without its title.
  useLayoutEffect(() => {
    if (routeKey !== undefined) {
      setScrollingTitle(routeKey, titleScrolls ? title : null, {
        orbArea: orbs,
        large: largeTitle,
        underButtons: mayFold,
        areaPages,
      });
    }
  }, [routeKey, title, titleScrolls, orbs, largeTitle, mayFold, areaPages]);
  useLayoutEffect(
    () => () => {
      if (routeKey !== undefined) {
        setScrollingTitle(routeKey, null);
      }
    },
    [routeKey],
  );
  const folds = titleScrolls && mayFold;
  // The line under the header waits for the title to pass it, as does a larger title's with no button.
  const lineWaits = folds || (titleScrolls && largeTitle);
  const folded = useTitleFolded(routeKey) && lineWaits;
  const onLayout = (event: LayoutChangeEvent) => {
    if (titleScrolls || routeKey === undefined) {
      return;
    }
    if (event.nativeEvent.layout.height > height * HEADER_MAX_SHARE) {
      setTooTallFor(fitKey);
    }
  };
  // A resized iPad window has its own buttons in this corner: the bar's row starts past them, as
  // the platform's bars do; with no row, the title starts under them.
  const windowControls = useWindowControlsRoom();
  return (
    <SafeArea
      edges={["top", "right", "left"]}
      style={[
        styles.bar,
        lineWaits ? styles.barOverTitle : null,
        hasButtons ? null : { paddingTop: windowControls.top },
      ]}
      onLayout={onLayout}
      testID="header-shell"
    >
      {hasButtons ? (
        <View
          testID="header-bar"
          style={[
            styles.row,
            onBack ? styles.rowWithBack : null,
            // With no Back button the name starts where the title under it did, on the page's column.
            onBack
              ? null
              : {
                  paddingLeft: Math.max(
                    theme.spacing["page.gutter.sm"],
                    side - windowControls.left,
                  ),
                },
            { marginLeft: windowControls.left },
          ]}
        >
          {onBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={BACK}
              testID="header-back"
              style={styles.menu}
              onPress={onBack}
            >
              <Icon name="chevron-left" color="primary" />
            </Pressable>
          ) : null}
          {barSwitch ? <View style={styles.switch}>{barSwitch}</View> : null}
          {folds && !largeText && !barSwitch ? (
            <ShownWhenFolded folded={folded} style={styles.barTitle} testID="header-bar-title">
              <Text textStyle="heading.sm" truncate>
                {title}
              </Text>
            </ShownWhenFolded>
          ) : (
            <View style={styles.spacer} />
          )}
          {/* Web's Pause motion, first in the bar's actions: only where orbs move, and gone while
              the phone already asks for reduced motion or the orbs draw plain, when nothing moves. */}
          {showPause ? (
            <PauseMotionButton paused={motion.chosen} onChange={motion.setChosen} />
          ) : null}
          {/* The page's own help, after Pause motion (the bar's first action, as web's) and before
              the menu, which opens somewhere else. */}
          {help ? <PageHelp page={help} /> : null}
          {onOpenMenu ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={OPEN_MENU}
              testID="header-menu"
              style={styles.menu}
              onPress={onOpenMenu}
            >
              <Icon name="menu" color="primary" />
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {/* A page with no name (an unknown link) has no heading, not an empty one. */}
      {titleScrolls || !areaPages ? null : (
        <PageSideContext.Provider value={side}>{areaPages}</PageSideContext.Provider>
      )}
      {title && !titleScrolls ? (
        <PageTitle
          title={title}
          orbArea={orbs}
          // Whatever is under the header is not behind it, so they end inside the header.
          bubbles={titleBubbles({
            width,
            side,
            opensWithCard: false,
            toWords:
              titleLineHeight(theme, Math.min(textScale, 1)) + styles.titleBlock.marginBottom,
          })}
          testID="header-title-block"
          style={[styles.titleBlock, hasButtons ? styles.titleBlockUnderButtons : null]}
        />
      ) : null}
      {lineWaits ? (
        <ShownWhenFolded folded={folded} style={styles.line} testID="header-line" />
      ) : null}
    </SafeArea>
  );
}
