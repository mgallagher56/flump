import { AI_SET_UP } from "@flump/copy/aiSetUp";
import type { AiSetUpStep } from "@flump/copy/aiSetUp";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { Text } from "../Text/Text";
import { createStyles } from "./AiConnectSteps.styles";

export interface AiConnectStepsProps {
  steps: ReadonlyArray<AiSetUpStep>;
  onCopy: (text: string, done: string) => void;
  testID?: string;
}

const isAddress = (text: string) => text.startsWith("https://");

export function AiConnectSteps({ steps, onCopy, testID = "ai-steps" }: AiConnectStepsProps) {
  const theme = useTheme();
  const textScale = useTextScale();
  const styles = useMemo(() => createStyles(theme, textScale), [theme, textScale]);
  const words = AI_SET_UP.connect;
  return (
    <Card padding="none" testID={testID}>
      <View>
        {steps.map(({ title, hint, copy }, index) => (
          <View key={title} style={[styles.step, index > 0 ? styles.divided : null]}>
            <View style={styles.number}>
              <Text textStyle="label.md" tabular>
                {index + 1}
              </Text>
            </View>
            <View style={styles.words}>
              <Text textStyle="label.md">{title}</Text>
              {hint ? (
                <Text textStyle="body.sm" color="secondary">
                  {hint}
                </Text>
              ) : null}
              {copy ? (
                <View style={styles.address}>
                  <Text selectable style={styles.addressWords} testID={`${testID}-address`}>
                    {copy}
                  </Text>
                  <Button
                    label={words.copy}
                    accessibilityLabel={isAddress(copy) ? words.copyAddress : undefined}
                    icon="copy"
                    variant="ghost"
                    size="sm"
                    style={styles.copy}
                    testID={`${testID}-copy`}
                    onPress={() => onCopy(copy, isAddress(copy) ? words.copied : words.textCopied)}
                  />
                </View>
              ) : null}
            </View>
          </View>
        ))}
      </View>
    </Card>
  );
}
