import { currencySymbol, formatCurrency } from "@flump/format";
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
import { createStyles } from "./CurrencyInput.styles";

export interface CurrencyInputProps {
  /** Pounds, or `null` for blank. Blank is never 0. */
  value: number | null;
  /**
   * Called on every change with the parsed amount, or `null` while the text is blank or invalid,
   * and the text as typed, so a form can tell blank from an amount it cannot read.
   */
  onValueChange: (value: number | null, text: string) => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  /** The currency typed in ("EUR"). Defaults to the person's own. It changes the symbol only. */
  currency?: string;
  /** Defaults to true. */
  editable?: boolean;
  /**
   * A balance that can go below zero (an overdrawn current account, as web's balance field takes).
   * Off by default: an amount owed, a payment or a limit is never negative.
   */
  allowNegative?: boolean;
  testID?: string;
  onSubmitEditing?: () => void;
  /**
   * Holds the figure when focus leaves (a calculator's limit, applied once typing ends so typed
   * words are never rewritten mid-entry). A held figure replaces the words and is reported. None
   * when left out: the figure is kept as typed.
   */
  holdOnBlur?: (value: number) => number;
  /**
   * Leaves the words alone while the field has focus, whatever value comes back (S22's "If rates
   * change", where a cleared loan or rate makes the screen fall back to another figure): an emptied
   * field stays empty while typing, and shows a value that came back meanwhile once focus leaves.
   * Off by default: a value from outside replaces the words at once.
   */
  keepTextWhileFocused?: boolean;
  /** Takes focus on mount and each time this changes: a link elsewhere that opens this field. */
  focusRequest?: number;
  /** Defaults to `box`. */
  look?: FieldLook;
  /** A word after the amount ("a year"). Screen readers skip it: the label says it. */
  suffix?: string;
}

/** Characters a typed amount may carry that are not part of the number, besides the currency symbol. */
const IGNORED = new Set([",", " ", "\t", "\n", "\r", "\u00a0"]);
/** A leading minus, or the typographic one. */
const MINUS = new Set(["-", "\u2212"]);
const isDigit = (c: string) => c >= "0" && c <= "9";

/**
 * Whether `digits` is a plain amount: digits with at most one point and at most two decimals after
 * it, or a point with one or two decimals (".5"). Read one character at a time, with no regular
 * expression, so no typed text can make the check slow.
 */
function isAmount(digits: string): boolean {
  const point = digits.indexOf(".");
  const whole = point < 0 ? digits : digits.slice(0, point);
  const pence = point < 0 ? "" : digits.slice(point + 1);
  if (![...whole].every(isDigit) || ![...pence].every(isDigit)) {
    return false;
  }
  if (pence.length > 2) {
    return false;
  }
  // "12." is still being typed and reads as 12; "." alone and "" are not amounts.
  return point < 0 ? whole.length > 0 : whole.length > 0 || pence.length > 0;
}

/**
 * Reads a typed amount in pounds. Tolerant of "£", commas, spaces and surrounding blanks; at most
 * two decimal places. Blank, non-numeric or three or more decimals give `null`, and so does a
 * negative amount unless `allowNegative` is set.
 */
export function parseMoneyInput(
  text: string,
  allowNegative = false,
  currency?: string,
): number | null {
  const symbol = currencySymbol(currency);
  const plain = [...text].filter((c) => !IGNORED.has(c) && c !== symbol).join("");
  const negative = plain.length > 0 && MINUS.has(plain.charAt(0));
  if (negative && !allowNegative) {
    return null;
  }
  const digits = negative ? plain.slice(1) : plain;
  if (!isAmount(digits)) {
    return null;
  }
  const value = Number(digits);
  return negative && value !== 0 ? -value : value;
}

/** The amount as the field shows it after editing: "1,204.50" or "1,204". The prefix shows the "£". */
function display(value: number): string {
  const hasPence = Math.round(value * 100) % 100 !== 0;
  return formatCurrency(value, undefined, { fractionDigits: hasPence ? 2 : 0 }).replace(
    currencySymbol(),
    "",
  );
}

/**
 * An amount in pounds, typed on the decimal keypad. It keeps the words as typed while editing and
 * tidies a valid amount when focus leaves. No placeholder: the label says what to enter.
 */
export function CurrencyInput({
  value,
  onValueChange,
  accessibilityLabel,
  accessibilityHint,
  currency,
  editable = true,
  allowNegative = false,
  testID,
  onSubmitEditing,
  holdOnBlur,
  keepTextWhileFocused = false,
  focusRequest,
  look = "box",
  suffix,
}: CurrencyInputProps) {
  const theme = useTheme();
  const markEdited = useMarkSheetEdited();
  const spokenName = useFieldName(accessibilityLabel);
  // In a form, the field scrolls above the keyboard when it gains focus.
  const showField = useScrollFieldIntoView();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [text, setText] = useState(() => (value === null ? "" : display(value)));
  const [focused, setFocused] = useState(false);
  // The last value this field reported, so its own changes coming back as `value` leave the text alone.
  const reported = useRef<number | null>(value);
  // A tap anywhere in the box, its unit or sign included, types in the field and reopens a
  // keyboard Back closed (`useFocusOnTap`).
  const input = useRef<TextInputInstance>(null);
  // Neither decimal pad has a minus key, so a balance that can be negative gets a keyboard with
  // one: iOS's numbers and punctuation, Android's signed decimal numbers.
  const keyboardType = allowNegative
    ? Platform.OS === "ios"
      ? "numbers-and-punctuation"
      : "numeric"
    : "decimal-pad";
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
    setText(value === null ? "" : display(value));
  }, [value, keepTextWhileFocused]);

  useEffect(() => {
    if (focusRequest !== undefined) {
      input.current?.focus();
    }
  }, [focusRequest]);

  const handleChange = (next: string) => {
    markEdited();
    setText(next);
    const parsed = parseMoneyInput(next, allowNegative, currency);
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
      setText(display(value));
      return;
    }
    const parsed = parseMoneyInput(text, allowNegative, currency);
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

  return (
    <View
      style={[
        look === "box" ? styles.box : styles[`${look}Box`],
        focused ? styles.focused : null,
        editable ? null : styles.disabled,
      ]}
      {...focusOnTap.responder}
    >
      <Text
        textStyle={look === "hero" ? "numeric.kpi" : undefined}
        color="secondary"
        tabular
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {currencySymbol(currency)}
      </Text>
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
        // `inputMode` would override the keyboard chosen above, so it is set only for the plain
        // decimal pad.
        {...numericKeyboardProps(keyboardType, onSubmitEditing)}
        {...(allowNegative ? {} : { inputMode: "decimal" as const })}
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
          textStyle="body.sm"
          color="secondary"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {suffix}
        </Text>
      ) : null}
    </View>
  );
}
