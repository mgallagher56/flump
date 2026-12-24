import { useMemo } from "react";
import { View } from "react-native";
import Svg, { Line } from "react-native-svg";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles, DASH, RULE_WIDTH } from "./DashRule.styles";

export interface DashRuleProps {
  /** `row` (default) between two rows; `tear` is the stronger line a stub tears along. */
  weight?: keyof typeof RULE_WIDTH;
  testID?: string;
}

/**
 * A dashed line across paper, between the rows of a form or above its stub. Drawn, because Android
 * draws no dashed border on one side of a box alone. Decoration only.
 */
export function DashRule({ weight = "row", testID }: DashRuleProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const width = RULE_WIDTH[weight];
  return (
    <View
      style={[styles.rule, { minHeight: width }]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID}
    >
      <Svg width="100%" height={width}>
        <Line
          x1="0"
          x2="100%"
          y1={width / 2}
          y2={width / 2}
          stroke={theme.colors["border.strong"]}
          strokeWidth={width}
          strokeDasharray={DASH}
        />
      </Svg>
    </View>
  );
}
