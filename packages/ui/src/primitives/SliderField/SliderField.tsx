import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { ChangeEvent, CSSProperties, FC, FocusEvent, KeyboardEvent, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { formatMoney, formatNumber } from "../Money/Money";
import {
  sliderFieldContainer,
  sliderFieldHeader,
  sliderFieldLabel,
  sliderFieldLabelRow,
  sliderFieldValuePill,
  sliderHelperText,
  sliderInputTrack,
  sliderPillAffix,
  sliderPillInput,
} from "./SliderField.styles";

const decimalsOf = (n: number): number => {
  const text = String(n);
  const dot = text.indexOf(".");
  return dot === -1 ? 0 : text.length - dot - 1;
};

export type SliderFieldFormat = "number" | "currency" | "percent";

/**
 * One stretch of a stepped slider: values up to `upTo` move in `step`s. Bands run from `min` in
 * order; past the last band its step carries on to `max`.
 */
export interface SliderBand {
  upTo: number;
  step: number;
}

/**
 * Every value a stepped slider can stop at, from `min` to `max` inclusive. Small steps low down
 * keep small amounts precise; bigger steps higher up let one slider reach a large figure.
 */
export const sliderStops = (
  min: number,
  max: number,
  bands: ReadonlyArray<SliderBand>,
): Array<number> => {
  const stops = [min];
  let at = min;
  const places = Math.max(decimalsOf(min), ...bands.map((band) => decimalsOf(band.step)));
  bands.forEach((band, i) => {
    const end = i === bands.length - 1 ? max : Math.min(band.upTo, max);
    if (band.step <= 0) {
      return;
    }
    while (at + band.step <= end + 1e-9) {
      at = Number((at + band.step).toFixed(places));
      stops.push(at);
    }
  });
  if (at < max) {
    stops.push(max);
  }
  return stops;
};

/** The stop nearest `value` (the lower one on a tie), as an index into `stops`. */
const nearestStop = (stops: ReadonlyArray<number>, value: number): number => {
  let best = 0;
  stops.forEach((stop, i) => {
    if (Math.abs(stop - value) < Math.abs((stops[best] ?? stop) - value)) {
      best = i;
    }
  });
  return best;
};

export interface SliderFieldProps {
  label: string;
  /** Current value. `null` or `undefined` renders an empty pill (not set); the range sits at `min`. */
  value: number | null | undefined;
  min: number;
  max: number;
  step?: number;
  /**
   * Stepped slider: small steps low down, bigger ones higher up (see `SliderBand`), so one slider
   * can reach a large figure and still set small amounts precisely. The pill still takes any
   * figure from `min` to `max`; the slider stops at the nearest step. Without bands the slider
   * moves in even `step`s.
   */
  bands?: ReadonlyArray<SliderBand>;
  /**
   * How the value is formatted and parsed (en-GB): `currency` shows a pound sign, `percent` shows
   * a percent sign (the value is a percentage figure, 4.5 means 4.5%). Defaults to `number`.
   */
  format?: SliderFieldFormat;
  /** Decimal places shown in the pill. Defaults to the decimals in `step` or the value. */
  fractionDigits?: number;
  /** Fixed text before the value in the pill (plain `number` format only), for example "£". */
  unitPrefix?: string;
  /** Fixed text after the value in the pill (plain `number` format only), for example "/mo". */
  unitSuffix?: string;
  /** Formats the value for assistive tech (aria-valuetext). Defaults to the pill format. */
  formatValue?: (value: number) => string;
  helperText?: string;
  /** Content after the label, for example an `InfoTip`. */
  labelAddon?: ReactNode;
  /**
   * Extra ids for the slider's and the pill's `aria-describedby`, for example an `InfoTip`
   * `descriptionId`, so text kept behind an info button is still read with the field.
   */
  describedBy?: string;
  onChange: (value: number) => void;
  /** Called when the pill is blurred while empty. */
  onClear?: () => void;
  className?: string;
  disabled?: boolean;
}

/** Parses en-GB typed entry: strips currency and percent signs, grouping commas and spaces. */
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;
// Commas are only accepted as thousands grouping ("1,250" yes, "1,5" no).
const GROUPED_NUMBER = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/;

export const parseSliderEntry = (text: string): number | null => {
  const cleaned = text.replaceAll(/[\p{Sc}%\s]/gu, "");
  if (!PLAIN_NUMBER.test(cleaned) && !GROUPED_NUMBER.test(cleaned)) {
    return null;
  }
  const parsed = Number(cleaned.replaceAll(",", ""));
  return Number.isFinite(parsed) ? parsed : null;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export const SliderField: FC<SliderFieldProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  bands,
  format = "number",
  fractionDigits,
  unitPrefix = "",
  unitSuffix = "",
  formatValue,
  helperText,
  labelAddon,
  describedBy,
  onChange,
  onClear,
  className,
  disabled,
}) => {
  const inputId = useId();
  const helperId = useId();
  const selectFrame = useRef<number | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const known = typeof value === "number" && Number.isFinite(value);

  const formatBare = (n: number): string => {
    const digits = Math.min(fractionDigits ?? Math.max(decimalsOf(step), decimalsOf(n)), 6);
    if (format === "currency") {
      return formatMoney(n, { fractionDigits: digits > 0 ? 2 : 0 }).text;
    }
    if (format === "percent") {
      return formatNumber(n, { kind: "percent", fractionDigits: digits }).text;
    }
    return formatNumber(n, { fractionDigits: digits }).text;
  };

  const display = known ? formatBare(value) : "";
  const valueText = known
    ? formatValue
      ? formatValue(value)
      : `${unitPrefix}${formatBare(value)}${unitSuffix}`
    : "Not set";

  const cancelSelect = () => {
    if (selectFrame.current !== null) {
      cancelAnimationFrame(selectFrame.current);
    }
    selectFrame.current = null;
  };
  useEffect(() => cancelSelect, []);

  // The filled part of the track is driven by a custom property in the style attribute (same
  // approach as ProgressBar's dynamic width). Rendering it with the element, rather than from an
  // effect, means server-rendered markup already has the right fill and nothing flashes.
  const current = known ? clamp(value, min, max) : min;
  // A stepped slider's range input runs over stop positions (0 to the last stop), so each stop
  // gets the same width of track; the field reports real values to assistive tech.
  const stops = useMemo(() => (bands ? sliderStops(min, max, bands) : null), [bands, min, max]);
  const position = stops ? nearestStop(stops, current) : current;
  const span = stops ? stops.length - 1 : max - min;
  const fillPct = span > 0 ? ((stops ? position : current - min) / span) * 100 : 0;
  const fillStyle = { "--slider-fill": `${fillPct}%` } as CSSProperties;

  const handleSliderChange = (e: ChangeEvent<HTMLInputElement>) => {
    setDraft(null);
    const raw = Number(e.target.value);
    onChange(stops ? (stops[raw] ?? current) : raw);
  };

  // Arrow keys step by `step` (one stop with bands), PageUp/PageDown by a tenth of the range,
  // Home/End jump to the ends.
  // Handled explicitly (the native range behaviour matches) so it is identical in every browser
  // and testable.
  const handleSliderKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (disabled || e.altKey || e.ctrlKey || e.metaKey) {
      return;
    }
    if (stops) {
      const last = stops.length - 1;
      const pageStops = Math.max(1, Math.round(last / 10));
      // The next stop above or below the value, also from a typed value between stops.
      const up = stops.findIndex((stop) => stop > current);
      const down = stops.filter((stop) => stop < current).length - 1;
      const target = new Map([
        ["ArrowRight", up === -1 ? last : up],
        ["ArrowUp", up === -1 ? last : up],
        ["ArrowLeft", Math.max(0, down)],
        ["ArrowDown", Math.max(0, down)],
        ["PageUp", position + pageStops],
        ["PageDown", position - pageStops],
        ["Home", 0],
        ["End", last],
      ]).get(e.key);
      if (target === undefined) {
        return;
      }
      e.preventDefault();
      const next = stops[clamp(target, 0, last)] ?? current;
      setDraft(null);
      if (next !== value) {
        onChange(next);
      }
      return;
    }
    const page = Math.max(step, Math.round((max - min) / 10 / step) * step);
    let next: number;
    switch (e.key) {
      case "ArrowRight":
      case "ArrowUp":
        next = current + step;
        break;
      case "ArrowLeft":
      case "ArrowDown":
        next = current - step;
        break;
      case "PageUp":
        next = current + page;
        break;
      case "PageDown":
        next = current - page;
        break;
      case "Home":
        next = min;
        break;
      case "End":
        next = max;
        break;
      default:
        return;
    }
    e.preventDefault();
    const places = Math.max(decimalsOf(step), decimalsOf(min));
    const rounded = Number(clamp(next, min, max).toFixed(places));
    setDraft(null);
    if (rounded !== value) {
      onChange(rounded);
    }
  };

  const handlePillChange = (e: ChangeEvent<HTMLInputElement>) => {
    const text = e.target.value;
    setDraft(text);
    const parsed = parseSliderEntry(text);
    // Only in-range entries apply live; out-of-range entries clamp on blur.
    if (parsed !== null && parsed >= min && parsed <= max) {
      onChange(parsed);
    }
  };

  const handlePillFocus = (e: FocusEvent<HTMLInputElement>) => {
    // Edit the plain number without symbols or grouping.
    const initial = known ? String(value) : "";
    setDraft(initial);
    const el = e.currentTarget;
    cancelSelect();
    selectFrame.current = requestAnimationFrame(() => {
      selectFrame.current = null;
      // Only select the untouched text: never swallow characters the user has already typed.
      if (el.value === initial) {
        el.select();
      }
    });
  };

  const handlePillBlur = () => {
    cancelSelect();
    if (draft === null) {
      return;
    }
    const parsed = parseSliderEntry(draft);
    if (parsed === null) {
      // Empty stays empty: never coerce a blank pill to 0.
      if (draft.trim() === "") {
        onClear?.();
      }
      setDraft(null);
      return;
    }
    const clamped = clamp(parsed, min, max);
    if (clamped !== value) {
      onChange(clamped);
    }
    setDraft(null);
  };

  const showAffixes = format === "number";
  const fieldDescribedBy =
    [helperText ? helperId : undefined, describedBy].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cx(sliderFieldContainer(), className)}>
      <div className={sliderFieldHeader()}>
        {labelAddon ? (
          <span className={sliderFieldLabelRow()}>
            <label className={sliderFieldLabel()} htmlFor={inputId}>
              {label}
            </label>
            {labelAddon}
          </span>
        ) : (
          <label className={sliderFieldLabel()} htmlFor={inputId}>
            {label}
          </label>
        )}
        <div className={sliderFieldValuePill({ disabled: !!disabled })}>
          {showAffixes && unitPrefix && <span className={sliderPillAffix()}>{unitPrefix}</span>}
          <input
            // The helper text is read with the value box too: it is where a figure is typed.
            aria-describedby={fieldDescribedBy}
            aria-label={`${label} input`}
            autoComplete="off"
            className={sliderPillInput()}
            data-focus-managed=""
            disabled={disabled}
            // A range below zero needs a minus key, which the decimal keypad lacks on iOS. Money
            // takes pence whatever the slider's step, and the numeric keypad has no point.
            inputMode={
              min < 0
                ? "text"
                : format === "currency" || decimalsOf(step) > 0
                  ? "decimal"
                  : "numeric"
            }
            placeholder="Not set"
            // Wide enough for the whole value plus a character of room ("Not set" when empty).
            size={Math.max(4, (draft ?? display).length || "Not set".length) + 1}
            type="text"
            value={draft ?? display}
            onBlur={handlePillBlur}
            onChange={handlePillChange}
            onFocus={handlePillFocus}
          />
          {showAffixes && unitSuffix && <span className={sliderPillAffix()}>{unitSuffix}</span>}
        </div>
      </div>

      <input
        aria-describedby={fieldDescribedBy}
        aria-label={label}
        aria-valuetext={valueText}
        className={sliderInputTrack()}
        disabled={disabled}
        id={inputId}
        {...(stops
          ? {
              "aria-valuemax": max,
              "aria-valuemin": min,
              "aria-valuenow": current,
              max: stops.length - 1,
              min: 0,
              step: 1,
              value: position,
            }
          : { max, min, step, value: current })}
        style={fillStyle}
        type="range"
        onChange={handleSliderChange}
        onKeyDown={handleSliderKeyDown}
      />

      {helperText && (
        <span className={sliderHelperText()} id={helperId}>
          {helperText}
        </span>
      )}
    </div>
  );
};

export default SliderField;
