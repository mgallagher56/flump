import { PLAN_RESULT as COPY } from "@flump/copy/planAChange";
import { isFigureKnown } from "@flump/finance-engine/budget";
import type { PlanComparison, YearPlanMonth } from "@flump/finance-engine/plans";
import { formatMonthYear } from "@flump/format";
import {
  Money,
  SegmentedControl,
  StatusBadge,
  Table,
  Tabs,
  TBody,
  Td,
  Th,
  THead,
  Tr,
} from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { monthsHead, monthsRoot, monthsTable } from "./PlanMonths.styles";

const FIGURES = [
  { value: "leftOver", label: COPY.leftOver },
  { value: "income", label: COPY.moneyIn },
  { value: "goingOut", label: COPY.goingOut },
  { value: "saved", label: COPY.saved },
] as const;
type FigureKey = (typeof FIGURES)[number]["value"];

const amount = ({ figures }: YearPlanMonth, key: FigureKey): number | null =>
  isFigureKnown(figures) ? figures.value[key] : null;

export interface PlanMonthsProps {
  periods: PlanComparison["periods"];
}

export const PlanMonths: FC<PlanMonthsProps> = ({ periods }) => {
  const [open, setOpen] = useState("0");
  const [figure, setFigure] = useState<FigureKey>("leftOver");
  const figureName = FIGURES.find(({ value }) => value === figure)?.label ?? COPY.leftOver;
  const months = (index: 0 | 1) => (
    <Table
      appearance="soft"
      caption={COPY.monthsCaption(figureName, index)}
      className={monthsTable()}
    >
      <THead>
        <Tr>
          <Th>{COPY.month}</Th>
          <Th numeric>
            <span className={monthsHead()}>
              <StatusBadge>{COPY.estimate}</StatusBadge>
              {COPY.yours}
            </span>
          </Th>
          <Th numeric>
            <span className={monthsHead()}>
              <StatusBadge>{COPY.illustration}</StatusBadge>
              {COPY.withPlan}
            </span>
          </Th>
        </Tr>
      </THead>
      <TBody>
        {periods[index].months.map(({ month, yours, withPlan }) => (
          <Tr key={month}>
            <Th scope="row">{formatMonthYear(`${month}-01`)}</Th>
            <Td numeric>
              <Money value={amount(yours, figure)} />
            </Td>
            <Td numeric>
              <Money value={amount(withPlan, figure)} />
            </Td>
          </Tr>
        ))}
      </TBody>
    </Table>
  );
  return (
    <div className={monthsRoot()}>
      <SegmentedControl
        hideLegend
        id="plan-months-figure"
        legend={COPY.monthByMonth}
        options={FIGURES}
        value={figure}
        onValueChange={setFigure}
      />
      <Tabs
        aria-label={COPY.monthByMonth}
        items={COPY.periods.map((label, index) => ({ value: String(index), label }))}
        panels={{ "0": months(0), "1": months(1) }}
        size="sm"
        value={open}
        onValueChange={setOpen}
      />
    </div>
  );
};
