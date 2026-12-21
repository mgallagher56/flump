import {
  BREATHING_ROOM_DESCRIPTION,
  BREATHING_ROOM_LABEL,
  DELTA_PANEL_COPY,
  ExampleTag,
  InfoTip,
  LEFT_OVER_DESCRIPTION,
  ProjectionNotice,
  SegmentedControl,
  VisuallyHidden,
} from "@repo/ui";
import { useState } from "react";
import type { FC, PointerEvent } from "react";
import { AccountTiles } from "../AccountTiles/AccountTiles";
import { CountUpFigure } from "../CountUpFigure/CountUpFigure";
import { formatGbpPence } from "../CountUpFigure/figureFormats";
import { pct, readoutWidth } from "../DrawnLineChart/chartGeometry";
import { DrawnLineChart } from "../DrawnLineChart/DrawnLineChart";
import type { DrawnLineChartProps } from "../DrawnLineChart/DrawnLineChart";
import { readoutBox, readoutText } from "../DrawnLineChart/DrawnLineChart.styles";
import type { JourneyStopKey } from "../JourneyStop/journeyStops";
import { Payslip } from "../Payslip/Payslip";
import * as s from "./JourneySample.styles";
import {
  formatGbp,
  SAMPLE_ACCOUNT_CARDS,
  SAMPLE_BUDGET,
  SAMPLE_DEBT,
  SAMPLE_HOME,
  SAMPLE_HOME_SUMMARY,
  SAMPLE_PAYSLIP,
  SAMPLE_PENSION,
  SAMPLE_SAVINGS,
  SAMPLE_SELF_EMPLOYED,
  SAMPLE_SELF_EMPLOYED_WITH_SALARY,
} from "./journeySamples";
import type { ChartPoint } from "./journeySamples";

/*
 * The journey's samples, one per stop, each a different way of showing the sample household's
 * figures (prototype 11's `stops/visuals.tsx`): the accounts dealt as tiles, the budget bar, the
 * payslip, a year of savings drawing itself, the debt running down and the finished Home page.
 *
 * Each renders as its finished, still self: the server render, no JavaScript and reduced motion
 * show exactly this (MK1). Its moment (`motion/journey/sampleMoments.ts`) plays inside the stop's
 * arrive and is over before the stop rests (MK3). Only figures beside an "Example" tag count, once
 * (MK13). Each root carries `data-sample` with its moment's name.
 */

interface SampleProps {
  setPiece?: boolean;
}

/** One part of the budget bar: an outgoing, or what is left over. */
interface BudgetPart {
  id: string;
  label: string;
  amount: number;
  start: number;
  share: number;
}

const LEFT_OVER_ID = "left-over";

/** What is left over, as the bar's last part (none when nothing is left). */
const LEFT_OVER: BudgetPart | null =
  SAMPLE_BUDGET.leftOver > 0
    ? {
        id: LEFT_OVER_ID,
        label: "Left over",
        amount: SAMPLE_BUDGET.leftOver,
        start: SAMPLE_BUDGET.leftOverStart,
        share: Math.max(0, 1 - SAMPLE_BUDGET.leftOverStart),
      }
    : null;

const BUDGET_PARTS: ReadonlyArray<BudgetPart> = [
  ...SAMPLE_BUDGET.segments,
  ...(LEFT_OVER ? [LEFT_OVER] : []),
];

/** A part's readout, for example "Groceries, £400". */
const budgetReadout = (part: BudgetPart) => `${part.label}, ${formatGbp(part.amount)}`;

/**
 * Readout box height, in CSS pixels. The box sits centred on the bar itself: lifted above it, it
 * covered the card's title and Example tag (owner's screenshot check, 16 Dec 2026).
 */
const READOUT_H = 26;

/**
 * The readout over the active part: centred on it, or held to its start or end near the bar's
 * edges so it never runs off the card. Visual only: the legend row carries the same words.
 */
const BudgetReadout: FC<{ part: BudgetPart }> = ({ part }) => {
  const label = budgetReadout(part);
  const width = readoutWidth(label);
  const centre = part.start + part.share / 2;
  const [x, offset] =
    centre < 0.25
      ? [part.start, 0]
      : centre > 0.75
        ? [part.start + part.share, -width]
        : [centre, -width / 2];
  return (
    <svg aria-hidden="true" className={s.readoutLayer} data-budget-readout="" focusable="false">
      <svg aria-hidden="true" overflow="visible" x={pct(x)} y="50%">
        <rect
          className={readoutBox}
          height={READOUT_H}
          rx="8"
          width={width}
          x={offset}
          y={-READOUT_H / 2}
        />
        <text className={readoutText} x={offset + 9} y={READOUT_H / 2 - 8}>
          {label}
        </text>
      </svg>
    </svg>
  );
};

