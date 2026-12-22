import { budgetMonthLabel, DATES } from "@flump/copy/budget";
import type { BudgetMonth } from "@flump/finance-engine";
import { controlProps, FormField, InfoTip, Select } from "@repo/ui";
import type { FC } from "react";
import { monthAndYear } from "./BudgetMonthField.styles";

/** How far ahead a month can be picked: past the longest child or loan cost a budget holds. */
const YEARS_AHEAD = 30;
/** How far back, for a line that has already started, changed or ended. */
const YEARS_BACK = 10;

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => {
  const value = String(index + 1).padStart(2, "0");
  return { value, label: budgetMonthLabel(`2026-${value}`).split(" ")[0] ?? value };
});

export interface BudgetMonthFieldProps {
  /** Prefix for the two lists' ids: `-month` and `-year` after it. */
  id: string;
  label: string;
  /** What the month means, behind an i beside the label (F14). */
  info?: string;
  /** Marks the label "(optional)". */
  optional?: boolean;
  error?: string;
  /** "YYYY-MM", or null for none. */
  value: BudgetMonth | null;
  /** This month: a month picked first takes its next year from here. */
  today: BudgetMonth;
  /** The first line of the month list: "No month" where the field can stay empty. */
  emptyLabel: string;
  onChange: (value: BudgetMonth | null) => void;
}

/**
 * A month and a year, each a list, so every browser offers the same picker. Picking a month fills
 * in the year it next falls in, and clearing the month clears both, so half a date cannot be left
 * behind.
 */
export const BudgetMonthField: FC<BudgetMonthFieldProps> = ({
  id,
  label,
  info,
  optional = false,
  error,
  value,
  today,
  emptyLabel,
  onChange,
}) => {
  const month = value?.slice(5) ?? "";
  const year = value?.slice(0, 4) ?? "";
  const thisYear = Number(today.slice(0, 4));
  const saved = value === null ? thisYear : Number(year);
  const firstYear = Math.min(thisYear - YEARS_BACK, saved);
  const lastYear = Math.max(thisYear + YEARS_AHEAD, saved);
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, index) => {
    const option = String(firstYear + index);
    return { value: option, label: option };
  });
  const pickMonth = (next: string) => {
    if (!next) {
      onChange(null);
      return;
    }
    const nextYear = year || String(next < today.slice(5) ? thisYear + 1 : thisYear);
    onChange(`${nextYear}-${next}`);
  };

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
      {(field) => (
        <div className={monthAndYear()}>
          <Select
            {...controlProps(field)}
            aria-describedby={
              [field.describedBy, info ? infoId : undefined].filter(Boolean).join(" ") || undefined
            }
            aria-label={`${label}, ${DATES.month.toLowerCase()}`}
            data-testid={`${id}-month`}
            options={MONTH_OPTIONS}
            placeholder={emptyLabel}
            value={month}
            onChange={(event) => pickMonth(event.target.value)}
          />
          <Select
            {...controlProps(field)}
            aria-describedby={
              [field.describedBy, info ? infoId : undefined].filter(Boolean).join(" ") || undefined
            }
            aria-label={`${label}, ${DATES.year.toLowerCase()}`}
            data-testid={`${id}-year`}
            disabled={value === null}
            id={`${id}-year`}
            options={years}
            placeholder={value === null ? DATES.year : undefined}
            value={year}
            onChange={(event) => onChange(`${event.target.value}-${month}`)}
          />
        </div>
      )}
    </FormField>
  );
};
