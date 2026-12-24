import { PLAN_RESULT } from "@flump/copy/planAChange";
import { useMemo } from "react";
import { View } from "react-native";
import { useFigureWords } from "../../features/budget/plans/figureWords";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { createStyles } from "./PlanTryResult.styles";

export interface PlanTryResultProps {
  words: ReadonlyArray<string>;
}

export function PlanTryResult({ words }: PlanTryResultProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { shown, spoken } = useFigureWords();
  return words.length === 0 ? null : (
    <View style={styles.base} accessibilityLiveRegion="polite" testID="plan-try-result">
      <Text textStyle="label.sm" color="secondary">
        {PLAN_RESULT.illustration}
      </Text>
      {words.map((text) => (
        <Text key={text} tabular accessibilityLabel={spoken(text)}>
          {shown(text)}
        </Text>
      ))}
    </View>
  );
}