/**
 * The budget bar and its legend. Pointing at a part of the bar, or at a legend row, shows that
 * part's readout over the bar and lights its row; the other parts step back. A tap does the same
 * and keeps it. The highlight is for the pointer only: the rows are plain list items, not controls.
 * The server render shows the finished, still bar with nothing lit (MK1). The list of outgoings and
 * the left-over figure below are the text alternative: the bar, its readout and the left-over
 * legend row are hidden from assistive technology.
 */
const BudgetSample: FC<SampleProps> = () => {
  const [active, setActive] = useState<string | null>(null);
  const activePart = BUDGET_PARTS.find((part) => part.id === active);
  const dim = (id: string) => active !== null && active !== id;
  /** Pointer handlers: a mouse lights on entering and clears on leaving; a touch lights on tap. */
  const point = (id: string) => ({
    onPointerEnter: () => setActive(id),
    onPointerLeave: (event: PointerEvent) => {
      if (event.pointerType === "mouse") {
        setActive((current) => (current === id ? null : current));
      }
    },
  });
  return (
    <div className={`${s.panel} ${s.budget}`} data-sample="budget">
      <p className={s.budgetIn}>
        <span className={s.tagged}>
          Comes in each month <ExampleTag variant="paper" />
        </span>
        <strong>{formatGbp(SAMPLE_BUDGET.comesIn)}</strong>
      </p>
      <div className={s.barWrap}>
        <svg
          aria-hidden="true"
          className={s.bar}
          focusable="false"
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") {
              setActive(null);
            }
          }}
          preserveAspectRatio="none"
          viewBox="0 0 100 12"
        >
          {SAMPLE_BUDGET.segments.map((seg) => (
            <rect
              className={`${s.tone} ${s.barSegment}`}
              data-active={active === seg.id ? "" : undefined}
              data-dim={dim(seg.id) ? "" : undefined}
              data-tone={seg.category}
              data-bar-segment=""
              height="12"
              key={seg.id}
              onPointerEnter={() => setActive(seg.id)}
              width={Math.max(0, seg.share * 100 - 0.3)}
              x={seg.start * 100}
              y="0"
            />
          ))}
          <rect
            className={s.barLeftOver}
            data-active={active === LEFT_OVER_ID ? "" : undefined}
            data-dim={dim(LEFT_OVER_ID) ? "" : undefined}
            data-bar-left=""
            height="9"
            onPointerEnter={LEFT_OVER ? () => setActive(LEFT_OVER_ID) : undefined}
            rx="1.6"
            vectorEffect="non-scaling-stroke"
            width={Math.max(0, 100 - SAMPLE_BUDGET.leftOverStart * 100 - 2.2)}
            x={SAMPLE_BUDGET.leftOverStart * 100 + 0.9}
            y="1.5"
          />
        </svg>
        {activePart && <BudgetReadout part={activePart} />}
      </div>
      <div className={s.rows}>
        <ol aria-label="Example outgoings" className={s.rowList}>
          {SAMPLE_BUDGET.segments.map((seg) => (
            <li
              className={s.row}
              data-active={active === seg.id ? "" : undefined}
              data-budget-row=""
              key={seg.id}
              {...point(seg.id)}
            >
              <span
                aria-hidden="true"
                className={`${s.tone} ${s.swatch}`}
                data-tone={seg.category}
              />
              <span>{seg.label}</span>
              <span>{formatGbp(seg.amount)}</span>
            </li>
          ))}
        </ol>
        {LEFT_OVER && (
          // The dashed box's key, for sighted readers: the figure below says it once for everyone.
          <div
            aria-hidden="true"
            className={s.row}
            data-active={active === LEFT_OVER_ID ? "" : undefined}
            data-budget-left-row=""
            {...point(LEFT_OVER_ID)}
          >
            <span className={s.swatch} data-tone="leftOver" />
            <span>{LEFT_OVER.label}</span>
            <span>{formatGbp(LEFT_OVER.amount)}</span>
          </div>
        )}
      </div>
      <div className={s.foot}>
        <p className={s.stat} data-budget-stat="">
          <span>Left over each month</span>
          <strong>{formatGbp(SAMPLE_BUDGET.leftOver)}</strong>
        </p>
        {SAMPLE_HOME.monthsOfCover !== null && (
          <p className={s.stat} data-budget-stat="">
            <span>Breathing room</span>
            <strong>
              <CountUpFigure format="months" value={SAMPLE_HOME.monthsOfCover} />
            </strong>
          </p>
        )}
      </div>
    </div>
  );
};

