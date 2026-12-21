import { RULES } from "@flump/copy/pension";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { Text } from "../Text/Text";
import { createStyles } from "./PensionRules.styles";

export interface PensionRulesProps {
  /** The engine's `pensionRulesLines`: one finished sentence a rule, the year's figures in it. */
  lines: ReadonlyArray<string>;
  /** Defaults to "pension-rules". */
  testID?: string;
}

/**
 * "UK pension rules", as web's `PensionRules` (E12 S12): one quiet drawer, closed by default, of
 * saved facts and UK rules, one figure a line. Every sentence is the engine's (ruling 6), so no
 * allowance or percentage is typed here. It holds no projection. Only the Pension screen uses it:
 * Retirement (S21) has its own rule drawers (`RulesDrawer`).
 */
export function PensionRules({ lines, testID = "pension-rules" }: PensionRulesProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <CollapsibleDrawer label={RULES.title} openLabel={RULES.hide} testID={testID}>
      <View style={styles.list} testID={`${testID}-list`}>
        {lines.map((line) => (
          <View key={line} style={styles.item}>
            <Text color="secondary" importantForAccessibility="no" accessibilityElementsHidden>
              {"•"}
            </Text>
            <Text tabular style={styles.line}>
              {line}
            </Text>
          </View>
        ))}
      </View>
    </CollapsibleDrawer>
  );
}
