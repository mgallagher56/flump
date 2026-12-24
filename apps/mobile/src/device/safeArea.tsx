import { useContext } from "react";
import type { ReactNode, Ref } from "react";
import { Platform, StyleSheet, View } from "react-native";
import type { ViewInstance, ViewProps, ViewStyle } from "react-native";
import {
  SafeAreaCornerAdaptedInsetsContext,
  SafeAreaInsetsContext,
  SafeAreaView,
} from "react-native-safe-area-context";
import type { CornerAdaptation, Edge, EdgeInsets } from "react-native-safe-area-context";
import { InSheetContext } from "../components/SheetModal/inSheet";

export interface SafeAreaProps extends Omit<ViewProps, "children"> {
  edges: ReadonlyArray<Edge>;
  cornerAdaptation?: CornerAdaptation;
  heightIsRead?: boolean;
  children?: ReactNode;
  ref?: Ref<ViewInstance>;
}

const points = (...paddings: ReadonlyArray<ViewStyle["padding"]>): number => {
  const set = paddings.find((padding) => padding !== undefined);
  return typeof set === "number" ? set : 0;
};

function insetPadding(
  style: ViewStyle,
  edges: ReadonlyArray<Edge>,
  insets: EdgeInsets,
): Pick<ViewStyle, "paddingTop" | "paddingRight" | "paddingBottom" | "paddingLeft"> {
  const { padding, paddingVertical, paddingHorizontal } = style;
  const room = (edge: Edge) => (edges.includes(edge) ? insets[edge] : 0);
  return {
    paddingTop: room("top") + points(style.paddingTop, paddingVertical, padding),
    paddingRight: room("right") + points(style.paddingRight, paddingHorizontal, padding),
    paddingBottom: room("bottom") + points(style.paddingBottom, paddingVertical, padding),
    paddingLeft: room("left") + points(style.paddingLeft, paddingHorizontal, padding),
  };
}

export function SafeArea({
  edges,
  cornerAdaptation,
  heightIsRead = false,
  style,
  ...props
}: SafeAreaProps) {
  const insets = useContext(SafeAreaInsetsContext);
  const adapted = useContext(SafeAreaCornerAdaptedInsetsContext);
  const inSheet = useContext(InSheetContext);
  const known = cornerAdaptation ? (adapted?.[cornerAdaptation] ?? insets) : insets;
  const late = Platform.OS === "android" || heightIsRead;
  if (!late || inSheet || !known) {
    return (
      <SafeAreaView edges={edges} cornerAdaptation={cornerAdaptation} style={style} {...props} />
    );
  }
  return (
    <View style={[style, insetPadding(StyleSheet.flatten(style) ?? {}, edges, known)]} {...props} />
  );
}
