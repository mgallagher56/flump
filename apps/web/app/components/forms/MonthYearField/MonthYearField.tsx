import { formatMonthYear } from "@flump/format";
import { controlProps, FormField, InfoTip, Select } from "@repo/ui";
import type { FC } from "react";
import { monthAndYear } from "./MonthYearField.styles";

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => {
  const value = String(index + 1).padStart(2, "0");
  const [label = value] = formatMonthYear(`2026-${value}-01`, { month: "long" }).split(" ");
  return { value, label };
});

export interface MonthYearFieldProps {
  /** Prefix for the two lists' ids: `-month` and `-year` after it. */
  id: string;
  label: string;
  /** What the month means, behind an i beside the label (F14). */
  info?: string;
  /** Marks the label "(optional)". */
  optional?: boolean;
  error?: string;
  /** "YYYY-MM", or null for none. */
  value: string | null;
  years: ReadonlyArray<string>;
  /** The whole month for one picked in the list ("03"), with the year it falls in. */
  pick: (month: string) => string;
  /** The first line of the month list: "No month" where the field can stay empty. */
  emptyLabel: string;
  onChange: (value: string | null) => void;
}

/**
 * A month and a year, each a list, so every browser offers the same picker. Clearing the month
 * clears both, so half a date cannot be left behind.
 */
export const MonthYearField: FC<MonthYearFieldProps> = ({
  id,
  label,
  info,
  optional = false,
  error,
  value,
  years,
  pick,
  emptyLabel,
  onChange,
}) => {
  const month = value?.slice(5) ?? "";
  const infoId = `${id}-info`;
  return (
    <FormField
      error={error}
      id={`${id}-month`}
      label={label}
      labelAddon={
        info ? (
          <InfoTip descriptionId={infoId} term={label}>
            {info}
          </InfoTip>
        ) : undefined
      }
      optional={optional}
    >
      {(field) => {
        const describedBy =
          [field.describedBy, info ? infoId : undefined].filter(Boolean).join(" ") || undefined;
        return (
          <div className={monthAndYear()}>
            <Select
              {...controlProps(field)}
              aria-describedby={describedBy}
              aria-label={`${label}, month`}
              data-testid={`${id}-month`}
              options={MONTH_OPTIONS}
              placeholder={emptyLabel}
              value={month}
              onChange={(event) => onChange(event.target.value ? pick(event.target.value) : null)}
            />
            <Select
              {...controlProps(field)}
              aria-describedby={describedBy}
              aria-label={`${label}, year`}
              data-testid={`${id}-year`}
              disabled={value === null}
              id={`${id}-year`}
              options={years.map((year) => ({ value: year, label: year }))}
              placeholder={value === null ? "Year" : undefined}
              value={value?.slice(0, 4) ?? ""}
              onChange={(event) => onChange(`${event.target.value}-${month}`)}
            />
          </div>
        );
      }}
    </FormField>
  );
};