/** A chart's readouts: "£21,000, Nov" at each point. */
const readouts = (points: ReadonlyArray<ChartPoint>) =>
  points.map((p) => `${formatGbp(p.value)}, ${p.when}`);

const savingsValues = SAMPLE_SAVINGS.points.map((p) => p.value);
const SAVINGS_CHART: Omit<DrawnLineChartProps, "id"> = {
  values: savingsValues,
  readouts: readouts(SAMPLE_SAVINGS.points),
  min: Math.floor((Math.min(...savingsValues) - 600) / 500) * 500,
  max: Math.ceil((Math.max(...savingsValues) + 600) / 500) * 500,
  // Four months across the year: the first, two between and now.
  ticks: [0, 4, 8, savingsValues.length - 1].map((index) => ({
    label: SAMPLE_SAVINGS.points[index]?.tick ?? "",
    index,
  })),
  tone: "sky",
};

const SavingsSample: FC<SampleProps> = ({ setPiece = false }) => (
  <figure className={`${s.panel} ${s.graph}`} data-sample="savings">
    <figcaption className={s.graphHead}>
      <span className={`${s.graphTitle} ${s.tagged}`}>
        Cash savings, past year <ExampleTag variant="paper" />
      </span>
      <span className={s.graphFigure({ setPiece })}>
        <CountUpFigure
          data-testid="journey-figure-savings"
          format="gbp"
          from={savingsValues[0]}
          value={SAMPLE_SAVINGS.end}
        />
      </span>
    </figcaption>
    <DrawnLineChart id="savings" {...SAVINGS_CHART} size={setPiece ? "setPiece" : "journey"} />
    <p className={s.graphNote}>
      Each month adds {formatGbp(SAMPLE_SAVINGS.saving)} of saving and a little interest. In August{" "}
      {formatGbp(SAMPLE_SAVINGS.withdrawal)} was taken out.
    </p>
    {/*
     * As the Savings and retirement page's set piece: the pension and a retirement estimate in
     * brief beside the savings (owner feedback, 20 Dec 2026). The home journey keeps its chart.
     */}
    {setPiece && (
      <dl className={s.graphFacts} data-testid="journey-pension-facts">
        <div data-graph-fact="">
          <dt>Pension pot</dt>
          <dd>
            {formatGbp(SAMPLE_PENSION.pot)}
            {SAMPLE_PENSION.monthly !== null && (
              <span className={s.factNote}>
                {formatGbp(SAMPLE_PENSION.monthly)} a month paid in
              </span>
            )}
          </dd>
        </div>
        {SAMPLE_PENSION.estimate !== null && (
          <div data-graph-fact="">
            <dt>Estimated pot in {SAMPLE_PENSION.years} years</dt>
            <dd>
              {formatGbp(SAMPLE_PENSION.estimate)}
              <span className={s.factNote}>
                In today&apos;s money. Assumes {SAMPLE_PENSION.growthPercent}% growth and{" "}
                {SAMPLE_PENSION.inflationPercent}% inflation a year.
              </span>
            </dd>
          </div>
        )}
      </dl>
    )}
    {/*
     * The estimate of the pot is a projection, so the page's one notice sits at the foot of the
     * region that shows it (advice-boundary policy R6): the short line, the rest one tap away.
     */}
    {setPiece && SAMPLE_PENSION.estimate !== null && <ProjectionNotice />}
    <VisuallyHidden as="div">
      <ol aria-label="Example monthly balances">
        {SAMPLE_SAVINGS.points.map((p) => (
          <li key={p.label}>{p.label}</li>
        ))}
      </ol>
    </VisuallyHidden>
  </figure>
);

/** Each new year's first point, under the debt chart. */
const yearTicks = (points: ReadonlyArray<ChartPoint>) =>
  points.flatMap((p, index) =>
    index > 0 && p.tick !== points[index - 1]?.tick ? [{ label: p.tick, index }] : [],
  );

const DEBT_CHART: Omit<DrawnLineChartProps, "id"> = {
  values: SAMPLE_DEBT.points.map((p) => p.value),
  readouts: readouts(SAMPLE_DEBT.points),
  min: 0,
  max: SAMPLE_DEBT.start || 1,
  ticks: yearTicks(SAMPLE_DEBT.points),
  tone: "violet",
};

