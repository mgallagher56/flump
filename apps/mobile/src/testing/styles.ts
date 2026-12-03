/**
 * Tests only: a rendered node's style prop flattened to one object, as a test reads it. A node
 * with no style reads as an empty style.
 */
import { StyleSheet } from "react-native";
import type { StyleProp, TextStyle, ViewStyle } from "react-native";

/** The view style a node draws with. */
export function viewStyle(style: StyleProp<ViewStyle>): ViewStyle {
  return StyleSheet.flatten(style) ?? {};
}

/** The text style a node draws with. */
export function textStyle(style: StyleProp<TextStyle>): TextStyle {
  return StyleSheet.flatten(style) ?? {};
}
