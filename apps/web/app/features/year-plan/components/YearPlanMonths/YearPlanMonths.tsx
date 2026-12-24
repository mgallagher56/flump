import { budgetMonthLabel } from "@flump/copy/budget";
import {
  landsText,
  monthResult,
  shortBy,
  shortMonthName,
  YEAR_PLAN,
  yearPlanDigits,
  yearPlanMoney,
} from "@flump/copy/yearPlan";
import { isFigureKnown } from "@flump/finance-engine";
import type { YearPlan, YearPlanFigures, YearPlanMonth } from "@flump/finance-engine";
import { Card } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { YearPlanMonthDetail } from "../YearPlanMonthDetail/YearPlanMonthDetail";
import { monthBar, monthsLayout } from "./YearPlanMonths.styles";

export interface YearPlanMonthsProps {
  plan: YearPlan;
}

const ROWS = [
  { key: "income", label: YEAR_PLAN.moneyIn },
  { key: "goingOut", label: YEAR_PLAN.goingOut },
  { key: "saved", label: YEAR_PLAN.saved },
  { key: "leftOver", label: YEAR_PLAN.leftOver },
] as const;

const knownLeftOver = ({ figures }: YearPlanMonth): number | null =>
  isFigureKnown(figures) ? figures.value.leftOver : null;

/** Left over to the right of the middle, short to the left, against the plan's largest. */
const LeftOverBar: FC<{ leftOver: number; largest: number }> = ({ leftOver, largest }) => {
  const width = largest === 0 ? 0 : Math.abs(leftOver) / largest;
  const slots = monthBar();
  return (
    <svg aria-hidden="true" className={slots.track} preserveAspectRatio="none" viewBox="-1 0 2 1">
      <rect
        className={leftOver < 0 ? slots.short : slots.leftOver}
        height="1"
        width={width}
        x={leftOver < 0 ? -width : 0}
      />
      <line className={slots.middle} x1="0" x2="0" y2="1" />
    </svg>
  );
};

function cellText(figures: YearPlanFigures | null, key: keyof YearPlanFigures, digits: 0 | 2) {
  const value = figures?.[key] ?? null;
  if (value === null) {
    return YEAR_PLAN.notSet;
  }
  return key === "leftOver" && value < 0 ? shortBy(-value, digits) : yearPlanMoney(value, digits);
}

/**
 * The twelve months: a row each on a narrow page, a column each from `lg`. One list for both, so a
 * month opens under itself or under the columns.
 */
export const YearPlanMonths: FC<YearPlanMonthsProps> = ({ plan }) => {
  const [open, setOpen] = useState<string | null>(null);
  const digits = yearPlanDigits(plan);
  const slots = monthsLayout();
  const largest = Math.max(...plan.months.map((month) => Math.abs(knownLeftOver(month) ?? 0)));
  return (
    <Card grain="standard" padding="none">
      <div className={slots.scroll}>
        <div className={slots.grid}>
          <div aria-hidden="true" className={slots.labels}>
            <span className={slots.corner} />
            {ROWS.map(({ key, label }) => (
              <span className={slots.label} data-row={key} key={key}>
                {label}
              </span>
            ))}
          </div>
          <ul aria-label={YEAR_PLAN.monthsTitle} className={slots.list}>
            {plan.months.map((month) => {
              const isOpen = open === month.month;
              const detailId = `year-plan-${month.month}`;
              const leftOver = knownLeftOver(month);
              const lands = landsText(month.lines, digits);
              return (
                <li className={slots.month} data-timing={month.timing} key={month.month}>
                  <button
                    aria-controls={isOpen ? detailId : undefined}
                    aria-expanded={isOpen}
                    className={slots.head}
                    onClick={() => setOpen(isOpen ? null : month.month)}
                    type="button"
                  >
                    <span className={slots.columnName}>
                      <span aria-hidden="true">{shortMonthName(month.month)}</span>
                      <span aria-hidden="true" className={slots.year}>
                        {month.month.slice(0, 4)}
                      </span>
                      <span className={slots.spoken}>{budgetMonthLabel(month.month)}</span>
                    </span>
                    <span className={slots.rowName}>
                      <span>
                        {budgetMonthLabel(month.month).slice(0, -5)}
                        <span className={slots.spoken}> {month.month.slice(0, 4)}</span>
                      </span>
                    </span>
                    {leftOver === null ? null : (
                      <LeftOverBar largest={largest} leftOver={leftOver} />
                    )}
                    <span className={slots.rowResult} data-short={month.short ? "" : undefined}>
                      {monthResult(month, digits)}
                    </span>
                    {month.timing === "ahead" && !lands ? null : (
                      <span className={slots.note}>
                        {month.timing === "past" ? YEAR_PLAN.past : lands || YEAR_PLAN.thisMonth}
                      </span>
                    )}
                  </button>
                  <dl className={slots.figures}>
                    {ROWS.map(({ key, label }) => (
                      <div
                        className={slots.cell}
                        data-row={key}
                        data-short={key === "leftOver" && month.short ? "" : undefined}
                        key={key}
                      >
                        <dt className={slots.spoken}>{label}</dt>
                        <dd className={slots.amount}>
                          {cellText(
                            isFigureKnown(month.figures) ? month.figures.value : null,
                            key,
                            digits,
                          )}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {isOpen ? (
                    <div className={slots.detail} id={detailId}>
                      <YearPlanMonthDetail digits={digits} month={month} notSet={plan.notSet} />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </Card>
  );
};
