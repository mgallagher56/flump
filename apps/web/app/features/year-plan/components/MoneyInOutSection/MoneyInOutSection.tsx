import { categoryLabel } from "@flump/copy/budgetShared";
import {
  barText,
  largestText,
  lineDatesText,
  MONEY_IN_OUT,
  notSetText,
  YEAR_PLAN,
  yearPlanDigits,
  yearPlanMoney,
} from "@flump/copy/yearPlan";
import { isFigureKnown, selectMoneyInOut } from "@flump/finance-engine";
import type { MoneyInOutBar, YearPlan, YearPlanLine } from "@flump/finance-engine";
import { ArrowUpDown } from "@flump/icons/web";
import { Card, Icon, PageSection, Table, TBody, Td, Th, THead } from "@repo/ui";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import type { FC, ReactNode } from "react";
import { moneyInOut, partFill, partSwatch } from "./MoneyInOutSection.styles";

export interface MoneyInOutSectionProps {
  plan: YearPlan;
}

type Part = "income" | "goingOut" | "saved" | "leftOver";

const PART_NAMES: Record<Part, string> = {
  income: YEAR_PLAN.moneyIn,
  goingOut: YEAR_PLAN.goingOut,
  saved: YEAR_PLAN.saved,
  leftOver: YEAR_PLAN.leftOver,
};

const PART_GAP = 0.006;

const Bar: FC<{ bar: MoneyInOutBar }> = ({ bar }) => {
  const slots = moneyInOut();
  const parts: Array<{ part: Part; x: number; y: number; width: number }> =
    bar.kind === "parts"
      ? [
          { part: "goingOut", x: 0, y: 0, width: bar.goingOut },
          { part: "saved", x: bar.goingOut, y: 0, width: bar.saved },
          { part: "leftOver", x: bar.goingOut + bar.saved, y: 0, width: bar.leftOver },
        ]
      : [
          { part: "income", x: 0, y: 0, width: bar.income },
          { part: "goingOut", x: 0, y: 1.2, width: bar.out },
        ];
  const drawn = parts.filter(({ width }) => width > 0);
  return (
    <>
      <svg
        aria-hidden="true"
        className={slots.bar}
        data-kind={bar.kind}
        preserveAspectRatio="none"
        viewBox={bar.kind === "parts" ? "0 0 1 1" : "0 0 1 2.2"}
      >
        {drawn.map(({ part, x, y, width }) => (
          <rect
            className={partFill({ part })}
            data-part={part}
            height="1"
            key={part}
            width={x + width < 1 ? Math.max(width - PART_GAP, width / 2) : width}
            x={x}
            y={y}
          />
        ))}
      </svg>
      <ul aria-hidden="true" className={slots.legend}>
        {drawn.map(({ part }) => (
          <li className={slots.legendItem} key={part}>
            <span className={partSwatch({ part })} />
            {bar.kind === "against" && part === "goingOut"
              ? MONEY_IN_OUT.againstOut
              : PART_NAMES[part]}
          </li>
        ))}
      </ul>
    </>
  );
};

interface GroupRowsProps {
  id: string;
  name: string;
  total: string;
  share?: ReactNode;
  lines: ReadonlyArray<YearPlanLine>;
  digits: 0 | 2;
  isTotal?: boolean;
}

const GroupRows: FC<GroupRowsProps> = ({ id, name, total, share, lines, digits, isTotal }) => {
  const [open, setOpen] = useState(false);
  const slots = moneyInOut();
  const rowId = (line: YearPlanLine) => `money-${id}-${line.id}`;
  return (
    <>
      <tr className={isTotal ? slots.totalRow : undefined}>
        <Th scope="row">
          {lines.length > 0 ? (
            <button
              aria-expanded={open}
              className={slots.opener}
              onClick={() => setOpen(!open)}
              type="button"
            >
              {name}
              <span className={slots.chevron}>
                <Icon icon={ChevronDown} size="sm" />
              </span>
            </button>
          ) : (
            name
          )}
        </Th>
        <Td numeric>{total}</Td>
        <Td numeric>{share}</Td>
      </tr>
      {open
        ? lines.map((line) => (
            <tr className={slots.lineRow} id={rowId(line)} key={line.id}>
              <Th scope="row">
                <span className={slots.lineName}>{line.name}</span>
                {lineDatesText(line) ? (
                  <span className={slots.lineDates}>{lineDatesText(line)}</span>
                ) : null}
              </Th>
              <Td numeric>{yearPlanMoney(line.amount, digits)}</Td>
              <Td numeric />
            </tr>
          ))
        : null}
    </>
  );
};

export const MoneyInOutSection: FC<MoneyInOutSectionProps> = ({ plan }) => {
  const slots = moneyInOut();
  const year = selectMoneyInOut(plan);
  const digits = yearPlanDigits(plan);
  const money = (value: number) => yearPlanMoney(value, digits);
  return (
    <PageSection
      description={MONEY_IN_OUT.description}
      domain="budget"
      icon={ArrowUpDown}
      id="money-in-out"
      title={MONEY_IN_OUT.title}
    >
      <Card grain="standard" padding="lg">
        {isFigureKnown(year) ? (
          <div className={slots.stack}>
            {year.value.bar ? (
              <>
                <Bar bar={year.value.bar} />
                <p className={slots.text}>{barText(year.value, digits)}</p>
              </>
            ) : null}
            <Table appearance="soft" caption={MONEY_IN_OUT.title}>
              <THead>
                <tr>
                  <Th>{MONEY_IN_OUT.item}</Th>
                  <Th numeric>{MONEY_IN_OUT.total}</Th>
                  <Th numeric>{MONEY_IN_OUT.share}</Th>
                </tr>
              </THead>
              <TBody>
                <GroupRows
                  digits={digits}
                  id="in"
                  isTotal
                  lines={year.value.incomeLines}
                  name={YEAR_PLAN.moneyIn}
                  total={plan.hasIncome ? money(year.value.income) : YEAR_PLAN.notSet}
                />
                {year.value.groups.map((group) => (
                  <GroupRows
                    digits={digits}
                    id={group.category}
                    key={group.category}
                    lines={group.lines}
                    name={categoryLabel(group.category)}
                    share={group.share?.label}
                    total={money(group.total)}
                  />
                ))}
                <GroupRows
                  digits={digits}
                  id="out"
                  isTotal
                  lines={[]}
                  name={YEAR_PLAN.goingOut}
                  total={money(year.value.goingOut)}
                />
                <GroupRows
                  digits={digits}
                  id="saved"
                  isTotal
                  lines={year.value.savedLines}
                  name={YEAR_PLAN.saved}
                  total={money(year.value.saved)}
                />
                <GroupRows
                  digits={digits}
                  id="left-over"
                  isTotal
                  lines={[]}
                  name={(year.value.leftOver ?? 0) < 0 ? MONEY_IN_OUT.short : YEAR_PLAN.leftOver}
                  total={
                    year.value.leftOver === null
                      ? YEAR_PLAN.notSet
                      : money(Math.abs(year.value.leftOver))
                  }
                />
              </TBody>
            </Table>
            {year.value.largest ? (
              <p className={slots.text}>{largestText(year.value.largest, digits)}</p>
            ) : null}
          </div>
        ) : (
          <p className={slots.text}>{notSetText(plan.notSet)}</p>
        )}
      </Card>
    </PageSection>
  );
};
