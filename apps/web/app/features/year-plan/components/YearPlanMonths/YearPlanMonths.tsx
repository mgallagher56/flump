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
import { useCallback, useState } from "react";
import type { FC } from "react";
import { useCodeOnOpen } from "~/hooks/useCodeOnOpen";
import { monthBar, monthsLayout } from "./YearPlanMonths.styles";

/** What a pressed month opens. Fetched once the page is up, so it stays out of its first load. */
const loadDetail = async () => ({
  Detail: (await import("../YearPlanMonthDetail/YearPlanMonthDetail")).YearPlanMonthDetail,
});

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

const TIMING = { past: YEAR_PLAN.past, current: YEAR_PLAN.thisMonth, ahead: "" } as const;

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

function cellText(
  { figures }: YearPlanMonth,
  key: keyof YearPlanFigures,
  { hasIncome }: YearPlan,
): string {
  const value = isFigureKnown(figures) ? figures.value[key] : null;
  if (value === null || (key === "income" && !hasIncome)) {
    return YEAR_PLAN.notSet;
  }
  return key === "leftOver" && value < 0 ? shortBy(-value, 0) : yearPlanMoney(value, 0);
}

export const YearPlanMonths: FC<YearPlanMonthsProps> = ({ plan }) => {
  const [open, setOpen] = useState<string | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const code = useCodeOnOpen(loadDetail, { open: open !== null, ahead: true, onFailed: close });
  const digits = yearPlanDigits(plan);
  const slots = monthsLayout();
  const largest = Math.max(...plan.months.map((month) => Math.abs(knownLeftOver(month) ?? 0)));
  const has = (timing: YearPlanMonth["timing"]) => plan.months.some((m) => m.timing === timing);
  const keys = [
    has("current") ? YEAR_PLAN.thisMonthKey : "",
    has("past") ? YEAR_PLAN.pastKey : "",
    digits === 2 ? YEAR_PLAN.poundsKey : "",
  ].filter(Boolean);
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
              const isOpen = code !== null && open === month.month;
              const detailId = `year-plan-${month.month}`;
              const leftOver = knownLeftOver(month);
              const isShort = leftOver !== null && leftOver < 0;
              const lands = landsText(month.lines, digits);
              const timing = TIMING[month.timing];
              const notes = [timing, month.timing === "past" ? "" : lands].filter(Boolean);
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
                      <span className={slots.spoken}>
                        {[budgetMonthLabel(month.month), timing].filter(Boolean).join(", ")}
                      </span>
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
                    <span className={slots.rowResult} data-short={isShort ? "" : undefined}>
                      {monthResult(month, digits)}
                    </span>
                    {notes.length > 0 ? (
                      <span className={slots.note}>{notes.join(". ")}</span>
                    ) : null}
                  </button>
                  <dl className={slots.figures}>
                    {ROWS.map(({ key, label }) => (
                      <div
                        className={slots.cell}
                        data-row={key}
                        data-short={key === "leftOver" && isShort ? "" : undefined}
                        key={key}
                      >
                        <dt className={slots.spoken}>{label}</dt>
                        <dd className={slots.amount}>{cellText(month, key, plan)}</dd>
                      </div>
                    ))}
                  </dl>
                  {isOpen ? (
                    <div className={slots.detail} id={detailId}>
                      <code.Detail digits={digits} month={month} notSet={plan.notSet} />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      {keys.length > 0 ? <p className={slots.key}>{keys.join(" ")}</p> : null}
    </Card>
  );
};
