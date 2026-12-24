import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, View } from "react-native";
import type { TextInputInstance } from "react-native";
import { useBlurWhenKeyboardCloses, useFocusOnTap } from "../../device/focusOnTap";
import { useScrollFieldIntoView } from "../../device/keyboardInset";
import { numericKeyboardProps } from "../../device/numericKeyboard";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useFieldName } from "../FormField/FormField";
import type { FieldLook } from "../FormField/writtenLook";
import { NamedTextInput } from "../NamedTextInput/NamedTextInput";
import { useMarkSheetEdited } from "../SheetModal/sheetEdit";
import { Text } from "../Text/Text";
import { createStyles } from "./PercentInput.styles";

export interface PercentInputProps {
  /** A percentage (4.5 for 4.5%), or `null` for blank. Blank is never 0. */
  value: number | null;
  /** Called on every change with the parsed percentage, or `null` while blank or invalid. */
  onValueChange: (value: number | null, text: string) => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  /** Decimal places allowed. Defaults to 2; 0 takes whole numbers only (a share). */
  decimals?: number;
  /** Allow a leading minus sign (e.g. a negative inflation rate). Defaults to false. */
  allowNegative?: boolean;
  /** Defaults to true. */
  editable?: boolean;
  testID?: string;
  onSubmitEditing?: () => void;
  /**
   * The unit after the figure, which screen readers skip (the label names it). Defaults to "%";
   * "years" for a term, or null for a plain number with none (an income multiple, S22).
   */
  suffix?: string | null;
  /**
   * Holds the figure when focus leaves (a calculator's minimum, applied once typing ends so "3" on
   * the way to "30" is never rewritten). A held figure replaces the words and is reported. None when
   * left out: the figure is kept as typed.
   */
  holdOnBlur?: (value: number) => number;
  /**
   * Leaves the words alone while the field has focus, whatever value comes back (S22's "If rates
   * change", where a cleared loan or rate makes the screen fall back to another figure): an emptied
   * field stays empty while typing, and shows a value that came back meanwhile once focus leaves.
   * Off by default: a value from outside replaces the words at once.
   */
  keepTextWhileFocused?: boolean;
  /** Defaults to `box`. */
  look?: Exclude<FieldLook, "hero">;
}

const MINUS = new Set(["-", "\u2212"]);

/**
 * Reads a typed percentage. Tolerant of spaces and a trailing "%"; at most `decimals` decimal
 * places (none when 0). Blank, non-numeric or too many decimals give `null`, and so does a
 * negative rate unless `allowNegative` is set. It does not clamp: the form checks the bounds and
 * says what is wrong.
 */
export function parsePercentInput(
  text: string,
  decimals = 2,
  allowNegative = false,
): number | null {
  const plain = text.replaceAll(/\s/g, "").replace(/%$/, "");
  const negative = plain.length > 0 && MINUS.has(plain.charAt(0));
  if (negative && !allowNegative) {
    return null;
  }
  const digits = negative ? plain.slice(1) : plain;
  const places = Math.max(0, Math.floor(decimals));
  const pattern =
    places === 0 ? /^\d+$/ : new RegExp(`^(\\d+(\\.\\d{0,${places}})?|\\.\\d{1,${places}})$`);
  if (!pattern.test(digits)) {
    return null;
  }
  const value = Number(digits);
  return negative && value !== 0 ? -value : value;
}

/** The percentage as the field shows it after editing: "4.5", "50". The suffix shows the "%". */
const display: (value: number) => string = String;

/**
 * A value from outside as the field shows it: at most `decimals` places, so the words on screen are
 * ones the field can read ("19.58" for a 235 month term in years). The value itself is not changed.
 */
const shownFromOutside = (value: number, decimals: number) =>
  display(Number(value.toFixed(Math.max(0, Math.floor(decimals)))));

/**
 * A percentage, typed on the decimal keypad (the number pad for whole numbers), with a "%" after
 * it that screen readers skip: the label says it is a percentage. It keeps the words as typed while
 * editing and tidies a valid figure when focus leaves. No placeholder: the label says what to enter.
 */
export function PercentInput({
  value,
  onValueChange,
  accessibilityLabel,
  accessibilityHint,
  decimals = 2,
  allowNegative = false,
  editable = true,
  testID,
  onSubmitEditing,
  suffix = "%",
  holdOnBlur,
  keepTextWhileFocused = false,
  look = "box",
}: PercentInputProps) {
  const theme = useTheme();
  const markEdited = useMarkSheetEdited();
  const spokenName = useFieldName(accessibilityLabel);
  // In a form, the field scrolls above the keyboard when it gains focus.
  const showField = useScrollFieldIntoView();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [text, setText] = useState(() => (value === null ? "" : shownFromOutside(value, decimals)));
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
    setText(value === null ? "" : shownFromOutside(value, decimals));
  }, [value, decimals, keepTextWhileFocused]);

  const handleChange = (next: string) => {
    markEdited();
    setText(next);
    const parsed = parsePercentInput(next, decimals, allowNegative);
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
      setText(shownFromOutside(value, decimals));
      return;
    }
    const parsed = parsePercentInput(text, decimals, allowNegative);
    if (parsed === null) {
      return;
    }
    const held = holdOnBlur ? holdOnBlur(parsed) : parsed;
    setText(display(held));
    if (held !== parsed) {
      reported.current = held;
      onValueChange(held, display(held));
    }
  };

  // A gallery preview draws the scale itself, so the phone's setting must not multiply it again.
  const preview = theme.textScale !== 1;
  const whole = decimals <= 0;
  const keyboardType = allowNegative
    ? Platform.OS === "ios"
      ? "numbers-and-punctuation"
      : "numeric"
    : whole
      ? "number-pad"
      : "decimal-pad";

  return (
    <View
      style={[
        look === "box" ? styles.box : styles[`${look}Box`],
        focused ? styles.focused : null,
        editable ? null : styles.disabled,
      ]}
      {...focusOnTap.responder}
    >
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
        {...numericKeyboardProps(keyboardType, onSubmitEditing)}
        {...(allowNegative
          ? {}
          : { inputMode: whole ? ("numeric" as const) : ("decimal" as const) })}
        name={spokenName}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: !editable }}
        editable={editable}
        {...(preview ? { allowFontScaling: false } : {})}
        style={look === "box" ? styles.input : styles[`${look}Input`]}
        testID={testID}
      />
      {suffix ? (
        <Text
          color="secondary"
          tabular
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {suffix}
        </Text>
      ) : null}
    </View>
  );
}
