import type { FC } from "react";
import { cx } from "../../../styled-system/css";
import { formatEnGbNumber, roundToDecimals } from "../CurrencyInput/parseCurrency";
import { useNumericText } from "../CurrencyInput/useNumericText";
import { TextInput } from "../TextInput/TextInput";
import type { TextInputProps } from "../TextInput/TextInput";
import { decimalInputRecipe } from "./DecimalInput.styles";

/** Digits, grouping commas, one decimal point and spaces: no sign, currency or percent symbol. */
export const DECIMAL_CHARS = /^[\d,.\s]*$/;

export interface DecimalInputProps extends Omit<
  TextInputProps,
  "value" | "defaultValue" | "onChange" | "type" | "inputMode" | "onInvalid"
> {
  /**
   * Controlled plain number that takes decimals (hours in a week: 37.5). Not money and not a
   * percentage: those have CurrencyInput and PercentInput. `null`, `undefined` and NaN show an
   * empty field. Keep `null` as `null`; never map it to 0.
   */
  value?: number | null;
  /** Parsed number, or `null` when empty or not a number. On blur it is rounded and clamped. */
  onValueChange?: (value: number | null) => void;
  /** Raw text that failed to parse; show a FormField error and clear it on the next change. */
  onInvalid?: (raw: string) => void;
  /** Optional lower bound applied on blur. */
  min?: number;
  /** Optional upper bound applied on blur. */
  max?: number;
  /** Decimal places kept (default 2). */
  decimals?: number;
}

/**
 * A field for a plain number with decimals, such as usual hours a week, with an optional unit
 * after it (`suffix`, for example "hours"). Shares the typing rules of CurrencyInput and
 * PercentInput: en-GB grouping, and an empty field is `null`, never 0.
 */
export const DecimalInput: FC<DecimalInputProps> = ({
  value,
  onValueChange,
  onInvalid,
  onBlur,
  min,
  max,
  decimals = 2,
  className,
  ...rest
}) => {
  const { text, handleChange, handleBlur } = useNumericText({
    value,
    onValueChange,
    onInvalid,
    format: (v) => formatEnGbNumber(v, decimals),
    round: (v) => roundToDecimals(v, decimals),
    min,
    max,
    allowed: DECIMAL_CHARS,
    symbol: "",
  });

  return (
    <TextInput
      {...rest}
      className={cx(decimalInputRecipe(), className)}
      inputMode="decimal"
      onBlur={(event) => {
        handleBlur(event);
        onBlur?.(event);
      }}
      onChange={handleChange}
      value={text}
    />
  );
};

export default DecimalInput;
