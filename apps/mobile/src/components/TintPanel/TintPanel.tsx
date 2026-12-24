import { useMemo } from "react";
import type { ReactNode } from "react";
import { Platform, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { pressInk } from "../../theme/pressInk";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { pressedStyle } from "../Button/Button.styles";
import { GrainLayer } from "../GrainLayer/GrainLayer";
import { Pressable } from "../Pressable/Pressable";
import { createStyles, PANEL_TINT } from "./TintPanel.styles";
import type { PanelTint } from "./TintPanel.styles";

export interface TintPanelProps {
  tint: PanelTint;
  children: ReactNode;
  behind?: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function TintPanel({
  tint,
  children,
  behind,
  onPress,
  accessibilityLabel,
  disabled = false,
  style,
  testID,
}: TintPanelProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const inside = (
    <>
      <View
        style={styles.backdrop}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View style={[styles.tint, { backgroundColor: theme.colors[PANEL_TINT[tint]] }]} />
        <GrainLayer />
        {behind}
      </View>
      {children}
    </>
  );
  if (!onPress) {
    return (
      <View style={[styles.panel, style]} testID={testID}>
        {inside}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      android_ripple={pressInk(theme.colors["text.primary"])}
      style={({ pressed }) => [
        styles.panel,
        styles.pressable,
        style,
        pressedStyle(pressed, Platform.OS),
      ]}
      testID={testID}
      onPress={onPress}
    >
      {inside}
    </Pressable>
  );
}
