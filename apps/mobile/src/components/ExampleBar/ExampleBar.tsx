import { EXAMPLE_BAR } from "@flump/copy/example";
import { useMemo } from "react";
import { Platform, View } from "react-native";
import { SafeArea } from "../../device/safeArea";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { pressedStyle } from "../Button/Button.styles";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./ExampleBar.styles";

export interface ExampleBarProps {
  onCreateAccount: () => void;
}

/**
 * Over every page while somebody looks around with an example, so no figure can be taken for a real
 * one. It cannot be closed. The way to an account sits beside the words, and under them at large text.
 */
export function ExampleBar({ onCreateAccount }: ExampleBarProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <SafeArea edges={["top", "left", "right"]} style={styles.bar} testID="example-bar">
      <View style={styles.row}>
        <View style={styles.words} accessible>
          <Text textStyle="label.md" style={styles.ink}>
            {EXAMPLE_BAR.title}
          </Text>
          <Text textStyle="body.sm" style={styles.ink}>
            {EXAMPLE_BAR.note}
          </Text>
        </View>
        <Pressable
          style={({ pressed }) => [styles.action, pressedStyle(pressed, Platform.OS)]}
          testID="example-create-account"
          onPress={onCreateAccount}
        >
          <Text textStyle="label.md" style={styles.actionInk}>
            {EXAMPLE_BAR.createAccount}
          </Text>
        </Pressable>
      </View>
    </SafeArea>
  );
}
