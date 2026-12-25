import { useImperativeHandle, useMemo, useRef, useState } from "react";
import type { Ref } from "react";
import { View } from "react-native";
import type { TextInputInstance, TextInputProps } from "react-native";
import { useBlurWhenKeyboardCloses } from "../../device/focusOnTap";
import { useScrollFieldIntoView } from "../../device/keyboardInset";
import { numericKeyboardProps } from "../../device/numericKeyboard";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { useFieldName } from "../FormField/FormField";
import { NamedTextInput } from "../NamedTextInput/NamedTextInput";
import { useMarkSheetEdited } from "../SheetModal/sheetEdit";
import { createStyles } from "./TextField.styles";

export interface TextFieldHandle {
  focus: () => void;
}

export interface TextFieldProps {
  ref?: Ref<TextFieldHandle>;
  value: string;
  onChangeText: (text: string) => void;
  /** The field's name: give it the same words as the FormField label above it. */
  accessibilityLabel: string;
  placeholder?: string;
  /** Called when focus leaves (a name saves then, as web's). */
  onBlur?: () => void;
  onSubmitEditing?: () => void;
  autoComplete?: TextInputProps["autoComplete"];
  /** Defaults to the phone's own: the first letter of a sentence. "none" for an email address. */
  autoCapitalize?: TextInputProps["autoCapitalize"];
  keyboardType?: TextInputProps["keyboardType"];
  inputMode?: TextInputProps["inputMode"];
  /** Defaults to true. */
  editable?: boolean;
  /**
   * Several lines that grow with the text (a message), starting three lines high and scrolling
   * inside the field past four, at the text size in force.
   */
  multiline?: boolean;
  /** The most characters the field takes. */
  maxLength?: number;
  /** The input's test id; its box is `<testID>-box`. */
  testID?: string;
}

/**
 * A line of text, such as a name, in the same box as `CurrencyInput`. The label
 * says what to enter. Its words follow the phone's text size.
 */
export function TextField({
  ref,
  value,
  onChangeText,
  accessibilityLabel,
  placeholder,
  onBlur,
  onSubmitEditing,
  autoComplete,
  autoCapitalize,
  keyboardType,
  inputMode,
  editable = true,
  multiline = false,
  maxLength,
  testID,
}: TextFieldProps) {
  const theme = useTheme();
  const markEdited = useMarkSheetEdited();
  const spokenName = useFieldName(accessibilityLabel);
  // In a form, the field scrolls above the keyboard when it gains focus.
  const showField = useScrollFieldIntoView();
  const textScale = useTextScale();
  const styles = useMemo(() => createStyles(theme, textScale), [theme, textScale]);
  const [focused, setFocused] = useState(false);
  const input = useRef<TextInputInstance>(null);
  useImperativeHandle(ref, () => ({ focus: () => input.current?.focus() }), []);
  useBlurWhenKeyboardCloses(input, focused);
  // A gallery preview draws the scale itself, so the phone's setting must not multiply it again.
  const preview = theme.textScale !== 1;
  return (
    <View
      style={[
        styles.box,
        multiline ? styles.multilineBox : null,
        focused ? styles.focused : null,
        editable ? null : styles.disabled,
      ]}
      testID={testID ? `${testID}-box` : undefined}
    >
      <NamedTextInput
        ref={input}
        value={value}
        placeholder={placeholder}
        placeholderTextColor={theme.colors["text.muted"]}
        onChangeText={(text) => {
          markEdited();
          onChangeText(text);
        }}
        onFocus={() => {
          setFocused(true);
          showField();
        }}
        // A growing note keeps its caret above the keyboard, as focus does.
        onContentSizeChange={multiline && focused ? showField : undefined}
        onBlur={() => {
          setFocused(false);
          onBlur?.();
        }}
        autoComplete={autoComplete}
        autoCapitalize={autoCapitalize}
        inputMode={inputMode}
        {...numericKeyboardProps(keyboardType, onSubmitEditing)}
        autoCorrect={false}
        name={spokenName}
        accessibilityState={{ disabled: !editable }}
        editable={editable}
        multiline={multiline}
        maxLength={maxLength}
        {...(preview ? { allowFontScaling: false } : {})}
        style={[styles.input, multiline ? styles.multilineInput : null]}
        testID={testID}
      />
    </View>
  );
}
