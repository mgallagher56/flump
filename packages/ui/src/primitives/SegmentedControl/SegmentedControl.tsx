import { useId, useRef, useState } from "react";
import type { ReactElement } from "react";
import { cx } from "../../../styled-system/css";
import { useSlidingMarker } from "../../hooks/useSlidingMarker";
import { visuallyHiddenRecipe } from "../VisuallyHidden/VisuallyHidden.styles";
import { segmentedControlRecipe } from "./SegmentedControl.styles";

export interface SegmentedControlOption<V extends string = string> {
  value: V;
  /** Short words, e.g. "Typed figure". */
  label: string;
  disabled?: boolean;
}

export interface SegmentedControlProps<V extends string = string> {
  /** Names the choice, rendered as the fieldset `<legend>`. */
  legend: string;
  /** Keep the legend for screen readers only, where the row already shows what is chosen for. */
  hideLegend?: boolean;
  options: ReadonlyArray<SegmentedControlOption<V>>;
  /** Controlled value; `null` controls it with no option chosen (a saved value none of them names). */
  value?: V | null;
  /** Uncontrolled initial value. */
  defaultValue?: V;
  onValueChange?: (value: V) => void;
  /** Shared radio `name`; defaults to a generated one. */
  name?: string;
  disabled?: boolean;
  /** Base id; defaults to a generated one. */
  id?: string;
  /** Ids of text that explains the choice. */
  "aria-describedby"?: string;
  className?: string;
  "data-testid"?: string;
}

/**
 * One setting with two to four short options (the web's shared "choose one" control). A native
 * radio group underneath: one tab stop, arrow keys move and select, Space selects, and a screen
 * reader hears "radio, 1 of 2, checked" rather than a row of toggle buttons.
 */
export const SegmentedControl = <V extends string = string>({
  legend,
  hideLegend = false,
  options,
  value,
  defaultValue,
  onValueChange,
  name,
  disabled = false,
  id,
  "aria-describedby": describedBy,
  className,
  "data-testid": testId,
}: SegmentedControlProps<V>): ReactElement => {
  const generatedId = useId().replaceAll(":", "");
  const baseId = id ?? generatedId;
  const groupName = name ?? baseId;
  const [internal, setInternal] = useState(defaultValue);
  const selected = value !== undefined ? value : internal;
  const classes = segmentedControlRecipe();
  const trackRef = useRef<HTMLDivElement>(null);
  useSlidingMarker(trackRef, { selector: "[data-current]", current: selected });

  const select = (next: V) => {
    if (value === undefined) {
      setInternal(next);
    }
    onValueChange?.(next);
  };

  return (
    <fieldset
      aria-describedby={describedBy}
      className={cx(classes.root, className)}
      data-testid={testId}
      disabled={disabled}
      id={baseId}
    >
      <legend className={cx(classes.legend, hideLegend && visuallyHiddenRecipe())}>{legend}</legend>
      <div className={classes.track} ref={trackRef}>
        {options.map((option) => {
          const optionId = `${baseId}-${option.value}`;
          const isDisabled = disabled || option.disabled;
          return (
            <label
              className={classes.segment}
              data-current={selected === option.value ? "" : undefined}
              data-disabled={isDisabled ? "true" : undefined}
              htmlFor={optionId}
              key={option.value}
            >
              <input
                checked={selected === option.value}
                className={classes.input}
                disabled={isDisabled}
                id={optionId}
                name={groupName}
                onChange={() => select(option.value)}
                type="radio"
                value={option.value}
              />
              <span className={classes.label}>{option.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
};

export default SegmentedControl;
