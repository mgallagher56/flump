import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { formatCurrency } from "@flump/format";
import { useMemo } from "react";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { createStyles, fitScale, SIZE_TEXT } from "./Money.styles";
import type { MoneyColor, MoneySize } from "./Money.styles";

export interface MoneyProps {
  /** Pounds. `null` is unknown and shows "Not set", never £0. */
  value: number | null;
  /** Defaults to `md`. */
  size?: MoneySize;
  /** Defaults to `primary`. */
  color?: MoneyColor;
  /** A change: "+£2,575" for a rise, "-£300" for a fall, as web's `signDisplay: "always"`. */
  signed?: boolean;
  /** 0 (whole pounds, default) or 2 (pence, where an exact amount is edited). */
  fractionDigits?: 0 | 2;
  testID?: string;
}

/**
 * An amount in the person's own currency, to 0 or 2 decimal places: £1,205 or £12.34, "Not set" for
 * null. (Named for pounds, the first currency; it follows `displayCurrency`.)
 */
export function formatPounds(value: number | null, fractionDigits: 0 | 2 = 0): string {
  return formatCurrency(value, undefined, { fractionDigits });
}

/** Whole pounds as the app reads them: £1,205 for 1204.5, "Not set" for null. */
export function formatWholePounds(value: number | null): string {
  return formatPounds(value, 0);
}

/**
 * "+£2,575" and "-£300": a change with its sign, as web's Money with `signDisplay: "always"`. A
 * figure that rounds to zero has no sign ("£0", never "+£0"), as on web.
 */
export function formatSignedPounds(value: number | null, fractionDigits: 0 | 2 = 0): string {
  const text = formatPounds(value, fractionDigits);
  const zero = value !== null && Number(value.toFixed(fractionDigits)) === 0;
  return value === null || zero || text.startsWith("-") ? text : `+${text}`;
}

/** How a screen reader hears a figure: "minus £300", and "plus £2,575" for a signed rise. */
export function spokenPounds(value: number | null, signed = false): string {
  const text = signed ? formatSignedPounds(value) : formatWholePounds(value);
  return text.replace(/^-/, "minus ").replace(/^\+/, "plus ");
}

/**
 * A figure in pounds with tabular numerals, the same colour whatever its sign. Where amounts are
 * hidden (Hide amounts on Home and the Accounts list, E12 S18) a known figure is the one fixed
 * mask, read as "Hidden"; "Not set" stays, as it gives no amount away.
 */
export function Money({
  value,
  size = "md",
  color = "primary",
  signed = false,
  fractionDigits = 0,
  testID,
}: MoneyProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const masked = useAmountsHidden() && value !== null;
  const shown = masked
    ? HIDE_AMOUNTS.mask
    : signed
      ? formatSignedPounds(value, fractionDigits)
      : formatPounds(value, fractionDigits);
  return (
    // One line always: a figure never breaks mid-number ("£641,70 / 0"). Where it cannot fit at
    // the person's text size it shrinks, never below the smallest numeric token (`fitScale`).
    <Text
      textStyle={SIZE_TEXT[size]}
      color={color}
      style={[styles.figure, size === "kpi" ? styles.kpi : null]}
      testID={testID}
      lineClamp={1}
      adjustsFontSizeToFit
      minimumFontScale={fitScale(size, theme)}
      // Always a label, never undefined: Android keeps the last label when the prop goes away, so
      // after Hide amounts is turned off TalkBack still heard "Hidden" over the figure (seen in
      // the Android run of settings-hide-amounts, 9 December 2026).
      accessibilityLabel={masked ? HIDE_AMOUNTS.spoken : shown}
    >
      {shown}
    </Text>
  );
}
