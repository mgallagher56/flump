import { Children, isValidElement, useEffect, useMemo, useRef } from "react";
import type { ComponentRef, ReactNode, Ref } from "react";
// The one place raw React Native pressables are allowed (no-restricted-imports in .oxlintrc.json).
import {
  AccessibilityInfo,
  Platform,
  Pressable as NativePressable,
  StyleSheet,
} from "react-native";
import type {
  AccessibilityState,
  PressableProps as NativePressableProps,
  PressableStateCallbackType,
  StyleProp,
  ViewStyle,
} from "react-native";
import { isTouchForShareSheet } from "../../device/shareSheet";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { createStyles } from "./Pressable.styles";

/** The roles a pressable may take. Every pressable has one; `button` is the default. */
type PressableRole =
  | "button"
  | "link"
  | "checkbox"
  | "radio"
  | "switch"
  | "tab"
  | "menuitem"
  | "togglebutton";

type StyleInput =
  | StyleProp<ViewStyle>
  | ((state: PressableStateCallbackType) => StyleProp<ViewStyle>);

export interface PressableProps extends Omit<
  NativePressableProps,
  "accessibilityRole" | "role" | "style" | "children"
> {
  /** Defaults to `button`. */
  accessibilityRole?: PressableRole;
  /** Required when the pressable has no text of its own (an icon, a logo). */
  accessibilityLabel?: string;
  /** Busy: announced, and presses are ignored until it clears. */
  busy?: boolean;
  /**
   * The press already says what it did (it reads out what it opened, or moves the focus there), so
   * the new state is not read out as well.
   */
  quietState?: boolean;
  style?: StyleInput;
  children: ReactNode | ((state: PressableStateCallbackType) => ReactNode);
  /** The native view, so a screen can move a screen reader's focus to this control. */
  ref?: Ref<PressableRef>;
}

/** True when the children put readable text on screen, so a screen reader has a name to read. */
export function hasTextChild(children: ReactNode): boolean {
  return Children.toArray(children).some((child) => {
    if (typeof child === "string") {
      return child.trim().length > 0;
    }
    if (typeof child === "number") {
      return true;
    }
    if (!isValidElement(child)) {
      return false;
    }
    const props = child.props as { children?: ReactNode };
    return child.type === Text
      ? hasTextChild(props.children)
      : props.children !== undefined && hasTextChild(props.children);
  });
}

/** What a `Pressable` ref holds: its native view. */
export type PressableRef = ComponentRef<typeof NativePressable>;

/**
 * What a control says once checked and once not. A radio says only that it was chosen: another
 * choice is what turns it off.
 */
const CHECKED_WORDS: Partial<Record<PressableRole, readonly [on: string, off: string | null]>> = {
  switch: ["On", "Off"],
  togglebutton: ["On", "Off"],
  checkbox: ["Ticked", "Not ticked"],
  radio: ["Selected", null],
};

/** The words for a state, or null for one the control does not have. */
function stateWords(role: PressableRole, state: AccessibilityState | undefined) {
  const { expanded, checked } = state ?? {};
  const [on, off] = CHECKED_WORDS[role] ?? [null, null];
  return {
    expanded: expanded === undefined ? null : expanded ? "Expanded" : "Collapsed",
    checked: typeof checked === "boolean" ? (checked ? on : off) : null,
  };
}

/** How long after a press a change is still taken as that press's doing: a slow save. */
const PRESS_SPEAKS_MS = 10_000;

/**
 * The control pressed last anywhere in the app, and when. A press elsewhere ends an earlier one's
 * say: Reset puts a switch back while the focus moves, and the two would talk over each other.
 */
const lastPress: { by: object | null; at: number } = { by: null, at: 0 };

/**
 * Reads out the state a press changed, on Android: opened or closed, on or off, ticked, chosen.
 * TalkBack hears of none of them. React Native only stores `expanded` on the view and sends no event
 * for it, and the event it sends for `checked` is skipped whenever `busy` or `expanded` comes first
 * in the state (`BaseViewManager.setViewState`). iOS's VoiceOver reads the new state itself. Only a
 * change soon after the control's own press, with none since, is read, which takes in a save that lands and one that
 * fails and puts the switch back, but not a page opening a section itself.
 */
