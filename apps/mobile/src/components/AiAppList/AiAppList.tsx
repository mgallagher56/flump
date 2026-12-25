import { AI_SET_UP, AI_SET_UP_APPS } from "@flump/copy/aiSetUp";
import type { AiSetUpAppId } from "@flump/copy/aiSetUp";
import { useMemo } from "react";
import { Platform, View } from "react-native";
import { selectionHaptic } from "../../device/haptics";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { pressedStyle } from "../Button/Button.styles";
import { Card } from "../Card/Card";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./AiAppList.styles";

export interface AiAppListProps {
  value: AiSetUpAppId | null;
  onChange: (id: AiSetUpAppId) => void;
  testID?: string;
}

export function AiAppList({ value, onChange, testID = "ai-app-list" }: AiAppListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={AI_SET_UP.app.legend} testID={testID}>
      <Card padding="none">
        <View>
          {AI_SET_UP_APPS.map(({ id, name, line, unavailable = false }, index) => {
            const chosen = id === value;
            const words = (
              <View style={styles.words}>
                <Text
                  textStyle={unavailable ? "body.md" : "label.md"}
                  color={unavailable ? "secondary" : "primary"}
                >
                  {name}
                </Text>
                <Text textStyle="body.sm" color="secondary">
                  {line}
                </Text>
              </View>
            );
            const divided = index > 0 ? styles.divided : null;
            if (unavailable) {
              return (
                <View key={id} accessible style={[styles.row, divided]} testID={`${testID}-${id}`}>
                  {words}
                </View>
              );
            }
            return (
              <Pressable
                key={id}
                accessibilityRole="radio"
                accessibilityLabel={`${name}. ${line}`}
                accessibilityState={{ checked: chosen }}
                android_ripple={{ color: theme.colors["surface.subtle"] }}
                style={({ pressed }) => [styles.row, divided, pressedStyle(pressed, Platform.OS)]}
                testID={`${testID}-${id}`}
                onPress={() => {
                  if (!chosen) {
                    selectionHaptic();
                    onChange(id);
                  }
                }}
              >
                {words}
                <View style={[styles.ring, chosen ? styles.ringChosen : null]}>
                  {chosen ? <View style={styles.dot} testID={`${testID}-${id}-dot`} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </Card>
    </View>
  );
}