const DebtSample: FC<SampleProps> = ({ setPiece = false }) => (
  <figure className={`${s.panel} ${s.graph}`} data-sample="debt">
    <figcaption className={s.graphHead}>
      <span className={`${s.graphTitle} ${s.tagged}`}>
        Card and loan, {formatGbp(SAMPLE_DEBT.monthly)} a month <ExampleTag variant="paper" />
      </span>
      <span className={s.graphFigure({ setPiece })}>
        <CountUpFigure data-testid="journey-figure-debt" format="gbp" value={SAMPLE_DEBT.start} />
      </span>
    </figcaption>
    <DrawnLineChart id="debt" {...DEBT_CHART} size={setPiece ? "setPiece" : "journey"} />
    <dl className={s.graphFacts}>
      <div data-graph-fact="">
        <dt>Estimated paid off</dt>
        <dd>{SAMPLE_DEBT.endLabel}</dd>
      </div>
      <div data-graph-fact="">
        <dt>Estimated with {formatGbp(SAMPLE_DEBT.extra.monthly)} a month more</dt>
        <dd>
          {SAMPLE_DEBT.extra.endLabel}
          <span className={s.factNote}>
            {formatGbp(SAMPLE_DEBT.extra.interestLess)} less interest
          </span>
        </dd>
      </div>
    </dl>
    <VisuallyHidden>
      The balance falls from {formatGbp(SAMPLE_DEBT.start)} in {SAMPLE_DEBT.startLabel} to nothing
      in {SAMPLE_DEBT.endLabel}.
    </VisuallyHidden>
  </figure>
);

/** A tile's label, with an info tip beside it when the label needs one. */
const TileLabel: FC<{ label: string; explain?: string }> = ({ label, explain }) => (
  <span className={s.dashLabelRow}>
    <span className={s.dashLabel({ lead: false })}>{label}</span>
    {explain && <InfoTip term={label}>{explain}</InfoTip>}
  </span>
);

/**
 * The finished Home page: net worth, then the figures the app's Home shows beside it (left over each
 * month, breathing room and what you owe), each read from the engine. Left over and breathing room
 * explain themselves in info tips, in the app's own words.
 */
const PictureSample: FC = () => (
  <figure className={`${s.panel} ${s.dash}`} data-sample="picture">
    <figcaption className={s.dashHead}>
      <span>Your Home page</span>
      <ExampleTag variant="paper" />
    </figcaption>
    <div className={s.dashTiles}>
      <div className={s.dashTile({ lead: true })} data-tile="">
        <span className={s.dashLabel({ lead: true })}>Net worth</span>
        <CountUpFigure
          className={s.dashFigure({ lead: true })}
          data-testid="journey-figure-picture-net-worth"
          format="gbp100"
          value={SAMPLE_HOME.netWorth}
        />
      </div>
      {SAMPLE_HOME.leftOverMonthly !== null && (
        <div className={s.dashTile({ lead: false })} data-tile="">
          <TileLabel explain={LEFT_OVER_DESCRIPTION} label="Left over each month" />
          <CountUpFigure
            className={s.dashFigure({ lead: false })}
            format="gbp"
            value={SAMPLE_HOME.leftOverMonthly}
          />
        </div>
      )}
      {SAMPLE_HOME.monthsOfCover !== null && (
        <div className={s.dashTile({ lead: false })} data-tile="">
          <TileLabel explain={BREATHING_ROOM_DESCRIPTION} label={BREATHING_ROOM_LABEL} />
          <CountUpFigure
            className={s.dashFigure({ lead: false })}
            format="months"
            value={SAMPLE_HOME.monthsOfCover}
          />
        </div>
      )}
      {SAMPLE_HOME_SUMMARY.owed !== null && (
        <div className={s.dashTile({ lead: false })} data-tile="">
          <TileLabel label="What you owe" />
          <CountUpFigure
            className={s.dashFigure({ lead: false })}
            format="gbp"
            value={SAMPLE_HOME_SUMMARY.owed}
          />
        </div>
      )}
    </div>
  </figure>
);

const AccountsSample: FC = () => (
  <div data-sample="accounts">
    <AccountTiles netWorth={SAMPLE_HOME.netWorth} tiles={SAMPLE_ACCOUNT_CARDS} />
  </div>
);

const PayslipSample: FC<SampleProps> = ({ setPiece = false }) => (
  <Payslip
    size={setPiece ? "setPiece" : "journey"}
    gross={SAMPLE_PAYSLIP.gross}
    net={SAMPLE_PAYSLIP.net}
    rows={SAMPLE_PAYSLIP.rows}
    salary={SAMPLE_PAYSLIP.salary}
  />
);

