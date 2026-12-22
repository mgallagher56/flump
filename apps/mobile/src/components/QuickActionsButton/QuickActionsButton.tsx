import type { QuickActionKey } from "@flump/api-contract";
import { easings } from "@flump/tokens/native";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentRef } from "react";
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Easing,
  findNodeHandle,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { QUICK_ACTIONS_MENU } from "../../copy/navigation";
import { useScreenReaderOn } from "../../device/useScreenReaderOn";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Icon, PlainIcons } from "../Icon/Icon";
import { Pressable } from "../Pressable/Pressable";
import type { PressableRef } from "../Pressable/Pressable";
import { QuickActionsMenu } from "../QuickActionsMenu/QuickActionsMenu";
import { TokenGradient } from "../TokenGradient/TokenGradient";
import { createStyles, QUICK_ACTIONS_BUTTON_SIZE, RIPPLE_ALPHA } from "./QuickActionsButton.styles";

export interface QuickActionsButtonProps {
  /** The page's own main actions, shown under "On this page". */
  pageActions: ReadonlyArray<{
    readonly id: string;
    readonly label: string;
    readonly onPress: () => void;
  }>;
  /** "Your quick actions", already resolved (switched-off pages and repeats left out). */
  quickActions: ReadonlyArray<QuickActionKey>;
  onQuickAction: (key: QuickActionKey) => void;
  /** "Choose quick actions": Settings at the picker. */
  onChoose: () => void;
  /** How far the plus's bottom edge sits above the layer's bottom (clear of the tab bar). */
  bottom: number;
  /** The page is being scrolled down: the plus fades out of the way until it stops or turns. */
  away?: boolean;
  /** Told when the menu opens and closes, so the host can hide the page from screen readers. */
  onOpenChange?: (open: boolean) => void;
  /** Starts open (the dev gallery). */
  initiallyOpen?: boolean;
}

/** Moves a screen reader's focus to `view`, or sends the focus event where there is no handle. */
function focus(view: ComponentRef<typeof View> | null) {
  if (!view) {
    return;
  }
  const node = findNodeHandle(view);
  if (node != null) {
    AccessibilityInfo.setAccessibilityFocus(node);
  } else {
    AccessibilityInfo.sendAccessibilityEvent(view, "focus");
  }
}

/**
 * The round plus above the tab bar (Marc, 10 Dec 2026 build spec), drawn over the page in a layer
 * that lets touches through: 56 points, the filled primary look with its lit face, named "Quick
 * actions" and saying whether its menu is open. Pressing it opens `QuickActionsMenu` above it over
 * a scrim, at once with no animation (so reduced motion has nothing to stop). A screen reader's
 * focus moves to the menu's title. The menu closes with Close, the plus again, a tap on the scrim,
 * Android's back button or the iOS escape gesture, and focus then goes back to the plus. Choosing
 * an item closes the menu first, then runs it.
 */
export function QuickActionsButton({
  pageActions,
  quickActions,
  onQuickAction,
  onChoose,
  bottom,
  away = false,
  onOpenChange,
  initiallyOpen = false,
}: QuickActionsButtonProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const insets = useContext(SafeAreaInsetsContext);
  const right = theme.spacing["page.gutter.sm"] + (insets?.right ?? 0);
  const [open, setOpen] = useState(initiallyOpen);
  const plusRef = useRef<PressableRef>(null);
  const titleRef = useRef<ComponentRef<typeof View>>(null);
  // Where focus goes once the menu has closed: back to the plus after a dismiss, nowhere after a
  // choice (the next page takes it).
  const refocus = useRef(false);

  const told = useRef(onOpenChange);
  useEffect(() => {
    told.current = onOpenChange;
  }, [onOpenChange]);
  const setMenu = useCallback((next: boolean) => {
    setOpen(next);
    told.current?.(next);
  }, []);
  const dismiss = useCallback(() => {
    refocus.current = true;
    setMenu(false);
  }, [setMenu]);
  const choose = (run: () => void) => {
    refocus.current = false;
    setMenu(false);
    run();
  };

  useEffect(() => {
    if (open) {
      focus(titleRef.current);
      return;
    }
    if (refocus.current) {
      refocus.current = false;
      focus(plusRef.current);
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      dismiss();
      return true;
    });
    return () => subscription.remove();
  }, [open, dismiss]);

  // Never while it holds focus: a keyboard or switch user would lose their place. Nor with a screen
  // reader on, whose own scrolling would otherwise make a control it can reach go blank.
  const [focused, setFocused] = useState(false);
  const readerOn = useScreenReaderOn();
  const hidden = away && !open && !focused && !readerOn;
  const { system, chosen } = useMotionPreference();
  const fades = system === false && !chosen;
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const run = Animated.timing(opacity, {
      toValue: hidden ? 0 : 1,
      duration: fades ? theme.durations.fast : 0,
      easing: Easing.bezier(...easings.standard),
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [hidden, fades, opacity, theme]);

  return (
    <View pointerEvents="box-none" style={styles.layer} testID="quick-actions">
      {open ? (
        <>
          <Pressable
            accessible={false}
            focusable={false}
            style={styles.scrim}
            testID="quick-actions-scrim"
            onPress={dismiss}
          >
            {null}
          </Pressable>
          <View
            pointerEvents="box-none"
            style={[
              styles.menuArea,
              {
                paddingTop: (insets?.top ?? 0) + theme.spacing["4"],
                paddingBottom: bottom + QUICK_ACTIONS_BUTTON_SIZE + theme.spacing["3"],
              },
            ]}
          >
            <View
              accessibilityViewIsModal
              onAccessibilityEscape={dismiss}
              style={styles.menuBox}
              testID="quick-actions-menu-area"
            >
              <QuickActionsMenu
                pageActions={pageActions}
                quickActions={quickActions}
                titleRef={titleRef}
                onPageAction={(id) =>
                  choose(() => pageActions.find((action) => action.id === id)?.onPress())
                }
                onQuickAction={(key) => choose(() => onQuickAction(key))}
                onChoose={() => choose(onChoose)}
                onClose={dismiss}
              />
            </View>
          </View>
        </>
      ) : null}
      {/* Faded out, a touch goes to the page under the plus. */}
      <Animated.View
        pointerEvents={hidden ? "none" : "box-none"}
        style={[StyleSheet.absoluteFill, { opacity }]}
        testID="quick-actions-plus-layer"
      >
        <Pressable
          ref={plusRef}
          accessibilityLabel={QUICK_ACTIONS_MENU.button}
          accessibilityState={{ expanded: open }}
          testID="quick-actions-button"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          // Not borderless: with no mask Android projects the ripple onto a parent, and with it the
          // whole background layer it sits in, so the plus lost its fill. Not in the background
          // either: its mask is square, and the background is not clipped to the circle, so it lit
          // the corners. Drawn over the face instead, where the plus's own clip keeps it round.
          android_ripple={{
            color: theme.colors["primary.foreground"],
            alpha: RIPPLE_ALPHA,
            foreground: true,
          }}
          style={({ pressed }) => [
            styles.plus,
            { right, bottom },
            pressed ? styles.plusPressed : null,
          ]}
          onPress={() => (open ? dismiss() : setMenu(true))}
        >
          <TokenGradient name="buttonPrimary" borderRadius={QUICK_ACTIONS_BUTTON_SIZE / 2} />
          <PlainIcons>
            <Icon name="plus" color="onPrimary" />
          </PlainIcons>
        </Pressable>
      </Animated.View>
    </View>
  );
}
