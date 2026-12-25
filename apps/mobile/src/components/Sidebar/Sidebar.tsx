import type { QuickActionKey } from "@flump/api-contract";
import { APP_NAME } from "@flump/copy/brand";
import { APP_SEARCH } from "@flump/copy/help/appSearch";
import { WAITING_IMPORTS } from "@flump/copy/importsWaiting";
import { EXAMPLE_LEAVE } from "@flump/copy/menuWords";
import { PLAN } from "@flump/copy/plan";
import { SETTINGS } from "@flump/copy/settings";
import { useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import type { ComponentRef, ReactNode } from "react";
import { Platform, ScrollView, View } from "react-native";
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { SIGN_OUT } from "../../copy/auth";
import { SEND_FEEDBACK, SIDEBAR } from "../../copy/navigation";
import { focusScreenReader } from "../../device/focusScreenReader";
import { SafeArea } from "../../device/safeArea";
import { useHardwareBack } from "../../device/useHardwareBack";
import { useExample } from "../../navigation/exampleMode";
import {
  HOME_TAB_ITEM,
  MORE_FOOTER,
  MORE_GROUPS,
  TOOLS_AND_GUIDES,
} from "../../navigation/navItems";
import type { MorePage } from "../../navigation/navItems";
import { groupHolding } from "../../navigation/pageSwitches";
import type { MoreEntry } from "../../navigation/pageSwitches";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { pressedStyle } from "../Button/Button.styles";
import { FlumpLogo } from "../FlumpLogo/FlumpLogo";
import { Icon, PlainIcons } from "../Icon/Icon";
import type { IconName } from "../Icon/iconNames";
import { IconTile } from "../IconTile/IconTile";
import { PlusTag } from "../PlusTag/PlusTag";
import { Pressable } from "../Pressable/Pressable";
import type { PressableRef } from "../Pressable/Pressable";
import { RIPPLE_ALPHA } from "../QuickActionsButton/QuickActionsButton.styles";
import { QuickActionsMenu } from "../QuickActionsMenu/QuickActionsMenu";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { ThemeSwitch } from "../ThemeSwitch/ThemeSwitch";
import { TokenGradient } from "../TokenGradient/TokenGradient";
import {
  createMenuAreaPadding,
  createStyles,
  RAIL_STAMP_SIZE,
  ROW_STAMP_SIZE,
  hasMoreAbove,
  hasMoreBelow,
  listFadeSolidFrom,
  shouldPinAccount,
  sidebarColumnWidth,
} from "./Sidebar.styles";
import type { SidebarHeights } from "./Sidebar.styles";

/** What the plus menu holds for the focused page, as the sidebar's Add shows it. */
interface SidebarMenuContents {
  readonly pageActions: ReadonlyArray<{
    readonly id: string;
    readonly label: string;
    readonly onPress: () => void;
  }>;
  readonly quickActions: ReadonlyArray<QuickActionKey>;
}

export interface SidebarProps {
  /**
   * Whether the sidebar shows (a window at least 600 wide, not in a full-screen flow). Hidden, the
   * pages fill the frame; they stay the same child either way, so nothing they hold is lost.
   */
  shown: boolean;
  /** The pages beside it. */
  children: ReactNode;
  /** The switched-on pages in web's groups (`moreEntries` with nothing on a bar). */
  entries: ReadonlyArray<MoreEntry>;
  /**
   * The pages, or whether there is a business to switch to, are not known yet. The switch, Add,
   * Home, the pages and the footer then wait, as the tab bar does, and come together: any of them
   * drawn first would move, under a quick tap, as the rest came.
   */
  waiting?: boolean;
  /**
   * The footer rows (`moreFooterEntries`): all of More's footer by default, less any whose area is
   * not open to this person yet (rollout flags).
   */
  footerPages?: ReadonlyArray<MorePage>;
  /** How many imports wait for review, shown on the Imports row. */
  waitingImports?: number;
  /** Marks Connect AI as part of Flump Plus (`isPlusTagged`). */
  plusTagged?: boolean;
  /** The current place's key (`sidebarPlace`): "home", a page's key, "settings", "profile". */
  currentKey: string | null;
  /**
   * Whether the path is the current row's own page, not a page under it (`/accounts/history`,
   * `/settings/security`). There a tap on the current row does nothing; under it, the tap goes
   * back to the row's own page.
   */
  currentAtRoot: boolean;
  /** Opens a place by its key: "home", a page's, a footer row's or "profile". */
  onOpen: (key: string) => void;
  /** The person's full name for the Profile row, or null/empty to show "Profile". */
  profileName?: string | null;
  /** Whether the person has Flump Plus: the tag by the logo. */
  hasPlusLook?: boolean;
  onSendFeedback: () => void;
  onSearch?: () => void;
  /** Asks first (SessionGate's confirmation). */
  onSignOut: () => void;
  /**
   * The focused page's menu, or null where the plus would be hidden (offline, the keyboard open,
   * the profile not read yet, a page with no plus): then there is no Add.
   */
  menu: SidebarMenuContents | null;
  onQuickAction: (key: QuickActionKey) => void;
  /** "Choose quick actions": Settings at the picker. Left out inside a business. */
  onChooseQuickActions?: () => void;
  /** Personal or business, under the app's name, for a person with a business. */
  spaceSwitch?: ReactNode;
  /** Starts with the menu open (the dev gallery). */
  initiallyMenuOpen?: boolean;
  /** Collapsed to a strip of icons, one for each area (web's collapsed side menu). */
  rail?: boolean;
  onRailChange: (rail: boolean) => void;
}

/**
 * The cue at an edge of the scroll list while more of the list is past it. At the `bottom` it
 * covers the last points above the pinned rows: the rows fade into the sidebar's face, so a row
 * cut at the list's edge reads as the list going on, not as a stray strip over the pinned rows'
 * hairline (as the tab bar's edge fades). At the `top`, shown once the list is scrolled down, it
 * is solid at the viewport's top edge (clear of the status bar) and clears downward, so rows leave under it without a
 * hard cut. Decoration only: it takes no touches and is hidden from screen readers.
 */
function ListEndFade({
  edge,
  color,
  solidFrom = 0,
  style,
}: {
  edge: "top" | "bottom";
  color: string;
  /** The bottom fade's solid start; the top fade is solid at its edge. */
  solidFrom?: number;
  style: object;
}) {
  // Svg's Defs hands props to its children, so the stops are direct children, not fragments.
  const stops =
    edge === "top"
      ? [
          { offset: "0", opacity: "1" },
          { offset: "1", opacity: "0" },
        ]
      : [
          { offset: "0", opacity: "0" },
          { offset: String(solidFrom), opacity: "1" },
          { offset: "1", opacity: "1" },
        ];
  const id = `sidebar-fade-${useId().replaceAll(/[^A-Za-z0-9_-]/g, "")}`;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={style}
      testID={edge === "top" ? "sidebar-list-top-fade" : "sidebar-list-fade"}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            {stops.map((stop) => (
              <Stop
                key={stop.offset}
                offset={stop.offset}
                stopColor={color}
                stopOpacity={stop.opacity}
              />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

interface RowProps {
  label: string;
  icon: IconName;
  current?: boolean;
  /** The row's own page is open (not one under it): a tap does nothing. */
  here?: boolean;
  inGroup?: boolean;
  /** Its stamp alone; the name is for screen readers. */
  rail?: boolean;
  /** What waits there, "2 waiting", or in an example the plan the page is part of. */
  waiting?: string;
  accessibilityLabel?: string;
  accessibilityRole?: "link" | "button";
  testID: string;
  onPress: () => void;
}

/**
 * One place in the sidebar: its stamp and name, 48 high at least (Pressable), the current one
 * filled. A tap opens the place, unless its own page is already open.
 */
function Row({
  label,
  icon,
  current = false,
  here = false,
  inGroup = false,
  rail = false,
  waiting,
  accessibilityLabel,
  accessibilityRole = "link",
  testID,
  onPress,
}: RowProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={
        rail
          ? [accessibilityLabel ?? label, waiting].filter(Boolean).join(", ")
          : accessibilityLabel
      }
      accessibilityState={{ selected: current }}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        inGroup ? styles.rowInGroup : null,
        rail ? styles.rowRail : null,
        current ? styles.rowCurrent : pressed ? styles.rowPressed : null,
      ]}
      onPress={() => {
        if (!here) {
          onPress();
        }
      }}
    >
      <IconTile
        name={icon}
        tone={current ? "neutral" : "teal"}
        size={rail ? RAIL_STAMP_SIZE : ROW_STAMP_SIZE}
        testID={`${testID}-tile`}
      />
      {rail ? null : (
        <Text
          textStyle="label.md"
          wholeWords
          style={[styles.label, current ? styles.labelCurrent : null]}
        >
          {label}
        </Text>
      )}
      {waiting && !rail ? (
        <StatusBadge label={waiting} tone="info" testID={`${testID}-badge`} />
      ) : null}
    </Pressable>
  );
}

/**
 * The tablet sidebar (tablet plan, piece 2, the approved mock-up of 11 December 2026), in place of
 * the tab bar from 600 points wide: the Flump logo and name; Add, which opens the plus's menu for
 * the page in view; Home; every page the person has switched on in web's groups and names (a group
 * left with one page is one row, as in More); then Accounts, Tools and guides (one group) and
 * Settings, the colour theme switch (as on a phone's More), the person's Profile row, Send feedback and Sign out.
 * One group is open at a time: the one holding the current page starts open, and opens again when
 * the current page moves into it. The current row is announced as selected and drawn in the primary
 * subtle fill and primary ink; closed, the group holding it is drawn and announced so in its
 * place. A tap on the current row does nothing on its own page and goes back to it from a page
 * under it. The theme switch, Profile, Send feedback and Sign out stay pinned below the scrolling
 * list, so they stay in view when groups open and the list's fading foot never cuts the switch in
 * half (the page rows scroll at the end of the list); where the other rows do not all fit above that
 * block with the groups folded (a tablet on its side, or large text), it drops to the end of the
 * scroll list, after the page rows, so the whole sidebar scrolls together (`shouldPinAccount`). While pinned, the list's foot fades over its last 48 points (the
 * last 16 solid) while more of it is below, and its top fades over 24 points (solid at the top edge)
 * while it is scrolled down (`ListEndFade`); the scroll viewport has its own clearance below the status
 * bar, so scrolled rows stop short of it. The menu opens beside the sidebar over a scrim, at
 * once with no animation, with a screen reader's focus on its title; it closes with Close, a tap on the
 * scrim, Android's back button or the iOS escape gesture, and focus then goes back to Add.
 *
 * The button beside the name collapses it to a strip of icons (`rail`), as web's: one for each
 * area, which opens the area's first page, and one for each page outside an area, Imports only
 * while one waits. The names are then for screen readers, and the theme switch waits in the open
 * menu and in Settings.
 */
export function Sidebar({
  shown,
  children,
  entries,
  waiting = false,
  footerPages = MORE_FOOTER,
  waitingImports = 0,
  hasPlusLook = false,
  plusTagged = false,
  currentKey,
  currentAtRoot,
  onOpen,
  profileName,
  onSendFeedback,
  onSearch,
  onSignOut,
  menu,
  onQuickAction,
  onChooseQuickActions,
  spaceSwitch,
  initiallyMenuOpen = false,
  rail = false,
  onRailChange,
}: SidebarProps) {
  const example = useExample();
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const insets = useContext(SafeAreaInsetsContext);
  // As wide as its names need at the person's text size, so they never break inside a word.
  // `useTextScale`: the window's text size in the app, the preview's in the gallery and tests.
  const width = sidebarColumnWidth(useTextScale(), rail);
  const columnWidth = useMemo(() => ({ width }), [width]);
  const menuAreaPadding = useMemo(
    () => createMenuAreaPadding(theme, insets, width),
    [theme, insets, width],
  );
  const trimmedName = profileName?.trim();

  const tools = footerPages.filter((page) => TOOLS_AND_GUIDES.pageKeys.has(page.key));
  const currentGroup =
    currentKey !== null && tools.some((page) => page.key === currentKey)
      ? TOOLS_AND_GUIDES.key
      : groupHolding(entries, currentKey);
  // One group open at a time, as in web's menu: a long list of open groups was too busy.
  const [openGroup, setOpenGroup] = useState(currentGroup);
  // Moving to a page in another group opens that group and folds the last one.
  const [openedFor, setOpenedFor] = useState(currentGroup);
  if (openedFor !== currentGroup) {
    setOpenedFor(currentGroup);
    setOpenGroup(currentGroup);
  }

  const [menuOpen, setMenuOpen] = useState(initiallyMenuOpen);
  // The menu cannot outlive Add: set back as Add goes, so Add drawn again later starts closed.
  const offered = shown && menu !== null && !waiting;
  if (!offered && menuOpen) {
    setMenuOpen(false);
  }
  const open = offered && menuOpen;
  const addRef = useRef<PressableRef>(null);
  const titleRef = useRef<ComponentRef<typeof View>>(null);
  const refocus = useRef(false);
  const dismiss = useCallback(() => {
    refocus.current = true;
    setMenuOpen(false);
  }, []);
  const toggleMenu = () => (open ? dismiss() : setMenuOpen(true));
  const choose = (run: () => void) => {
    refocus.current = false;
    setMenuOpen(false);
    run();
  };
  useEffect(() => {
    if (open) {
      focusScreenReader(titleRef.current);
      return;
    }
    if (refocus.current) {
      refocus.current = false;
      focusScreenReader(addRef.current);
    }
  }, [open]);
  useHardwareBack(open ? dismiss : null);

  /** The props marking the row for `key` as the current place, and whether its own page is open. */
  const place = (key: string) => {
    const current = key === currentKey;
    return { current, here: current && currentAtRoot };
  };

  /** Imports with nothing waiting, and not in view. */
  const isImportsAtRest = (key: string) =>
    key === "imports" && waitingImports === 0 && currentKey !== key;

  const heights = useRef<SidebarHeights>({
    column: 0,
    account: 0,
    brand: 0,
    add: 0,
    pages: 0,
    footer: 0,
    openGroup: 0,
  });
  // The open group's rows are drawn but not measured, so its part's height and theirs do not match
  // yet. One layout's events also arrive part by part; React draws only the last answer of a batch.
  const awaitingGroup = useRef(false);
  const [pinAccount, setPinAccount] = useState(true);
  const measured = useCallback(
    (part: keyof SidebarHeights, event: LayoutChangeEvent) => {
      const height = Math.round(event.nativeEvent.layout.height);
      heights.current = { ...heights.current, [part]: height };
      if (part === "openGroup") {
        awaitingGroup.current = false;
      }
      if (!awaitingGroup.current) {
        setPinAccount(shouldPinAccount(heights.current, theme.spacing));
      }
    },
    [theme.spacing],
  );
  const openGroupRef = useCallback((rows: ComponentRef<typeof View> | null) => {
    heights.current = { ...heights.current, openGroup: 0 };
    awaitingGroup.current = rows !== null;
  }, []);

  // Whether the scroll list runs on below its visible part: then its foot fades (`ListEndFade`).
  const listSize = useRef({ viewport: 0, content: 0, offset: 0 });
  const [moreBelow, setMoreBelow] = useState(false);
  // Whether it is scrolled down: then its top fades too.
  const [moreAbove, setMoreAbove] = useState(false);
  const syncMoreBelow = useCallback(() => {
    const { viewport, content, offset } = listSize.current;
    const next = hasMoreBelow(viewport, content, offset);
    setMoreBelow((prev) => (prev === next ? prev : next));
    const above = hasMoreAbove(offset);
    setMoreAbove((prev) => (prev === above ? prev : above));
  }, []);
  const onListLayout = useCallback(
    (event: LayoutChangeEvent) => {
      listSize.current.viewport = event.nativeEvent.layout.height;
      syncMoreBelow();
    },
    [syncMoreBelow],
  );
  const onListContentSize = useCallback(
    (_width: number, height: number) => {
      listSize.current.content = height;
      syncMoreBelow();
    },
    [syncMoreBelow],
  );
  const onListScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      listSize.current.offset = event.nativeEvent.contentOffset.y;
      syncMoreBelow();
    },
    [syncMoreBelow],
  );

  const pageRow = (page: Pick<MorePage, "key" | "label" | "icon">, inGroup: boolean) => (
    <Row
      key={page.key}
      label={page.label}
      icon={page.icon}
      waiting={
        page.key === "imports" && waitingImports > 0
          ? WAITING_IMPORTS.badge(waitingImports)
          : page.key === "connectAi" && plusTagged
            ? PLAN.plusName
            : undefined
      }
      {...place(page.key)}
      inGroup={inGroup}
      rail={rail}
      testID={`sidebar-row-${page.key}`}
      onPress={() => onOpen(page.key)}
    />
  );

  /** A group: its heading, which opens and folds it, then its pages while open. */
  const groupRows = (
    group: { readonly key: string; readonly label: string; readonly icon: IconName },
    pages: ReadonlyArray<MorePage>,
  ) => {
    const [first] = pages;
    if (rail && first) {
      return (
        <Row
          key={group.key}
          label={group.label}
          icon={group.icon}
          current={group.key === currentGroup}
          here={place(first.key).here}
          rail
          testID={`sidebar-area-${group.key}`}
          onPress={() => onOpen(first.key)}
        />
      );
    }
    const groupOpen = openGroup === group.key;
    // Closed over the current page, the heading is marked in its place, as the row
    // would be, so the current page always shows.
    const holdsCurrent = !groupOpen && group.key === currentGroup;
    return (
      <View key={group.key}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{
            expanded: groupOpen,
            selected: holdsCurrent,
          }}
          testID={`sidebar-group-${group.key}`}
          style={({ pressed }) => [
            styles.row,
            holdsCurrent ? styles.rowCurrent : pressed ? styles.rowPressed : null,
          ]}
          onPress={() => setOpenGroup(groupOpen ? null : group.key)}
        >
          <IconTile
            name={group.icon}
            tone={holdsCurrent ? "neutral" : "teal"}
            size={ROW_STAMP_SIZE}
            testID={`sidebar-group-${group.key}-tile`}
          />
          <Text
            textStyle="label.md"
            wholeWords
            style={[styles.label, holdsCurrent ? styles.labelCurrent : null]}
          >
            {group.label}
          </Text>
          <View style={groupOpen ? styles.chevronOpen : styles.chevron}>
            <Icon name="chevron-right" color="secondary" />
          </View>
        </Pressable>
        {groupOpen ? (
          <View
            ref={openGroupRef}
            onLayout={(event) => measured("openGroup", event)}
            testID="sidebar-open-group"
          >
            {pages.map((page) => pageRow(page, true))}
          </View>
        ) : null}
      </View>
    );
  };

  // The theme switch, Profile, Send feedback and Sign out: pinned below the scroll list, or at the
  // end of it. One block measured wherever it is, so the pin decision follows its height in both places.
  const accountRows = (
    <View
      style={styles.accountRows}
      onLayout={(event) => measured("account", event)}
      testID="sidebar-account-rows"
    >
      {/* The colour theme, in the menu as on a phone's More, not over the pages. */}
      {rail ? null : (
        <View style={styles.theme}>
          <ThemeSwitch testID="sidebar-theme" />
        </View>
      )}
      <Row
        label={trimmedName || SETTINGS.profile}
        // Read as "Profile, Sam Taylor", so a name alone never hides where the row goes.
        accessibilityLabel={trimmedName ? `${SETTINGS.profile}, ${trimmedName}` : undefined}
        icon="user-round"
        rail={rail}
        {...place("profile")}
        testID="sidebar-row-profile"
        onPress={() => onOpen("profile")}
      />
      {/* Feedback is sent from an account. */}
      {example ? null : (
        <Row
          label={SEND_FEEDBACK}
          icon="inbox"
          rail={rail}
          testID="sidebar-send-feedback"
          onPress={onSendFeedback}
        />
      )}
      <Row
        label={example ? EXAMPLE_LEAVE : SIGN_OUT}
        icon="log-out"
        rail={rail}
        accessibilityRole="button"
        testID="sidebar-sign-out"
        onPress={onSignOut}
      />
    </View>
  );

  return (
    <View style={styles.frame}>
      <View
        style={styles.beside}
        // While the menu is open only it is read, so focus stays in it.
        accessibilityElementsHidden={open}
        importantForAccessibility={open ? "no-hide-descendants" : "auto"}
        testID="sidebar-frame"
      >
        {shown ? (
          // `vertical`: in a resized iPad window the list starts under the window's own buttons.
          <SafeArea
            edges={["top", "bottom", "left"]}
            cornerAdaptation="vertical"
            style={styles.sidebar}
            testID="sidebar"
          >
            <View
              style={[styles.column, columnWidth]}
              onLayout={(event) => measured("column", event)}
              testID="sidebar-column"
            >
              <View style={styles.scrollViewport}>
                <ScrollView
                  style={styles.scroll}
                  contentContainerStyle={styles.list}
                  scrollEventThrottle={16}
                  onLayout={onListLayout}
                  onContentSizeChange={onListContentSize}
                  onScroll={onListScroll}
                  testID="sidebar-list"
                >
                  <View
                    style={[styles.brand, rail ? styles.brandRail : null]}
                    onLayout={(event) => measured("brand", event)}
                    testID="sidebar-brand"
                  >
                    {/* The button is above the switch, which comes later, so it never moves. */}
                    <View style={[styles.brandRow, rail ? styles.brandRowRail : null]}>
                      <FlumpLogo size="sm" />
                      {rail ? null : (
                        <View style={styles.brandName}>
                          <Text textStyle="heading.sm">{APP_NAME}</Text>
                          {hasPlusLook ? <PlusTag /> : null}
                        </View>
                      )}
                      <Pressable
                        accessibilityLabel={rail ? SIDEBAR.expand : SIDEBAR.collapse}
                        accessibilityState={{ expanded: !rail }}
                        style={({ pressed }) => [
                          styles.toggle,
                          rail ? null : styles.toggleAtEnd,
                          pressed ? styles.rowPressed : null,
                        ]}
                        testID="sidebar-toggle"
                        onPress={() => onRailChange(!rail)}
                      >
                        <Icon name={rail ? "chevron-right" : "chevron-left"} />
                      </Pressable>
                    </View>
                    {spaceSwitch ? (
                      <View style={styles.space} testID="sidebar-space">
                        {spaceSwitch}
                      </View>
                    ) : null}
                  </View>
                  {offered ? (
                    <View onLayout={(event) => measured("add", event)} testID="sidebar-add-place">
                      {rail ? (
                        <Pressable
                          ref={addRef}
                          accessibilityLabel={SIDEBAR.add}
                          accessibilityState={{ expanded: open }}
                          quietState
                          android_ripple={{
                            color: theme.colors["primary.foreground"],
                            alpha: RIPPLE_ALPHA,
                            foreground: true,
                          }}
                          style={({ pressed }) => [
                            styles.addRail,
                            pressedStyle(pressed, Platform.OS),
                          ]}
                          testID="sidebar-add"
                          onPress={toggleMenu}
                        >
                          <TokenGradient name="buttonPrimary" borderRadius={theme.radii.full} />
                          <PlainIcons>
                            <Icon name="plus" color="onPrimary" />
                          </PlainIcons>
                        </Pressable>
                      ) : (
                        <Button
                          ref={addRef}
                          label={SIDEBAR.add}
                          accessibilityState={{ expanded: open }}
                          quietState
                          style={styles.add}
                          testID="sidebar-add"
                          onPress={toggleMenu}
                        />
                      )}
                    </View>
                  ) : null}
                  <View
                    style={styles.rows}
                    onLayout={(event) => measured("pages", event)}
                    testID="sidebar-pages"
                  >
                    {onSearch && !waiting ? (
                      <Row
                        label={APP_SEARCH.title}
                        icon="search"
                        {...place("search")}
                        rail={rail}
                        testID="sidebar-row-search"
                        onPress={onSearch}
                      />
                    ) : null}
                    {waiting ? null : (
                      <Row
                        label={HOME_TAB_ITEM.label}
                        icon={HOME_TAB_ITEM.icon}
                        {...place("home")}
                        rail={rail}
                        testID="sidebar-row-home"
                        onPress={() => onOpen("home")}
                      />
                    )}
                    {entries.map((entry) => {
                      if (entry.kind === "row") {
                        return (
                          <Row
                            key={entry.key}
                            label={entry.label}
                            icon={entry.icon}
                            {...place(entry.pageKey)}
                            rail={rail}
                            testID={`sidebar-row-${entry.pageKey}`}
                            onPress={() => onOpen(entry.pageKey)}
                          />
                        );
                      }
                      const icon: IconName =
                        MORE_GROUPS.find((group) => group.key === entry.key)?.icon ?? "folder";
                      return groupRows({ key: entry.key, label: entry.label, icon }, entry.pages);
                    })}
                  </View>
                  <View style={styles.spacer} />
                  {waiting && pinAccount ? null : (
                    <View style={styles.footer} testID="sidebar-footer">
                      <View
                        style={styles.rows}
                        onLayout={(event) => measured("footer", event)}
                        testID="sidebar-footer-rows"
                      >
                        {(waiting ? [] : footerPages).map((page) =>
                          page === tools[0]
                            ? groupRows(TOOLS_AND_GUIDES, tools)
                            : tools.includes(page) || (rail && isImportsAtRest(page.key))
                              ? null
                              : pageRow(page, false),
                        )}
                      </View>
                      {pinAccount ? null : accountRows}
                    </View>
                  )}
                </ScrollView>
                {moreAbove ? (
                  <ListEndFade
                    edge="top"
                    color={theme.colors["surface.card"]}
                    style={styles.listTopFade}
                  />
                ) : null}
                {pinAccount && moreBelow ? (
                  <ListEndFade
                    edge="bottom"
                    color={theme.colors["surface.card"]}
                    solidFrom={listFadeSolidFrom(theme.spacing)}
                    style={styles.listFade}
                  />
                ) : null}
              </View>
              {pinAccount ? (
                <View style={[styles.footer, styles.footerPinned]} testID="sidebar-pinned">
                  {accountRows}
                </View>
              ) : null}
            </View>
          </SafeArea>
        ) : null}
        <View style={styles.pages}>{children}</View>
      </View>
      {open ? (
        <View style={styles.layer} testID="sidebar-menu-layer">
          <Pressable
            accessible={false}
            style={styles.scrim}
            testID="sidebar-menu-scrim"
            onPress={dismiss}
          >
            {null}
          </Pressable>
          <View
            pointerEvents="box-none"
            style={[styles.menuArea, menuAreaPadding]}
            testID="sidebar-menu-place"
          >
            <View
              accessibilityViewIsModal
              onAccessibilityEscape={dismiss}
              style={styles.menuBox}
              testID="sidebar-menu-area"
            >
              {menu ? (
                <QuickActionsMenu
                  pageActions={menu.pageActions}
                  quickActions={menu.quickActions}
                  titleRef={titleRef}
                  onPageAction={(id) =>
                    choose(() => menu.pageActions.find((action) => action.id === id)?.onPress())
                  }
                  onQuickAction={(key) => choose(() => onQuickAction(key))}
                  onChoose={onChooseQuickActions ? () => choose(onChooseQuickActions) : undefined}
                  onClose={dismiss}
                />
              ) : null}
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}
