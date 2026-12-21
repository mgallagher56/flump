import { useContext } from "react";
import {
  SafeAreaCornerAdaptedInsetsContext,
  SafeAreaInsetsContext,
} from "react-native-safe-area-context";

export interface WindowControlsRoom {
  /** How far below the top safe area the buttons reach: for content that starts under them. */
  top: number;
  /** How far past the left safe area they reach: for a row of buttons beside them. */
  left: number;
}

const NONE: WindowControlsRoom = { top: 0, left: 0 };

/**
 * The room the iPad's window buttons (close, minimise, full screen) take in the top left corner of
 * this area, past its safe areas. iPadOS draws them over a resized window and leaves them out of
 * the ordinary safe area; only the corner-adapted one has them. Without this they covered the
 * header's Back button, and a tap on Back opened them instead (iPad device pass, 21 December 2026).
 *
 * None on a phone, in a full-screen iPad app, or for pages beside the sidebar, which sits under the
 * buttons itself. The horizontal inset also counts the bottom corners, so it is read only while the
 * vertical one says that something is in a top corner, and only where it reaches further in than on
 * the right: the buttons do, a rounded corner is the same on both sides.
 */
export function useWindowControlsRoom(): WindowControlsRoom {
  const insets = useContext(SafeAreaInsetsContext);
  const adapted = useContext(SafeAreaCornerAdaptedInsetsContext);
  if (!insets || !adapted) {
    return NONE;
  }
  const top = adapted.vertical.top - insets.top;
  const left = adapted.horizontal.left - insets.left;
  const right = adapted.horizontal.right - insets.right;
  return top > 0 && left > Math.max(right, 0) ? { top, left } : NONE;
}
