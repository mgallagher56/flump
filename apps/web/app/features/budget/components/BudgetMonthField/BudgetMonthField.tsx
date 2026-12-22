import { budgetMonthLabel, DATES } from "@flump/copy/budget";
import { budgetYearChoices, pickBudgetMonth } from "@flump/finance-engine";
import type { BudgetMonth } from "@flump/finance-engine";
import { controlProps, FormField, InfoTip, Select } from "@repo/ui";
import type { FC } from "react";
import { monthAndYear } from "./BudgetMonthField.styles";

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
  const years = budgetYearChoices(value, today).map((option) => ({ value: option, label: option }));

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
            onChange={(event) => {
              const next = event.target.value;
              onChange(next ? pickBudgetMonth(next, value, today) : null);
            }}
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
