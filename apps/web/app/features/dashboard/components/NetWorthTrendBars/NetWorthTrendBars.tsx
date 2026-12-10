import { formatTrendTodayLine, TREND_MAX_GAP_DOTS } from "@flump/finance-engine";
import type { NetWorthTrend, NetWorthTrendBar } from "@flump/finance-engine";
import { formatMoney, VisuallyHidden } from "@repo/ui";
import type { FC } from "react";
import { formatMonth } from "~/features/snapshot/snapshotModel";
import { trendBars } from "./NetWorthTrendBars.styles";

export interface NetWorthTrendBarsProps {
  /** From `selectNetWorthTrend`: the bars and their geometry. Draw nothing when it is null. */
  trend: NetWorthTrend;
  /** Element id, also the `data-testid`. */
  id?: string;
}

/** Plot geometry matching the approved prototype (A3, Q4, Q6). */
const VIEW_WIDTH = 280;
const VIEW_HEIGHT = 100;
const TOP = 10;
const BASE = 92;
const PLOT_HEIGHT = BASE - TOP;
const BAR_WIDTH = 18;
const BAR_RADIUS = 7;
const GAP_DOT_RADIUS = 2.5;
const ZERO_STROKE = 1.5;

/**
 * Quiet mark opacity for earlier bars, gap dots and the zero line over `surface.hero` (WCAG 1.4.11 >= 3:1):
 * - Light `text.onHero` (#0f2a2a) at 0.6 over `surface.hero` (#6fd0ba): 3.26:1 plain; 3.15:1 over
 *   `material.grain.figure` (rgba(0,0,0,0.039)); 3.00:1 over worst corner (`gradients.hero`
 *   bottom-right 10% `primary` #0b6b5d + `material.grain.figure`).
 * - Dark `text.onHero` (#f1eee8) at 0.6 over `surface.hero` (#1d2128): 5.88:1 plain; 5.42:1 over
 *   `material.grain.figure` (rgba(248,252,250,0.047)); 4.36:1 over worst corner (`gradients.hero`
 *   2% sheen + top-left 12% `primary` #6fd0ba + `material.grain.figure`).
 */
const MARK_OPACITY = 0.6;

const round2 = (n: number): number => Math.round(n * 100) / 100;

const xFor = (i: number, n: number): number =>
  n === 1 ? VIEW_WIDTH - 24 : round2(12 + (i * (VIEW_WIDTH - 36)) / (n - 1));

/** "Net worth at your last 7 monthly check-ins, oldest first." (or singular for 1). */
export const trendIntro = (count: number): string =>
  count === 1
    ? "Net worth at your latest monthly check-in."
    : `Net worth at your last ${count} monthly check-ins, oldest first.`;

/** "No check-in for August 2026", or "No check-ins from July to September 2026". */
export const missedLine = (missed: NonNullable<NetWorthTrendBar["missedBefore"]>): string =>
  missed.count === 1
    ? `No check-in for ${formatMonth(missed.from)}`
    : `No check-ins from ${formatMonth(missed.from)} to ${formatMonth(missed.to)}`;

/** "November 2026, the latest: £52,100", with a minus read as "minus". */
export const barLine = (bar: NetWorthTrendBar): string => {
  const money = formatMoney(bar.netWorth, { fractionDigits: 0 });
  return `${formatMonth(bar.month)}${bar.latest ? ", the latest" : ""}: ${money.spoken ?? money.text}`;
};

/** "Today: £641,700", appended only when this month has no check-in yet (G8, Q3). */
export const todayLine = (netWorth: number): string => {
  const money = formatMoney(netWorth, { fractionDigits: 0 });
  return formatTrendTodayLine(money.spoken ?? money.text);
};

type Slot = NetWorthTrendBar | null;

/**
 * The Home hero's trend bars (A3, G7, G8): rounded solid bars, latest bar full ink and earlier
 * bars at 60% (with the zero line and gap dots at 60% to clear 3:1 in both themes). When every month shown is above zero, heights follow `fittedHeight` (30% floor to
 * 100%, or 60% level under 0.5% / £100 or for one month). Whenever any month is zero or below,
 * bars run from a drawn zero line on one uncropped scale. Each missed month draws one quiet dot on
 * the baseline (three at most per break). The drawing stays `aria-hidden`; a visually hidden list
 * reads the check-ins and, when this month has no check-in, today's figure.
 */
export const NetWorthTrendBars: FC<NetWorthTrendBarsProps> = ({
  trend,
  id = "net-worth-trend",
}) => {
  const slots = trendBars();
  const plotSlots: Array<Slot> = [];
  for (const bar of trend.bars) {
    if (bar.missedBefore) {
      const dots = Math.min(bar.missedBefore.count, TREND_MAX_GAP_DOTS);
      for (let i = 0; i < dots; i++) {
        plotSlots.push(null);
      }
    }
    plotSlots.push(bar);
  }

  const slotCount = plotSlots.length;
  const fitted = trend.scale === "fitted";
  const zeroY = fitted ? BASE + 2 : round2(TOP + (trend.zeroLine / 100) * PLOT_HEIGHT);
  const dotY = fitted ? BASE - 2 : zeroY;
  const checkIns = trend.bars.filter((b) => !b.isToday);

  return (
    <div className={slots.root} data-testid={id} id={id}>
      <svg
        aria-hidden="true"
        className={slots.plot}
        data-testid={`${id}-plot`}
        focusable="false"
        id={`${id}-plot`}
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      >
        <line
          className={slots.zero}
          data-zero-line="true"
          opacity={MARK_OPACITY}
          stroke="currentColor"
          strokeWidth={ZERO_STROKE}
          x1={0}
          x2={VIEW_WIDTH}
          y1={zeroY}
          y2={zeroY}
        />
        {plotSlots.map((bar, i) => {
          const cx = xFor(i, slotCount);
          if (bar === null) {
            return (
              <circle
                className={slots.earlier}
                cx={cx}
                cy={dotY}
                data-gap-dot="true"
                fill="currentColor"
                key={`gap-${i}`}
                opacity={MARK_OPACITY}
                r={GAP_DOT_RADIUS}
              />
            );
          }
          const h = round2(((fitted ? bar.fittedHeight : bar.height) / 100) * PLOT_HEIGHT);
          if (h === 0) {
            return null;
          }
          const y = fitted ? round2(BASE - h) : round2(TOP + (bar.top / 100) * PLOT_HEIGHT);
          return (
            <rect
              className={bar.latest ? slots.latest : slots.earlier}
              data-latest={bar.latest ? "true" : "false"}
              data-month={bar.month}
              data-today={bar.isToday ? "true" : "false"}
              fill="currentColor"
              height={h}
              key={bar.month}
              opacity={bar.latest ? 1 : MARK_OPACITY}
              rx={BAR_RADIUS}
              width={BAR_WIDTH}
              x={round2(cx - BAR_WIDTH / 2)}
              y={y}
            />
          );
        })}
      </svg>
      <VisuallyHidden as="div">
        <p>{trendIntro(trend.recordedCount)}</p>
        <ul>
          {checkIns.flatMap((bar) => [
            ...(bar.missedBefore
              ? [<li key={`${bar.month}-missed`}>{missedLine(bar.missedBefore)}</li>]
              : []),
            <li key={bar.month}>{barLine(bar)}</li>,
          ])}
          {trend.today ? <li key="today">{todayLine(trend.today.netWorth)}</li> : null}
        </ul>
      </VisuallyHidden>
    </div>
  );
};
