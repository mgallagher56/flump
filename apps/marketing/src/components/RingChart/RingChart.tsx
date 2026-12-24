import { cx } from "@repo/ui/styled-system/css";
import type { FC } from "react";
import { chartTone } from "../../utils/chartTone";
import type { ChartTone } from "../../utils/chartTone";
import { formatGbp } from "../../utils/pounds";
import { ringStretches } from "../../utils/ring";
import type { RingPart } from "../../utils/ring";
import { ExampleLines } from "../ExampleLines/ExampleLines";
import { centre, drawing, layout, ring, stretch, totalText } from "./RingChart.styles";

export interface RingChartPart extends RingPart {
  name: string;
  tone: ChartTone;
}

export interface RingChartProps {
  /** Over the total in the middle: what the parts add up to. */
  totalName: string;
  /** Under the total: "a month". */
  per: string;
  parts: ReadonlyArray<RingChartPart>;
}

const RADIUS = 42;

/**
 * A total as a ring cut into its parts, with every part's name and amount listed beside it. The
 * total in the middle is worked out from the parts. The list and the middle say it all, so the
 * drawing is hidden from assistive technology.
 */
export const RingChart: FC<RingChartProps> = ({ totalName, per, parts }) => (
  <div className={layout}>
    <div className={ring}>
      <svg aria-hidden="true" className={drawing} focusable="false" viewBox="0 0 100 100">
        {ringStretches(parts, RADIUS).map(({ id, tone, dash, offset }) => (
          <circle
            className={cx(stretch, chartTone({ tone }))}
            cx="50"
            cy="50"
            data-ring-part={id}
            key={id}
            r={RADIUS}
            strokeDasharray={dash}
            strokeDashoffset={offset}
            transform="rotate(-90 50 50)"
          />
        ))}
      </svg>
      <div className={centre}>
        <p>{totalName}</p>
        <p className={totalText}>{formatGbp(parts.reduce((sum, part) => sum + part.amount, 0))}</p>
        <p>{per}</p>
      </div>
    </div>
    <ExampleLines
      rows={parts.map(({ id, name, amount, tone }) => ({
        id,
        label: name,
        swatch: tone,
        value: formatGbp(amount),
      }))}
    />
  </div>
);
