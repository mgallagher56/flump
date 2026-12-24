import { budgetMonthLabel, DATED_LINES } from "@flump/copy/budget";
import { categoryLabel } from "@flump/copy/budgetShared";
import {
  leftOverText,
  notSetText,
  shortMonthText,
  YEAR_PLAN,
  yearPlanMoney,
} from "@flump/copy/yearPlan";
import { isFigureKnown } from "@flump/finance-engine";
import type { YearPlanLineKind, YearPlanMonth } from "@flump/finance-engine";
import { DataList } from "@repo/ui";
import type { FC } from "react";
import { detailLayout } from "./YearPlanMonthDetail.styles";

export interface YearPlanMonthDetailProps {
  month: YearPlanMonth;
  digits: 0 | 2;
  notSet: ReadonlyArray<string>;
}

const KINDS: ReadonlyArray<{ kind: YearPlanLineKind; title: string }> = [
  { kind: "in", title: YEAR_PLAN.moneyIn },
  { kind: "out", title: YEAR_PLAN.goingOut },
  { kind: "saved", title: YEAR_PLAN.saved },
];

const TOTAL = { in: "income", out: "goingOut", saved: "saved" } as const;

/** One month opened: what comes in, goes out and is saved, and where a short month could draw. */
export const YearPlanMonthDetail: FC<YearPlanMonthDetailProps> = ({ month, digits, notSet }) => {
  const slots = detailLayout();
  const id = `year-plan-detail-${month.month}`;
  const figures = isFigureKnown(month.figures) ? month.figures.value : null;
  const shown = KINDS.map((group) => ({
    ...group,
    lines: month.lines.filter((line) => line.kind === group.kind),
  })).filter((group) => group.lines.length > 0);
  return (
    <section aria-labelledby={id} className={slots.root}>
      <header className={slots.header}>
        <h3 className={slots.title} id={id}>
          {budgetMonthLabel(month.month)}
        </h3>
        {figures?.leftOver == null ? null : (
          <p className={slots.text}>{leftOverText(figures.leftOver, digits)}</p>
        )}
        {month.timing === "past" ? <p className={slots.text}>{YEAR_PLAN.past}</p> : null}
      </header>
      {month.short ? (
        <div className={slots.short}>
          <h4 className={slots.groupTitle}>{YEAR_PLAN.shortFrom}</h4>
          <ul className={slots.sentences}>
            {shortMonthText(month.short, digits).map((sentence) => (
              <li key={sentence}>{sentence}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {figures ? null : <p className={slots.text}>{notSetText(notSet)}</p>}
      {figures && shown.length === 0 ? <p className={slots.text}>{YEAR_PLAN.noLines}</p> : null}
      <div className={slots.groups}>
        {shown.map(({ kind, title, lines }) => (
          <div className={slots.group} key={kind}>
            <h4 className={slots.groupTitle} id={`${id}-${kind}`}>
              {title}
              <span className={slots.groupTotal}>
                {yearPlanMoney(figures?.[TOTAL[kind]] ?? 0, digits)}
              </span>
            </h4>
            <DataList
              items={lines.map((line) => ({
                id: line.id,
                label: line.name,
                secondary: kind === "out" ? categoryLabel(line.category) : undefined,
                value: line.amount,
                valueProps: { fractionDigits: digits, size: "sm" },
              }))}
              labelledBy={`${id}-${kind}`}
              noun={DATED_LINES.entry}
            />
          </div>
        ))}
      </div>
    </section>
  );
};
