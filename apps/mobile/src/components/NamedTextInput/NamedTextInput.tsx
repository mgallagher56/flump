import { useId, useMemo } from "react";
import type { Ref } from "react";
// Raw React Native inputs are allowed in src/components (no-restricted-imports, .oxlintrc.json).
import { Platform, TextInput } from "react-native";
import type { TextInputInstance, TextInputProps } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { createStyles } from "./NamedTextInput.styles";

export interface NamedTextInputProps extends Omit<
  TextInputProps,
  "accessibilityLabel" | "accessibilityLabelledBy" | "aria-label" | "aria-labelledby"
> {
  /** What a screen reader calls the field, its error included (`useFieldName`). */
  name: string;
  ref?: Ref<TextInputInstance>;
}

/**
 * The text input every field is made from, named so that a screen reader reads what is typed too.
 *
 * On Android an `accessibilityLabel` becomes the field's content description, which TalkBack says in
 * place of the words typed: a field that held 39 was heard as "Weeks off" and nothing more. Adding
 * the words to that description had the name said again at every key. Android's own way is a label
 * the field points at, which leaves its words alone. That label is a hidden copy of the name, as the
 * one on screen lacks the error, or which part of a date a box holds. iOS reads the words of a
 * labelled field itself.
 *
 * The hidden copy must stay important for accessibility, or Android gives TalkBack no label at all;
 * being see-through (`opacity: 0`) is what keeps TalkBack from stopping on it (device check, 23
 * December 2026).
 */
export function NamedTextInput({ name, ref, style, ...props }: NamedTextInputProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const id = useId();
  const inputStyle = [styles.input, style];
  if (Platform.OS !== "android") {
    return <TextInput {...props} ref={ref} accessibilityLabel={name} style={inputStyle} />;
  }
  return (
    <>
      <Text nativeID={id} style={styles.hidden}>
        {name}
      </Text>
      <TextInput {...props} ref={ref} accessibilityLabelledBy={id} style={inputStyle} />
    </>
  );
}
