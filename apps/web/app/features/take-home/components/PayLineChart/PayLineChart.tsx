import { payLineAmounts, payLineYears } from "@flump/copy/payHistory";
import type { PayHistoryLine } from "@flump/finance-engine";
import type { FC } from "react";
import {
  lineAxis,
  lineDot,
  linePanel,
  linePlot,
  lineRule,
  lineWords,
  payLine,
} from "./PayLineChart.styles";

const percent = (fraction: number): number => Math.round(fraction * 10_000) / 100;

/** Along at each pay, then up or down to the next. */
function stepPoints(steps: PayHistoryLine["steps"]): string {
  const corners = steps.flatMap(({ x, y }, i) => {
    const before = steps[i - 1];
    const at = [percent(x), percent(1 - y)];
    return before ? [[percent(x), percent(1 - before.y)], at] : [at];
  });
  const last = steps.at(-1);
  return [...corners, [100, percent(1 - (last?.y ?? 0))]].join(" ");
}

const anchorAt = (x: number) => (x === 0 ? "start" : x === 1 ? "end" : "middle");

/** Pay as a stepped line, from the first month with pay to now. */
export const PayLineChart: FC<{ line: PayHistoryLine }> = ({ line }) => (
  <div className={linePanel()} data-testid="pay-line" id="pay-line">
    <svg aria-hidden="true" className={linePlot()}>
      <svg
        aria-hidden="true"
        height="100%"
        overflow="visible"
        preserveAspectRatio="none"
        viewBox="0 0 100 100"
        width="100%"
      >
        <polyline className={payLine()} data-line="pay" points={stepPoints(line.steps)} />
      </svg>
      {line.steps.slice(1).map(({ month, x, y }) => (
        <circle
          className={lineDot()}
          cx={`${percent(x)}%`}
          cy={`${percent(1 - y)}%`}
          data-dot={month}
          key={month}
          r="4.5"
        />
      ))}
      {payLineAmounts(line).map(({ text, x, y, side, anchor, now }) => (
        <text
          className={lineWords({ kind: now ? "now" : "amount", tight: !now })}
          data-side={side}
          dy={side === "above" ? "-0.75rem" : "1.5rem"}
          key={x}
          textAnchor={anchor}
          x={`${percent(x)}%`}
          y={`${percent(1 - y)}%`}
        >
          {text}
        </text>
      ))}
    </svg>
    <svg aria-hidden="true" className={lineAxis()}>
      <line className={lineRule()} x2="100%" y1="0.5" y2="0.5" />
      {payLineYears(line).map(({ text, x, wideOnly }) => (
        <g key={x}>
          <line
            className={lineRule({ wideOnly })}
            x1={`${percent(x)}%`}
            x2={`${percent(x)}%`}
            y2="6"
          />
          <text
            className={lineWords({ kind: "month", wideOnly, tight: x !== 1 })}
            textAnchor={anchorAt(x)}
            x={`${percent(x)}%`}
            y="1.5rem"
          >
            {text}
          </text>
        </g>
      ))}
    </svg>
  </div>
);
