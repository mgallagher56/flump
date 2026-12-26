import { useMemo, useRef, useState } from "react";
import { View } from "react-native";
import type { TextInputInstance } from "react-native";
import { PIN_LENGTH } from "../../auth/appPin";
import { useBlurWhenKeyboardCloses, useKeyboardWhen } from "../../device/focusOnTap";
import { useScrollFieldIntoView } from "../../device/keyboardInset";
import { numericKeyboardProps } from "../../device/numericKeyboard";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { NamedTextInput } from "../NamedTextInput/NamedTextInput";
import { createStyles } from "./PinField.styles";

export interface PinFieldProps {
  accessibilityLabel: string;
  onStart?: () => void;
  onComplete: (pin: string) => void | Promise<void>;
  focus?: boolean;
  testID?: string;
}

const CELLS = Array.from({ length: PIN_LENGTH }, (_, index) => index);

export function PinField({
  accessibilityLabel,
  onStart,
  onComplete,
  focus = false,
  testID,
}: PinFieldProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const showField = useScrollFieldIntoView();
  const input = useRef<TextInputInstance>(null);
  const [digits, setDigits] = useState("");
  const [focused, setFocused] = useState(false);
  const isSending = useRef(false);
  useBlurWhenKeyboardCloses(input, focused);
  const { autoFocus } = useKeyboardWhen(input, focus);

  async function type(text: string) {
    if (isSending.current) {
      return;
    }
    const typed = text.replaceAll(/\D/g, "").slice(0, PIN_LENGTH);
    if (digits === "" && typed !== "") {
      onStart?.();
    }
    setDigits(typed);
    if (typed.length < PIN_LENGTH) {
      return;
    }
    isSending.current = true;
    try {
      await onComplete(typed);
    } finally {
      isSending.current = false;
      setDigits("");
    }
  }

  return (
    <View style={styles.base}>
      <View
        style={styles.cells}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {CELLS.map((cell) => (
          <View
            key={cell}
            style={[styles.cell, focused && cell === digits.length ? styles.next : null]}
          >
            {cell < digits.length ? <View style={styles.dot} testID="pin-dot" /> : null}
          </View>
        ))}
      </View>
      <NamedTextInput
        ref={input}
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- the PIN is the one thing asked for; a focus() call can come before the field attaches, and Android then opens no keyboard
        autoFocus={autoFocus}
        name={accessibilityLabel}
        value={digits}
        onChangeText={(text) => void type(text)}
        onFocus={() => {
          setFocused(true);
          showField();
        }}
        onBlur={() => setFocused(false)}
        {...numericKeyboardProps("number-pad")}
        autoComplete="off"
        textContentType="none"
        importantForAutofill="no"
        autoCorrect={false}
        caretHidden
        contextMenuHidden
        maxLength={PIN_LENGTH}
        secureTextEntry
        style={styles.input}
        testID={testID}
      />
    </View>
  );
}
