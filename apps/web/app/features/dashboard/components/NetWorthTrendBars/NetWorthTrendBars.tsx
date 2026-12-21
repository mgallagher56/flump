import { formatTrendTodayLine, TREND_MAX_GAP_DOTS } from "@flump/finance-engine";
import type { NetWorthTrend, NetWorthTrendBar } from "@flump/finance-engine";
import { formatMoney, VisuallyHidden } from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC, KeyboardEvent as ReactKeyboardEvent } from "react";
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
/** The selected month's marker: a dot this far above its bar's top, so it never touches the bar. */
const SELECTED_DOT_RADIUS = 3;
const SELECTED_DOT_GAP = 3.5;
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

/** The readout under a pointed, tapped or focused bar (C8): "October 2026: £635,755". */
export const readoutLine = (bar: NetWorthTrendBar): string => {
  const money = formatMoney(bar.netWorth, { fractionDigits: 0 }).text;
  return bar.isToday ? formatTrendTodayLine(money) : `${formatMonth(bar.month)}: ${money}`;
};

/** Where a key moves focus from month `index` of `count` (C8), or null for any other key. */
const stepTo = (key: string, index: number, count: number): number | null => {
  switch (key) {
    case "ArrowLeft":
    case "ArrowUp":
      return Math.max(0, index - 1);
    case "ArrowRight":
    case "ArrowDown":
      return Math.min(count - 1, index + 1);
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
};

/** Focus ring clearance around a bar, in plot units. */
const RING_GAP = 3;

/**
 * The Home hero's trend bars (A3, G7, G8): rounded solid bars, latest bar full ink and earlier
 * bars at 60% (with the zero line and gap dots at 60% to clear 3:1 in both themes). When every month shown is above zero, heights follow `fittedHeight` (30% floor to
 * 100%, or 60% level under 0.5% / £100 or for one month). Whenever any month is zero or below,
 * bars run from a drawn zero line on one uncropped scale. Each missed month draws one quiet dot on
 * the baseline (three at most per break). The drawing stays `aria-hidden`; a visually hidden list
 * reads the check-ins and, when this month has no check-in, today's figure.
 *
 * Any bar's figure can be read without hover (C8, A4): pointing at a bar or tapping it shows its
 * month and figure in a fixed readout and lifts the bar to full ink. The hidden list is also the
 * keyboard route: each month is a button with one Tab stop between them, the arrow keys (and
 * Home, End) step through the months, and the focused month gets a ring on its bar and the same
 * readout. Escape, tapping elsewhere or moving the pointer away clears it (WCAG 1.4.13); Enter
 * brings it back.
 */
export const NetWorthTrendBars: FC<NetWorthTrendBarsProps> = ({
  trend,
  id = "net-worth-trend",
}) => {
  const slots = trendBars();
  const rootRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef(new Map<string, HTMLButtonElement>());
  const [active, setActive] = useState<string | null>(null);
  const [focusedMonth, setFocusedMonth] = useState<string | null>(null);
  const [tabStop, setTabStop] = useState<string | null>(null);

  useEffect(() => {
    if (active === null) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActive(null);
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !rootRef.current?.contains(event.target)) {
        setActive(null);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [active]);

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
  const slotWidth = slotCount === 1 ? 40 : round2((VIEW_WIDTH - 36) / (slotCount - 1));
  // Each bar's hit area reaches halfway to the next bar either side, so a missed month's dots
  // belong to the bars around them and no part of the plot is dead (A5). Eight bars on a 213px
  // plot still leave each about 26px wide.
  const centres = plotSlots.flatMap((bar, i) =>
    bar === null ? [] : [{ month: bar.month, cx: xFor(i, slotCount) }],
  );
  const hitBounds = new Map(
    centres.map(({ month, cx }, i) => {
      const prev = centres[i - 1];
      const next = centres[i + 1];
      const left = prev ? (prev.cx + cx) / 2 : cx - slotWidth / 2;
      const right = next ? (cx + next.cx) / 2 : cx + slotWidth / 2;
      return [month, { x: round2(left), width: round2(right - left) }];
    }),
  );
  const fitted = trend.scale === "fitted";
  const zeroY = fitted ? BASE + 2 : round2(TOP + (trend.zeroLine / 100) * PLOT_HEIGHT);
  const dotY = fitted ? BASE - 2 : zeroY;
  const checkIns = trend.bars.filter((b) => !b.isToday);
  const todayBar = trend.bars.find((b) => b.isToday);
  const months = trend.bars.map((b) => b.month);
  const activeBar = trend.bars.find((b) => b.month === active) ?? null;
  const stop = tabStop !== null && months.includes(tabStop) ? tabStop : months.at(-1);

  const step = (event: ReactKeyboardEvent<HTMLButtonElement>, month: string) => {
    const to = stepTo(event.key, months.indexOf(month), months.length);
    if (to === null) {
      return;
    }
    event.preventDefault();
    const next = months[to];
    if (next !== undefined) {
      itemRefs.current.get(next)?.focus();
    }
  };

  const focusItem = (bar: NetWorthTrendBar, text: string) => (
    <li key={bar.isToday ? "today" : bar.month}>
      <button
        onBlur={() => {
          setFocusedMonth(null);
          setActive(null);
        }}
        onClick={() => setActive(bar.month)}
        onFocus={() => {
          setFocusedMonth(bar.month);
          setActive(bar.month);
          setTabStop(bar.month);
        }}
        onKeyDown={(event) => step(event, bar.month)}
        ref={(el) => {
          if (el) {
            itemRefs.current.set(bar.month, el);
          } else {
            itemRefs.current.delete(bar.month);
          }
        }}
        tabIndex={bar.month === stop ? 0 : -1}
        type="button"
      >
        {text}
      </button>
    </li>
  );

  return (
    <div
      className={slots.root}
      data-testid={id}
      id={id}
      // On the root, not the plot, so the pointer can move onto the readout (WCAG 1.4.13). Back to
      // the keyboard's month, if any, when the pointer leaves.
      onPointerLeave={(event) => {
        if (event.pointerType !== "touch") {
          setActive(focusedMonth);
        }
      }}
      ref={rootRef}
    >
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
          const y = fitted ? round2(BASE - h) : round2(TOP + (bar.top / 100) * PLOT_HEIGHT);
          const x = round2(cx - BAR_WIDTH / 2);
          const isActive = bar.month === active;
          // One bar carries the highlight: the selected month while one is selected, else the
          // latest. Selecting an earlier month moves the highlight off the latest bar, so the two
          // states never look the same (Marc, 20 Dec 2026, H9).
          const highlighted = active === null ? bar.latest : isActive;
          return (
            <g key={bar.month}>
              {h === 0 ? null : (
                <rect
                  className={highlighted ? slots.latest : slots.earlier}
                  data-active={isActive ? "true" : "false"}
                  data-latest={bar.latest ? "true" : "false"}
                  data-month={bar.month}
                  data-today={bar.isToday ? "true" : "false"}
                  fill="currentColor"
                  height={h}
                  opacity={highlighted ? 1 : MARK_OPACITY}
                  rx={BAR_RADIUS}
                  width={BAR_WIDTH}
                  x={x}
                  y={y}
                />
              )}
              {/* The selected month has its own mark, a dot above the bar in the figure's ink,
                  so it never looks like the current month at rest in either theme (Marc, 20 Dec
                  2026, H9). Colour alone could not do it: the two inks are close in dark mode. */}
              {isActive ? (
                <circle
                  className={slots.selected}
                  cx={round2(cx)}
                  cy={round2((h === 0 ? zeroY : y) - SELECTED_DOT_GAP - SELECTED_DOT_RADIUS)}
                  data-selected-dot={bar.month}
                  fill="currentColor"
                  r={SELECTED_DOT_RADIUS}
                />
              ) : null}
              {bar.month === focusedMonth ? (
                <rect
                  className={slots.ring}
                  data-focus-ring="true"
                  fill="none"
                  height={round2(Math.max(h, 2) + RING_GAP * 2)}
                  rx={BAR_RADIUS + RING_GAP}
                  stroke="currentColor"
                  strokeWidth={2}
                  width={BAR_WIDTH + RING_GAP * 2}
                  x={round2(x - RING_GAP)}
                  y={round2((h === 0 ? zeroY - 1 : y) - RING_GAP)}
                />
              ) : null}
              <rect
                className={slots.hit}
                data-hit={bar.month}
                fill="transparent"
                height={VIEW_HEIGHT}
                onClick={() => setActive(bar.month)}
                onPointerEnter={(event) => {
                  if (event.pointerType !== "touch") {
                    setActive(bar.month);
                  }
                }}
                width={hitBounds.get(bar.month)?.width ?? slotWidth}
                x={hitBounds.get(bar.month)?.x ?? round2(cx - slotWidth / 2)}
                y={0}
              />
            </g>
          );
        })}
      </svg>
      {activeBar ? (
        <p
          aria-hidden="true"
          className={slots.readout}
          data-testid={`${id}-readout`}
          id={`${id}-readout`}
        >
          {readoutLine(activeBar)}
        </p>
      ) : null}
      <VisuallyHidden as="div">
        <p>{trendIntro(trend.recordedCount)}</p>
        <ul>
          {checkIns.flatMap((bar) => [
            ...(bar.missedBefore
              ? [<li key={`${bar.month}-missed`}>{missedLine(bar.missedBefore)}</li>]
              : []),
            focusItem(bar, barLine(bar)),
          ])}
          {trend.today && todayBar ? focusItem(todayBar, todayLine(trend.today.netWorth)) : null}
        </ul>
      </VisuallyHidden>
    </div>
  );
};
