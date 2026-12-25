import { helpTextParts, plainHelpText } from "@flump/copy/help/article";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { createStyles } from "./HelpSteps.styles";

export interface HelpStepsProps {
  steps: ReadonlyArray<string>;
  testID?: string;
}

export function HelpSteps({ steps, testID = "help-steps" }: HelpStepsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.steps} testID={testID}>
      {steps.map((step, index) => (
        <View
          key={step}
          accessible
          accessibilityLabel={`${index + 1}. ${plainHelpText(step)}`}
          style={styles.step}
          testID={`${testID}-${index + 1}`}
        >
          <View style={styles.number}>
            <Text textStyle="label.md" tabular>
              {index + 1}
            </Text>
          </View>
          <Text style={styles.words}>
            {helpTextParts(step).map(({ text, strong }) =>
              strong ? (
                <Text key={text} style={styles.strong}>
                  {text}
                </Text>
              ) : (
                text
              ),
            )}
          </Text>
        </View>
      ))}
    </View>
  );
}
