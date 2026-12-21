import { MONEYHELPER } from "@flump/copy/retirement";
import { useMemo } from "react";
import { Linking, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Text } from "../Text/Text";
import { createStyles } from "./MoneyHelperGuidance.styles";

export interface MoneyHelperGuidanceProps {
  /** Defaults to "moneyhelper-guidance". */
  testID?: string;
}

/**
 * One quiet signpost to free pension guidance, as web's shared `MoneyHelperGuidance` (owner
 * decision RD11, an R3 exception: MoneyHelper is the only named service on the Retirement page).
 * It takes nothing about the person on purpose: everyone sees the same line in the same place, and
 * nothing about their pots or projection can trigger, move or change it (advice boundary R4).
 */
export function MoneyHelperGuidance({ testID = "moneyhelper-guidance" }: MoneyHelperGuidanceProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID={testID}>
      <Text textStyle="body.sm" color="secondary">
        {MONEYHELPER.sentence}
      </Text>
      <Button
        label={MONEYHELPER.link}
        variant="link"
        size="sm"
        accessibilityRole="link"
        style={styles.link}
        testID={`${testID}-link`}
        onPress={() => void Linking.openURL(MONEYHELPER.url)}
      />
    </View>
  );
}
