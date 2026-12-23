import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import type { TextInputInstance } from "react-native";
import { useBlurWhenKeyboardCloses, useFocusOnTap } from "../../device/focusOnTap";
import { useScrollFieldIntoView } from "../../device/keyboardInset";
import { numericKeyboardProps } from "../../device/numericKeyboard";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useFieldName } from "../FormField/FormField";
import { NamedTextInput } from "../NamedTextInput/NamedTextInput";
import { useMarkSheetEdited } from "../SheetModal/sheetEdit";
import { Text } from "../Text/Text";
import { createStyles } from "./WholeNumberInput.styles";

export interface WholeNumberInputProps {
  /** A whole number, 0 or more, or `null` for blank. Blank is never 0. */
  value: number | null;
  /** Called on every change with the parsed number, or `null` while blank or invalid. */
  onValueChange: (value: number | null, text: string) => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  /** A word before the number, such as "Until age". Screen readers skip it: the label says it. */
  prefix?: string;
  /** A word after the number, such as "years". Screen readers skip it: the label says it. */
  suffix?: string;
  /** Defaults to true. */
  editable?: boolean;
  testID?: string;
  onSubmitEditing?: () => void;
  /**
   * Holds the figure when focus leaves (a calculator's minimum, applied once typing ends so "3" on
   * the way to "30" is never rewritten). A held figure replaces the words and is reported. None when
   * left out: the figure is kept as typed.
   */
  holdOnBlur?: (value: number) => number;
  /**
   * Leaves the words alone while the field has focus, whatever value comes back (a calculator
   * holding a figure at its limit while typing, or a cleared field falling back to another figure):
   * an emptied field stays empty while typing, and shows a value that came back meanwhile once
   * focus leaves. Off by default: a value from outside replaces the words at once.
   */
  keepTextWhileFocused?: boolean;
  /** Takes focus on mount and each time this changes: a link elsewhere that opens this field. */
  focusRequest?: number;
}

const WHOLE = /^\d+$/;

/**
 * Reads a typed whole number, 0 or more. Tolerant of spaces. Blank, negative, decimal or
 * non-numeric text gives `null`. It does not clamp: the form checks the bounds.
 */
export function parseWholeNumberInput(text: string): number | null {
  const plain = text.replaceAll(/\s/g, "");
  if (!WHOLE.test(plain)) {
    return null;
  }
  const parsed = Number(plain);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

/**
 * A whole number, such as years or months, typed on the number pad, with an optional word after it
 * that screen readers skip. No placeholder: the label says what to enter.
 */
export function WholeNumberInput({
  value,
  onValueChange,
  accessibilityLabel,
  accessibilityHint,
  prefix,
  suffix,
  editable = true,
  testID,
  onSubmitEditing,
  holdOnBlur,
  keepTextWhileFocused = false,
  focusRequest,
}: WholeNumberInputProps) {
  const theme = useTheme();
  const markEdited = useMarkSheetEdited();
  const spokenName = useFieldName(accessibilityLabel);
  // In a form, the field scrolls above the keyboard when it gains focus.
  const showField = useScrollFieldIntoView();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [text, setText] = useState(() => (value === null ? "" : String(value)));
  const [focused, setFocused] = useState(false);
  // The last value this field reported, so its own changes coming back as `value` leave the text alone.
  const reported = useRef<number | null>(value);
  // A tap anywhere in the box, its unit or sign included, types in the field and reopens a
  // keyboard Back closed (`useFocusOnTap`).
  const input = useRef<TextInputInstance>(null);
  const focusOnTap = useFocusOnTap(input, editable);
  useBlurWhenKeyboardCloses(input, focused);
  // Whether the field has focus, read by the effect below without running it again, and whether
  // a value from outside was held back while it had focus (`keepTextWhileFocused`).
  const editing = useRef(false);
  const heldBack = useRef(false);

  useEffect(() => {
    if (value === reported.current) {
      return;
    }
    if (keepTextWhileFocused && editing.current) {
      heldBack.current = true;
      return;
    }
    reported.current = value;
    setText(value === null ? "" : String(value));
  }, [value, keepTextWhileFocused]);

  useEffect(() => {
    if (focusRequest !== undefined) {
      input.current?.focus();
    }
  }, [focusRequest]);

  const handleChange = (next: string) => {
    markEdited();
    setText(next);
    const parsed = parseWholeNumberInput(next);
    reported.current = parsed;
    onValueChange(parsed, next);
  };

  const handleBlur = () => {
    if (focusOnTap.reopening()) {
      // The tap's own blur on the way to reopening the keyboard: typing goes on.
      return;
    }
    setFocused(false);
    editing.current = false;
    const cameBack = heldBack.current;
    heldBack.current = false;
    if (cameBack && text.trim() === "" && value !== null) {
      // Emptied while focused and another figure came back: now that typing has ended, show it.
      reported.current = value;
      setText(String(value));
      return;
    }
    const parsed = parseWholeNumberInput(text);
    if (parsed === null) {
      return;
    }
    const held = holdOnBlur ? holdOnBlur(parsed) : parsed;
    setText(String(held));
    if (held !== parsed) {
      reported.current = held;
      onValueChange(held, String(held));
    }
  };

  // A gallery preview draws the scale itself, so the phone's setting must not multiply it again.
  const preview = theme.textScale !== 1;

  return (
    <View
      style={[styles.box, focused ? styles.focused : null, editable ? null : styles.disabled]}
      {...focusOnTap.responder}
    >
      {prefix ? (
        <Text
          color="secondary"
          style={styles.affix}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {prefix}
        </Text>
      ) : null}
      <NamedTextInput
        ref={input}
        value={text}
        onChangeText={handleChange}
        onFocus={() => {
          focusOnTap.focused();
          setFocused(true);
          editing.current = true;
          heldBack.current = false;
          showField();
        }}
        onBlur={handleBlur}
        inputMode="numeric"
        {...numericKeyboardProps("number-pad", onSubmitEditing)}
        name={spokenName}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: !editable }}
        editable={editable}
        {...(preview ? { allowFontScaling: false } : {})}
        style={styles.input}
        testID={testID}
      />
      {suffix ? (
        <Text
          color="secondary"
          style={styles.affix}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {suffix}
        </Text>
      ) : null}
    </View>
  );
}
