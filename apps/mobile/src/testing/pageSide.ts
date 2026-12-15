/**
 * Tests only: how much room a page leaves either side of its content (tablet plan, piece 3). A
 * wide page from 840 keeps 40 either side up to web's 1,200 column; any other page centres its 720.
 */
import type { StyleProp, ViewStyle } from "react-native";
import { hostElements } from "./hostTree";
import { viewStyle } from "./styles";

/** A style prop as a host element holds it: an object, an array of them, or nothing. */
const isStyle = (value: unknown): value is StyleProp<ViewStyle> =>
  value === null || value === undefined || typeof value === "object";

/** The padding either side of the first scroll view's content, as `Screen` sets it. */
export function pageContentSide(): number {
  const style: unknown = hostElements().find((node) => node.type === "RCTScrollView")?.props
    .contentContainerStyle;
  if (!isStyle(style)) {
    throw new Error("expected a scrolling page");
  }
  return Number(viewStyle(style).paddingHorizontal);
}
