import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import type { TextInputInstance } from "react-native";
import { useBlurWhenKeyboardCloses } from "../../device/focusOnTap";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Icon } from "../Icon/Icon";
import { NamedTextInput } from "../NamedTextInput/NamedTextInput";
import { Pressable } from "../Pressable/Pressable";
import { createStyles } from "./SearchField.styles";

export interface SearchFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  label: string;
  clearLabel: string;
  startsFocused?: boolean;
  testID?: string;
}

export function SearchField({
  value,
  onChangeText,
  label,
  clearLabel,
  startsFocused = false,
  testID = "search-field",
}: SearchFieldProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [focused, setFocused] = useState(false);
  const input = useRef<TextInputInstance>(null);
  useBlurWhenKeyboardCloses(input, focused);
  useEffect(() => {
    if (startsFocused) {
      input.current?.focus();
    }
  }, [startsFocused]);
  return (
    <View style={[styles.box, focused ? styles.focused : null]} testID={`${testID}-box`}>
      <Icon name="search" size="sm" />
      <NamedTextInput
        ref={input}
        name={label}
        placeholder={label}
        placeholderTextColor={theme.colors["text.muted"]}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="search"
        maxLength={100}
        style={styles.input}
        testID={testID}
      />
      {value === "" ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={clearLabel}
          style={styles.clear}
          testID={`${testID}-clear`}
          onPress={() => {
            onChangeText("");
            input.current?.focus();
          }}
        >
          <Icon name="x" size="sm" />
        </Pressable>
      )}
    </View>
  );
}