function useSpokenState(expanded: string | null, checked: string | null, quiet: boolean) {
  const last = useRef({ expanded, checked });
  useEffect(() => {
    const before = last.current;
    last.current = { expanded, checked };
    const words =
      before.expanded !== expanded ? expanded : before.checked !== checked ? checked : null;
    const own = lastPress.by === last && Date.now() - lastPress.at < PRESS_SPEAKS_MS;
    if (Platform.OS === "android" && words && own && !quiet) {
      AccessibilityInfo.announceForAccessibility(words);
    }
  }, [expanded, checked, quiet]);
  return () => {
    lastPress.by = last;
    lastPress.at = Date.now();
  };
}

const RESTING: PressableStateCallbackType = { pressed: false, hovered: false };

/**
 * Every tappable thing in the app. It is at least 48 by 48 points (`sizes["control.lg"]`) whatever
 * style it is given, always has a role, and in a development build throws when it has neither a
 * label nor text of its own, so an unnamed control cannot reach a screen reader unnoticed. A touch
 * with `accessible={false}` is no stop for a screen reader, so it has no name to give. A press that
 * began under the open share sheet does nothing: iOS closes the sheet and hands the page the same touch.
 */
export function Pressable({
  accessibilityRole = "button",
  accessibilityLabel,
  accessibilityState,
  busy = false,
  quietState = false,
  disabled,
  style,
  children,
  onPress,
  onPressIn,
  onLongPress,
  ref,
  ...props
}: PressableProps) {
  const theme = useTheme();
  const { target: box } = useMemo(() => createStyles(theme), [theme]);
  const target = box.minHeight;
  const label = accessibilityLabel ?? props["aria-label"];
  const visible = typeof children === "function" ? children(RESTING) : children;

  const words = stateWords(accessibilityRole, accessibilityState);
  const forShareSheet = useRef(false);
  const notePress = useSpokenState(words.expanded, words.checked, quietState);

  if (__DEV__) {
    if (props.accessible !== false && !label?.trim() && !hasTextChild(visible)) {
      throw new Error(
        "Pressable needs an accessibilityLabel when it has no text of its own (plan section 2, platform rules).",
      );
    }
  }

  const resolveStyle = useMemo(
    () => (state: PressableStateCallbackType) => {
      const given = StyleSheet.flatten(typeof style === "function" ? style(state) : style) ?? {};
      if (__DEV__) {
        for (const side of ["height", "width"] as const) {
          const value = given[side];
          if (typeof value === "number" && value < target) {
            throw new Error(`Pressable ${side} ${value} is under the ${target} point target.`);
          }
        }
      }
      const minHeight = Math.max(
        typeof given.minHeight === "number" ? given.minHeight : 0,
        box.minHeight,
      );
      const minWidth = Math.max(
        typeof given.minWidth === "number" ? given.minWidth : 0,
        box.minWidth,
      );
      return [given, { minHeight, minWidth }];
    },
    [style, target, box],
  );

  return (
    <NativePressable
      {...props}
      ref={ref}
      accessibilityRole={props.accessible === false ? undefined : accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      // Busy is also disabled, as the web Button's pending state sets aria-disabled: no press
      // feedback, no press events, and it is announced. Callers that want busy without disabled
      // (such as Switch) pass `accessibilityState={{ busy: true }}` without `busy`.
      accessibilityState={{
        ...accessibilityState,
        disabled: Boolean(disabled || busy),
        busy: busy || Boolean(accessibilityState?.busy),
      }}
      disabled={Boolean(disabled || busy)}
      onPressIn={(event) => {
        forShareSheet.current = isTouchForShareSheet();
        if (!forShareSheet.current) {
          onPressIn?.(event);
        }
      }}
      onPress={
        busy || disabled || !onPress
          ? undefined
          : (event) => {
              if (forShareSheet.current) {
                forShareSheet.current = false;
                return;
              }
              notePress();
              onPress(event);
            }
      }
      onLongPress={
        busy || disabled || !onLongPress
          ? undefined
          : (event) => {
              if (!forShareSheet.current) {
                onLongPress(event);
              }
            }
      }
      style={resolveStyle}
    >
      {children}
    </NativePressable>
  );
}