/** The fixed "Unverified estimate" banner, short: the label shows, its sentences in the tip. */
const UNVERIFIED_LABEL = DELTA_PANEL_COPY.unverifiedBadge;
const UNVERIFIED_DETAIL = DELTA_PANEL_COPY.unverifiedBanner
  .slice(`${UNVERIFIED_LABEL}.`.length)
  .trim();

interface SelfEmployedSampleProps {
  /** True beside the payslip: the same person also earns its salary, counted first. */
  withSalary?: boolean;
}

/**
 * A small self-employed example for the Pay set piece: a year's income and allowable costs, and the
 * engine's Self Assessment estimate of the Income Tax, Class 4 National Insurance and the bill.
 * Beside the payslip it is one person with both incomes, so the salary is counted first.
 */
const SelfEmployedSample: FC<SelfEmployedSampleProps> = ({ withSalary = false }) => {
  const figures = withSalary ? SAMPLE_SELF_EMPLOYED_WITH_SALARY : SAMPLE_SELF_EMPLOYED;
  return (
    <article
      aria-label="Example self-employed tax bill"
      className={`${s.panel} ${s.seSlip}`}
      data-self-employed=""
    >
      <p className={s.seHead}>
        <span>
          {withSalary
            ? `Self-employed, one year, with the ${formatGbp(figures.payeSalary)} salary`
            : "Self-employed, one year"}
        </span>
        <ExampleTag variant="paper" />
      </p>
      <dl className={s.seRows}>
        <div>
          <dt>Income</dt>
          <dd>{formatGbpPence(figures.income)}</dd>
        </div>
        <div>
          <dt>Allowable costs</dt>
          <dd>{formatGbpPence(figures.allowableCosts)}</dd>
        </div>
        <div>
          <dt>Income Tax</dt>
          <dd>{formatGbpPence(figures.incomeTax)}</dd>
        </div>
        <div>
          <dt>National Insurance</dt>
          <dd>{formatGbpPence(figures.nationalInsurance)}</dd>
        </div>
      </dl>
      <p className={s.seBill}>
        <span>Estimated tax bill</span>
        <strong data-testid="journey-self-employed-bill">{formatGbpPence(figures.taxBill)}</strong>
      </p>
      <span className={s.seNotice}>
        {UNVERIFIED_LABEL}
        <InfoTip term={UNVERIFIED_LABEL}>{UNVERIFIED_DETAIL}</InfoTip>
      </span>
    </article>
  );
};

type PayView = "paye" | "self-employed" | "both";

const PAY_VIEWS: ReadonlyArray<{ value: PayView; label: string }> = [
  { value: "paye", label: "PAYE" },
  { value: "self-employed", label: "Self-employed" },
  { value: "both", label: "Both" },
];

/**
 * The payslip. As the Pay page's set piece it carries a switch (owner, 20 Dec 2026): PAYE shows the
 * payslip, Self-employed a small self-employed example, and Both shows the two. The server render
 * and the journey show the payslip, so its unfolding moment always has a payslip to open.
 */
const PaySample: FC<SampleProps> = ({ setPiece = false }) => {
  const [view, setView] = useState<PayView>("paye");
  if (!setPiece) {
    return (
      <div data-sample="pay">
        <PayslipSample />
      </div>
    );
  }
  return (
    <div className={s.payViews} data-sample="pay">
      <SegmentedControl
        data-testid="journey-pay-view"
        id="journey-pay-view"
        hideLegend
        legend="Show pay for"
        onValueChange={setView}
        options={PAY_VIEWS}
        value={view}
      />
      {view !== "self-employed" && <PayslipSample setPiece />}
      {view !== "paye" && <SelfEmployedSample withSalary={view === "both"} />}
    </div>
  );
};

const SAMPLES: Record<JourneyStopKey, FC<SampleProps>> = {
  accounts: AccountsSample,
  budget: BudgetSample,
  pay: PaySample,
  "savings-and-pension": SavingsSample,
  "debt-and-borrowing": DebtSample,
  picture: PictureSample,
};

export interface JourneySampleProps {
  stop: JourneyStopKey;
  /** Shown as an area page's set piece: the chart samples' figure and chart sized as its prototype. */
  setPiece?: boolean;
}

/** The sample beside one journey stop, or as an area page's set piece. */
export const JourneySample: FC<JourneySampleProps> = ({ stop, setPiece = false }) => {
  const Sample = SAMPLES[stop];
  return <Sample setPiece={setPiece} />;
};
