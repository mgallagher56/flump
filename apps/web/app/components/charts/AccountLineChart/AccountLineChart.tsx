import { ACCOUNT_LINES } from "@flump/copy/accountLines";
import type {
  AccountLineAmount,
  AccountLineLabel,
  AccountLineWords,
} from "@flump/copy/accountLines";
import { ChartLine } from "@flump/icons/web";
import {
  Card,
  ChartFigure,
  ChartLegend,
  PageSection,
  ProjectionNotice,
  SegmentedControl,
  Table,
  TBody,
  Td,
  THead,
  Th,
  useTableSort,
} from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import {
  chartAxis,
  chartDot,
  chartKey,
  chartLine,
  chartNote,
  chartNotice,
  chartPanel,
  chartPlot,
  chartRule,
  chartWords,
} from "./AccountLineChart.styles";

/** Percentages of the plot, from its top left. */
export type PlotPoint = readonly [x: number, y: number];

/** A line's words with `x` and `y` as percentages, worked out by the page's loader. */
export interface AccountLineChartData extends Pick<
  AccountLineWords,
  "title" | "summary" | "notes" | "rows"
> {
  amounts: ReadonlyArray<AccountLineAmount>;
  months: ReadonlyArray<AccountLineLabel>;
  recorded: ReadonlyArray<PlotPoint>;
  carried: ReadonlyArray<boolean>;
  ahead: ReadonlyArray<PlotPoint>;
}

export interface AccountLineChartRanges {
  year: AccountLineChartData;
  /** Null when a year already holds every recorded month. */
  all: AccountLineChartData | null;
}

type Domain = "savings" | "pension" | "debt" | "mortgage";

export interface AccountLineChartProps {
  id: string;
  domain: Domain;
  ranges: AccountLineChartRanges;
}

const COLOUR = {
  mortgage: "series1",
  savings: "series2",
  debt: "series3",
  pension: "series6",
} as const satisfies Record<Domain, string>;

const RANGES = [
  { value: "year", label: ACCOUNT_LINES.year },
  { value: "all", label: ACCOUNT_LINES.all },
] as const;

const MANY_MONTHS = 24;

const anchorAt = (x: number) => (x === 0 ? "start" : x === 100 ? "end" : "middle");

const LinePlot: FC<{ domain: Domain; id: string; line: AccountLineChartData }> = ({
  domain,
  id,
  line: { recorded, ahead, carried, amounts, months },
}) => {
  const now = recorded.length - 1;
  const lastMonth = months.at(-1);
  const lastAmount = amounts.at(-1);
  return (
    <div className={chartPanel({ domain })} data-testid={id} id={id}>
      <svg aria-hidden="true" className={chartPlot()}>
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
                className={chartLine({ dotted: i === 0 })}
                data-line={i === 0 ? "estimate" : "recorded"}
                key={i}
                points={points.join(" ")}
              />
            ) : null,
          )}
        </svg>
        {recorded.map(([x, y], i) =>
          i !== now && carried[i] ? null : (
            <circle
              className={chartDot({ open: carried[i] })}
              cx={`${x}%`}
              cy={`${y}%`}
              data-dot={carried[i] ? "open" : "recorded"}
              key={x}
              r={i === now ? 5 : recorded.length > MANY_MONTHS ? 1 : 2.5}
            />
          ),
        )}
        {amounts.map(({ text, x, y, side, anchor, now: isNow, wideOnly }) => (
          <text
            className={chartWords({
              kind: isNow ? "now" : "amount",
              wideOnly,
              tight: x !== lastAmount?.x,
            })}
            data-side={side}
            dy={side === "above" ? "-0.875rem" : "1.625rem"}
            key={x}
            textAnchor={anchor}
            x={`${x}%`}
            y={`${y}%`}
          >
            {text}
          </text>
        ))}
      </svg>
      <svg aria-hidden="true" className={chartAxis()}>
        <line className={chartRule()} x2="100%" y1="0.5" y2="0.5" />
        {months.map(({ text, x, wideOnly }) => (
          <g key={x}>
            <line className={chartRule({ wideOnly })} x1={`${x}%`} x2={`${x}%`} y2="6" />
            <text
              className={chartWords({ kind: "month", wideOnly, tight: x !== lastMonth?.x })}
              textAnchor={anchorAt(x)}
              x={`${x}%`}
              y="1.5rem"
            >
              {text}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
};

const MonthTable: FC<{ caption: string; rows: AccountLineChartData["rows"] }> = ({
  caption,
  rows,
}) => {
  const { sortedRows, getSortProps } = useTableSort({
    rows,
    columns: {
      month: { value: (r) => r.key },
      amount: { value: (r) => r.value, firstDirection: "desc" },
    },
  });
  return (
    <Table caption={caption}>
      <THead>
        <tr>
          <Th {...getSortProps("month")}>{ACCOUNT_LINES.tableMonth}</Th>
          <Th numeric {...getSortProps("amount")}>
            {ACCOUNT_LINES.tableAmount}
          </Th>
        </tr>
      </THead>
      <TBody>
        {sortedRows.map(({ key, month, amount, kind }) => (
          <tr key={key}>
            <Th scope="row">{month}</Th>
            <Td numeric secondary={kind}>
              {amount}
            </Td>
          </tr>
        ))}
      </TBody>
    </Table>
  );
};

/** A page's balance over time, recorded then estimated, straight under the page's main figure. */
export const AccountLineChart: FC<AccountLineChartProps> = ({ id, domain, ranges }) => {
  const [range, setRange] = useState<"year" | "all">("year");
  const line = (range === "all" && ranges.all) || ranges.year;
  const hasHistory = line.recorded.length > 1;
  const hasEstimate = line.ahead.length > 0;
  const heading = ACCOUNT_LINES.title[domain];
  return (
    <PageSection
      action={
        ranges.all ? (
          <SegmentedControl
            hideLegend
            id={`${id}-range`}
            legend={ACCOUNT_LINES.range}
            options={RANGES}
            value={range}
            onValueChange={setRange}
          />
        ) : undefined
      }
      description={
        hasHistory
          ? hasEstimate
            ? ACCOUNT_LINES.withEstimate
            : ACCOUNT_LINES.recordedOnly
          : ACCOUNT_LINES.estimateOnly
      }
      domain={domain}
      icon={ChartLine}
      id={id}
      title={heading}
    >
      <Card grain="standard" padding="md">
        <ChartFigure
          dataTable={<MonthTable caption={heading} rows={line.rows} />}
          legend={
            <div className={chartKey()}>
              {hasHistory && hasEstimate ? (
                <ChartLegend
                  items={[
                    { id: "recorded", label: ACCOUNT_LINES.recorded, color: COLOUR[domain] },
                    {
                      id: "estimate",
                      label: ACCOUNT_LINES.estimate,
                      color: COLOUR[domain],
                      swatch: "dotted",
                    },
                  ]}
                />
              ) : null}
              {line.notes.map((note) => (
                <p className={chartNote()} key={note}>
                  {note}
                </p>
              ))}
            </div>
          }
          summary={line.summary}
          title={line.title}
        >
          <LinePlot domain={domain} id={`${id}-plot`} line={line} />
        </ChartFigure>
        {hasEstimate ? <ProjectionNotice className={chartNotice()} /> : null}
      </Card>
    </PageSection>
  );
};
