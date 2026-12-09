import { useMemo } from "react";
import { View } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Icon } from "../Icon/Icon";
import { Text } from "../Text/Text";
import { createStyles } from "./StatusBadge.styles";
import type { StatusBadgeTone } from "./StatusBadge.styles";

export interface StatusBadgeProps {
  /** One or two words in sentence case. */
  label: string;
  /** Defaults to `neutral`. */
  tone?: StatusBadgeTone;
  /** A small mark before the words, hidden from screen readers (the scenario chip's dashed ring). */
  icon?: IconName;
  testID?: string;
}

/** A small pill that labels something. Not interactive; never a warning colour. */
export function StatusBadge({ label, tone = "neutral", icon, testID }: StatusBadgeProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={[styles.base, styles[tone], icon ? styles.withIcon : null]} testID={testID}>
      {icon ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          testID={testID ? `${testID}-icon` : undefined}
        >
          <Icon name={icon} size="sm" color="secondary" />
        </View>
      ) : null}
      <Text textStyle="label.sm" wholeWords style={[styles.label, styles[`${tone}Text`]]}>
        {label}
      </Text>
    </View>
  );
}
