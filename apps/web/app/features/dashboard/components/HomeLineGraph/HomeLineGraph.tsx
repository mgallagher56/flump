import type { FC } from "react";
import type { HomeCardLineView } from "../../homeCardLines";
import {
  graphAxis,
  graphDot,
  graphLabel,
  graphLine,
  graphPanel,
  graphPlot,
  graphRule,
} from "./HomeLineGraph.styles";

export interface HomeLineGraphProps {
  id: string;
  line: HomeCardLineView;
}

const anchorAt = (x: number) => (x === 0 ? "start" : x === 100 ? "end" : "middle");

export const HomeLineGraph: FC<HomeLineGraphProps> = ({ id, line }) => {
  const { recorded, ahead, ticks, labels, checkedIn, summary, colour } = line;
  const [nowX, nowY] = recorded.at(-1) ?? [0, 0];
  return (
    <div className={graphPanel({ colour })} data-testid={id} id={id}>
      <svg aria-label={summary} className={graphPlot()} role="img">
        <svg
          aria-hidden="true"
          height="100%"
          overflow="visible"
          preserveAspectRatio="none"
          viewBox="0 0 100 100"
          width="100%"
        >
          {[ahead, recorded].map((points, i) =>
            points.length > 1 ? (
              <polyline
                className={graphLine({ dotted: i === 0 })}
                data-line={i === 0 ? "estimate" : "recorded"}
                key={i}
                points={points.join(" ")}
              />
            ) : null,
          )}
        </svg>
        <circle
          className={graphDot({ open: !checkedIn })}
          cx={`${nowX}%`}
          cy={`${nowY}%`}
          data-now={checkedIn ? "recorded" : "open"}
          r={4}
        />
      </svg>
      <svg aria-hidden="true" className={graphAxis()}>
        <line className={graphRule()} x2="100%" y1="0.5" y2="0.5" />
        {ticks.map((x) => (
          <line
            className={graphRule({ tick: true })}
            data-tick=""
            key={x}
            x1={`${x}%`}
            x2={`${x}%`}
            y2="4"
          />
        ))}
        {labels.map(({ text, row, x, hideBelow }) => (
          <text
            className={graphLabel({ row, hideBelow })}
            data-row={row}
            key={`${row}${x}`}
            textAnchor={anchorAt(x)}
            x={`${x}%`}
            y={row === "month" ? "100%" : "1.125rem"}
          >
            {text}
          </text>
        ))}
      </svg>
    </div>
  );
};
