import { holdAtLimit } from "@flump/finance-engine/calculators";
import type { ToolLimit } from "@flump/finance-engine/calculators";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { FIELD_ERRORS } from "../../copy/accountForms";
import {
  TOOL_NUMBER_ERROR,
  TOOL_WHOLE_NUMBER_ERROR,
  toolPercentError,
} from "../../copy/calculators";
import { useTheme } from "../../theme/ThemeProvider";
import { CurrencyInput } from "../CurrencyInput";
import { FormField } from "../FormField";
import { PercentInput } from "../PercentInput";
import { WholeNumberInput } from "../WholeNumberInput";
import { createStyles } from "./ToolInputs.styles";

/** One typed input of a calculator, with the engine's limit for it. */
export interface ToolField<K extends string = string> {
  readonly key: K;
  readonly label: string;
  readonly hint?: string;
  /**
   * Pounds, a percentage, a whole number (months, years), or a number with up to two decimal
   * places and no % (a term in years that may hold part of a year, an income multiple: S22).
   */
  readonly kind: "money" | "percent" | "whole" | "number";
  /** Decimal places a percentage takes (web's slider `fractionDigits`). Defaults to 2. */
  readonly decimals?: number;
  /** A number's unit after it ("years"), which screen readers skip. None when left out. */
  readonly unit?: string;
  /** The engine's range for this input (`*_LIMITS`). */
  readonly limit: ToolLimit;
  /** The value as typed, or null while blank. Blank is never 0 on screen. */
  readonly value: number | null;
  /**
   * Money, percent and number fields: the words stay as typed while the field has focus, so a
   * value the screen falls back to when it is cleared shows only once focus leaves (S22's "If
   * rates change"). Off when left out: a value from outside replaces the words at once.
   */
  readonly keepTextWhileFocused?: boolean;
}

export interface ToolInputsProps<K extends string = string> {
  fields: ReadonlyArray<ToolField<K>>;
  /**
   * Called with the typed value held inside its limit, or null while blank. Not called while the
   * text cannot be read, so the tool keeps its last readable value.
   */
  onChange: (key: K, value: number | null) => void;
  /** Each field's test id is `<testID>-<key>`. Defaults to "tool-inputs". */
  testID?: string;
}

/** Decimal places a plain number takes and shows. */
const NUMBER_DECIMALS = 2;

/**
 * Whether a field holds words it cannot read ("24.95" where one decimal place is taken, "1.234"
 * in pounds): the input reports null, as it does for blank, but the text is not blank.
 */
export const cannotRead = (value: number | null, text: string): boolean =>
  value === null && text.trim() !== "";

/**
 * Whether a figure below its minimum waits for focus to leave before it is held: "3" may be on its
 * way to "30" (a term from 5 years), so rewriting it to the minimum would fight the typing. A lone 0
 * in a whole number leads nowhere, so it is held at once (S14's months from 1, as before).
 */
const waitsForMinimum = (value: number, limit: ToolLimit, kind: ToolField["kind"]): boolean =>
  value < limit.min && (kind !== "whole" || value > 0);

/** What to type in a field that cannot be read, in the form's error style. */
export const unreadableError = (kind: ToolField["kind"], decimals = 2): string =>
  kind === "money"
    ? FIELD_ERRORS.amount
    : kind === "percent"
      ? toolPercentError(decimals)
      : kind === "number"
        ? TOOL_NUMBER_ERROR
        : TOOL_WHOLE_NUMBER_ERROR;

/** The set with `key` in it or out of it, the same set when nothing changes. */
export function withKey<K>(set: ReadonlySet<K>, key: K, present: boolean): ReadonlySet<K> {
  if (set.has(key) === present) {
    return set;
  }
  const next = new Set(set);
  if (present) {
    next.add(key);
  } else {
    next.delete(key);
  }
  return next;
}

/**
 * A calculator's typed inputs (E12 S14 ruling 8): a field per engine limit in place of web's
 * sliders. A value above the limit is held at the limit (the engine's `holdAtLimit`), as S11 and
 * S12's what-ifs. A value below the minimum that typing may still grow out of is not sent while
 * typing (the tool keeps its last figure) and is held at the minimum when focus leaves, so the
 * words are never rewritten mid-entry (`waitsForMinimum`). A blank field stays blank and the
 * engine reads it as 0. Text the field cannot
 * read is not sent: the tool keeps the last figure it could read, and the field says what to type,
 * so the outcome never shows £0 for words on screen. It reads and writes the tool's own state
 * only: nothing is saved or sent.
 */
export function ToolInputs<K extends string>({
  fields,
  onChange,
  testID = "tool-inputs",
}: ToolInputsProps<K>) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [unreadable, setUnreadable] = useState<ReadonlySet<K>>(() => new Set());
  return (
    <View style={styles.base} testID={testID}>
      {fields.map((field) => {
        const change = (value: number | null, text: string) => {
          const unread = cannotRead(value, text);
          setUnreadable((was) => withKey(was, field.key, unread));
          if (unread || (value !== null && waitsForMinimum(value, field.limit, field.kind))) {
            return;
          }
          onChange(field.key, value === null ? null : holdAtLimit(value, field.limit));
        };
        const holdOnBlur = (value: number) => holdAtLimit(value, field.limit);
        const keepText = field.keepTextWhileFocused ?? false;
        const common = {
          value: field.value,
          onValueChange: change,
          accessibilityLabel: field.label,
          accessibilityHint: field.hint,
          testID: `${testID}-${field.key}`,
        };
        return (
          <FormField
            key={field.key}
            label={field.label}
            hint={field.hint}
            error={unreadable.has(field.key) ? unreadableError(field.kind, field.decimals) : null}
          >
            {field.kind === "money" ? (
              <CurrencyInput {...common} keepTextWhileFocused={keepText} />
            ) : field.kind === "percent" ? (
              <PercentInput
                {...common}
                decimals={field.decimals ?? 2}
                holdOnBlur={holdOnBlur}
                keepTextWhileFocused={keepText}
              />
            ) : field.kind === "number" ? (
              // Shown to two places, as web's slider (a saved 235 month term reads 19.58).
              <PercentInput
                {...common}
                decimals={NUMBER_DECIMALS}
                suffix={field.unit ?? null}
                holdOnBlur={holdOnBlur}
                keepTextWhileFocused={keepText}
              />
            ) : (
              <WholeNumberInput {...common} holdOnBlur={holdOnBlur} />
            )}
          </FormField>
        );
      })}
    </View>
  );
}
