import { useMemo } from "react";
import { View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Icon } from "../Icon/Icon";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./DisclosurePill.styles";

export interface DisclosurePillProps {
  label: string;
  open: boolean;
  onPress: () => void;
  quiet?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function DisclosurePill({
  label,
  open,
  onPress,
  quiet = false,
  style,
  testID,
}: DisclosurePillProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const largeText = useLargeText();
  return (
    <View style={styles.place}>
      <Pressable
        accessibilityLabel={label}
        accessibilityState={{ expanded: open }}
        style={[
          styles.target,
          quiet ? styles.targetQuiet : null,
          largeText ? styles.targetLarge : null,
          style,
        ]}
        testID={testID}
        onPress={onPress}
      >
        {({ pressed }) => (
          <View
            style={[
              styles.pill,
              quiet ? styles.pillQuiet : null,
              pressed ? styles.pillPressed : null,
            ]}
            testID={testID ? `${testID}-pill` : undefined}
          >
            <Text textStyle="label.sm" wholeWords style={styles.label}>
              {label}
            </Text>
            <View style={open ? styles.up : null}>
              <Icon name="chevron-down" size="sm" color={quiet ? "secondary" : "primary"} />
            </View>
          </View>
        )}
      </Pressable>
    </View>
  );
}
