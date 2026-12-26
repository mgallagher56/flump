import { ExampleTag } from "@repo/ui";
import type { FC, ReactNode } from "react";
import {
  EXAMPLE_JOINT,
  EXAMPLE_LATEST_TAX_YEAR,
  EXAMPLE_OVERPAYMENT,
  EXAMPLE_RETIREMENT,
  EXAMPLE_TAX_BARS,
} from "../../utils/moreDetailExample";
import { formatGbp } from "../../utils/pounds";
import { BarChart } from "../BarChart/BarChart";
import { ExampleInset } from "../ExampleInset/ExampleInset";
import { ExampleLines } from "../ExampleLines/ExampleLines";
import type { ExampleLinesProps } from "../ExampleLines/ExampleLines";
import { LineChart } from "../LineChart/LineChart";
import { SplitBar } from "../SplitBar/SplitBar";
import { UnverifiedLabel } from "../UnverifiedLabel/UnverifiedLabel";
import {
  drawing,
  figureLine,
  figureText,
  head,
  panel,
  quiet,
  sub,
  title,
} from "./DepthPicture.styles";

export type DepthPictureKind = "tax-years" | "retirement" | "overpayment" | "joint-share";

export interface DepthPictureProps {
  kind: DepthPictureKind;
}

interface Picture {
  title: string;
  sub: string;
  figure?: string;
  beside?: string;
  drawing: ReactNode;
  rows: ExampleLinesProps["rows"];
  taxed?: boolean;
  assumes?: string;
}

const { now, more } = EXAMPLE_OVERPAYMENT;
const perMonth = (amount: number) => `${formatGbp(amount)} a month`;

const PICTURES: Record<DepthPictureKind, Picture> = {
  "tax-years": {
    title: "Income by tax year",
    sub: "One person who works for themselves",
    drawing: <BarChart bars={EXAMPLE_TAX_BARS} label="Income by tax year" />,
    rows: [
      {
        id: "costs",
        label: `Costs in ${EXAMPLE_LATEST_TAX_YEAR.name}`,
        swatch: "slate",
        value: formatGbp(EXAMPLE_LATEST_TAX_YEAR.costs),
      },
      {
        id: "bill",
        label: `Tax bill for ${EXAMPLE_LATEST_TAX_YEAR.name}`,
        swatch: "apricot",
        value: formatGbp(EXAMPLE_LATEST_TAX_YEAR.bill),
      },
      {
        id: "remaining",
        label: "Remaining",
        swatch: "teal",
        value: formatGbp(EXAMPLE_LATEST_TAX_YEAR.remaining),
      },
    ],
    taxed: true,
  },
  retirement: {
    title: `Yearly income from ${EXAMPLE_RETIREMENT.age}`,
    sub: "After tax, in today's prices",
    figure: `${formatGbp(EXAMPLE_RETIREMENT.total)} a year`,
    beside: `Target: ${formatGbp(EXAMPLE_RETIREMENT.target)}`,
    drawing: (
      <SplitBar
        format={formatGbp}
        grow
        label="Yearly income"
        of={{ name: "Target", amount: EXAMPLE_RETIREMENT.target }}
        parts={EXAMPLE_RETIREMENT.parts}
      />
    ),
    rows: EXAMPLE_RETIREMENT.parts.map(({ id, name, amount, tone }) => ({
      id,
      label: name,
      swatch: tone,
      value: formatGbp(amount),
    })),
    taxed: true,
    assumes: `Assumes ${EXAMPLE_RETIREMENT.growthPercent}% growth and ${EXAMPLE_RETIREMENT.inflationPercent}% inflation a year, and a full State Pension.`,
  },
  overpayment: {
    title: `${formatGbp(EXAMPLE_OVERPAYMENT.extra)} more a month`,
    sub: `What is owed on a £155,000 mortgage at ${EXAMPLE_OVERPAYMENT.ratePercent}%`,
    drawing: (
      <LineChart
        label={`What is owed: £155,000 now, paid off in ${now.ends} at ${perMonth(now.monthly)} or ${more.ends} at ${perMonth(more.monthly)}`}
        lines={[
          { id: "now", points: now.points, tone: "apricot", dash: "dotted" },
          { id: "more", points: more.points, tone: "teal", dash: "dashed" },
        ]}
        max={155_000}
        ticks={["Nov 2026", "Nov 2053"]}
      />
    ),
    rows: [
      {
        id: "now",
        label: perMonth(now.monthly),
        swatch: "apricot",
        dash: "dotted",
        value: `Ends ${now.ends}`,
      },
      {
        id: "more",
        label: perMonth(more.monthly),
        swatch: "teal",
        dash: "dashed",
        value: `Ends ${more.ends}`,
      },
    ],
    assumes: "These are estimates. They assume the rates and payments stay the same.",
  },
  "joint-share": {
    title: "Joint savings",
    sub: "Held in equal shares",
    figure: `${formatGbp(EXAMPLE_JOINT.counted)} counts`,
    beside: `Balance: ${formatGbp(EXAMPLE_JOINT.balance)}`,
    drawing: <SplitBar format={formatGbp} grow label="Joint savings" parts={EXAMPLE_JOINT.parts} />,
    rows: [
      { id: "you", label: "Your share", swatch: "teal", value: formatGbp(EXAMPLE_JOINT.counted) },
      {
        id: "other",
        label: "Other person",
        swatch: "slate",
        faint: true,
        value: "Not counted",
      },
    ],
  },
};

/**
 * One of the deeper tools on the home page, drawn with example figures as the area pages draw
 * theirs: what the chart is of, the chart, and its key with the amounts.
 */
export const DepthPicture: FC<DepthPictureProps> = ({ kind }) => {
  const {
    title: name,
    sub: about,
    figure,
    beside,
    drawing: chart,
    rows,
    taxed = false,
    assumes,
  } = PICTURES[kind];
  return (
    <div data-depth-picture={kind}>
      <ExampleInset className={panel}>
        <div className={head}>
          <div>
            <h3 className={title}>{name}</h3>
            <p className={sub}>{about}</p>
          </div>
          <ExampleTag variant="paper" />
        </div>
        <div className={drawing}>
          {figure && (
            <p className={figureLine}>
              <strong className={figureText}>{figure}</strong> <span>{beside}</span>
            </p>
          )}
          {chart}
        </div>
        <ExampleLines rows={rows} ruleAbove />
        {assumes && <p className={quiet}>{assumes}</p>}
        {taxed && <UnverifiedLabel className={quiet} />}
      </ExampleInset>
    </div>
  );
};
