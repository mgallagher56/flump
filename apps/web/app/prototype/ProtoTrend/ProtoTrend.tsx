/*
 * PROTOTYPE ONLY (app design prototypes branch, never merged): alternatives for the Home hero's net
 * worth trend (owner, 1 Dec 2026: "can we change this to something nicer?"). Three treatments, each
 * drawn in three states made from the household's own recorded months: one month only, a few months
 * with gaps, and the full run. The prototype CSS shows the one picked with the Trend switches; the
 * shipped bars stay as the "Today" option. Decorative: the drawing is hidden from assistive
 * technology, and the component's existing visually hidden sentences (trendIntro, barLine,
 * missedLine) still say the months and figures.
 */
import type { NetWorthTrend, NetWorthTrendBar } from "@flump/finance-engine";
import type { FC } from "react";
import { trendBars } from "~/features/dashboard/components/NetWorthTrendBars/NetWorthTrendBars.styles";

type Slot = NetWorthTrendBar | null;

export const PROTO_TREND_VARIANTS = ["today", "bars", "line", "beads"] as const;
export const PROTO_TREND_STATES = ["real", "one", "gaps", "full", "flat", "dip"] as const;

/**
 * The sentence and the bars must never disagree. The sentence under the figure compares today's
 * figure with the latest check-in before this month. So when this month has no check-in yet, the
 * last bar is today's figure (the latest, solid) and the bar before it is that check-in: the last
 * two bars are exactly the two values the sentence compares, and "Same as November" means two
 * level bars. When this month is checked in, the latest check-in already is this month.
 */
const withNow = (
  bars: readonly NetWorthTrendBar[],
  now?: { month: string; netWorth: number },
): NetWorthTrendBar[] => {
  const last = bars.at(-1);
  if (!now || !last || last.month >= now.month) return [...bars];
  return [
    ...bars.slice(bars.length >= 7 ? 1 : 0).map((b) => ({ ...b, latest: false })),
    { ...last, month: now.month, netWorth: now.netWorth, latest: true, missedBefore: null },
  ];
};

/** Every month in order, with a null for each month that has no check-in. */
const fullSlots = (bars: readonly NetWorthTrendBar[]): Slot[] => {
  const out: Slot[] = [];
  for (const bar of bars) {
    if (bar.missedBefore)
      for (let i = 0; i < Math.min(bar.missedBefore.count, 3); i++) out.push(null);
    out.push(bar);
  }
  return out;
};

const stateSlots = (bars: readonly NetWorthTrendBar[], state: string): Slot[] => {
  const full = fullSlots(bars);
  if (state === "real") return full;
  // Illustrative only: made-up values on the household's months, never shown as real figures.
  if (state === "flat" || state === "dip") {
    const made =
      state === "flat"
        ? [42100, 42150, 42120, 42160, 42140, 42130, 42150]
        : [42100, 43600, 44900, 41200, 39800, 42300, 44100];
    const real = full.filter((x): x is NetWorthTrendBar => x !== null);
    return real.map((bar, i) => ({ ...bar, netWorth: made[i % made.length], missedBefore: null }));
  }
  if (state === "one") return full.slice(-1);
  if (state === "gaps")
    return full.map((s, i) => (i === 1 || i === 2 || i === full.length - 3 ? null : s));
  return full;
};

const W = 280;
const H = 100;
const BASE = 92;
const TOP = 10;

/** A gentle scale: from a little below the lowest month to the highest, so real differences show. */
const scaleFor = (slots: Slot[]) => {
  const values = slots.filter((s): s is NetWorthTrendBar => s !== null).map((s) => s.netWorth);
  const hi = Math.max(...values);
  const lo0 = Math.min(...values);
  const span = hi - lo0 || Math.abs(hi) || 1;
  const lo = lo0 - span * 0.6;
  return (v: number) => BASE - ((v - lo) / (hi - lo)) * (BASE - TOP);
};

const xFor = (i: number, n: number) => (n === 1 ? W - 24 : 12 + (i * (W - 36)) / (n - 1));

/** The lowest month's bar: 30% of the plot height, so no month looks like nothing. */
export const TREND_FLOOR = 0.3;
/** Within this share of the largest month (or under £100), the months count as level. */
export const TREND_LEVEL_SHARE = 0.005;
export const TREND_LEVEL_POUNDS = 100;
/** Level months sit at 60% of the plot height. */
export const TREND_LEVEL_HEIGHT = 0.6;

/**
 * Fit to range (owner ruling, 1 Dec 2026, this component only): the bars fit the range of the months
 * shown. The lowest month keeps a floor of 30% of the height, the highest reaches the top, and the
 * rest fall in between in proportion. Months that are level (the spread under 0.5% of the largest
 * month, or under £100) are drawn level at 60%. A fall is simply a shorter bar in the same ink.
 */
export const fitHeight = (values: readonly number[]) => {
  const hi = Math.max(...values);
  const lo = Math.min(...values);
  const level =
    hi - lo <
    Math.max(
      TREND_LEVEL_POUNDS,
      Math.abs(hi) * TREND_LEVEL_SHARE,
      Math.abs(lo) * TREND_LEVEL_SHARE,
    );
  return (v: number) =>
    level ? TREND_LEVEL_HEIGHT : TREND_FLOOR + ((v - lo) / (hi - lo)) * (1 - TREND_FLOOR);
};

const Bars: FC<{ slots: Slot[]; label?: string }> = ({ slots, label }) => {
  const s = trendBars();
  const n = slots.length;
  const values = slots.filter((x): x is NetWorthTrendBar => x !== null).map((x) => x.netWorth);
  const share = fitHeight(values);
  const plot = BASE - TOP;
  return (
    <>
      <line
        className={s.zero}
        opacity={0.35}
        stroke="currentColor"
        strokeWidth={1.5}
        x1={0}
        x2={W}
        y1={BASE + 2}
        y2={BASE + 2}
      />
      {slots.map((slot, i) => {
        if (slot === null)
          return (
            <circle
              className={s.earlier}
              cx={xFor(i, n)}
              cy={BASE - 2}
              fill="currentColor"
              key={`m${i}`}
              opacity={0.55}
              r={2.5}
            />
          );
        const h = share(slot.netWorth) * plot;
        return (
          <rect
            className={slot.latest ? s.latest : s.earlier}
            fill="currentColor"
            height={h}
            key={slot.month}
            opacity={slot.latest ? 1 : 0.58}
            rx={7}
            width={18}
            x={xFor(i, n) - 9}
            y={BASE - h}
          />
        );
      })}
      {label ? (
        <text className={s.earlier} fill="currentColor" fontSize={13} fontWeight={600} x={0} y={8}>
          {label}
        </text>
      ) : null}
    </>
  );
};

const Line: FC<{ slots: Slot[] }> = ({ slots }) => {
  const s = trendBars();
  const y = scaleFor(slots);
  const n = slots.length;
  const points = slots.map((slot, i) =>
    slot ? { x: xFor(i, n), y: y(slot.netWorth), slot } : null,
  );
  // Join the recorded months that sit next to each other; a gap breaks the line.
  const runs: { x: number; y: number }[][] = [];
  let run: { x: number; y: number }[] = [];
  for (const p of points) {
    if (p) run.push(p);
    else if (run.length) {
      runs.push(run);
      run = [];
    }
  }
  if (run.length) runs.push(run);
  const latest = points.filter((p) => p !== null).at(-1);
  return (
    <>
      <line
        className={s.zero}
        opacity={0.3}
        stroke="currentColor"
        strokeDasharray="2 5"
        strokeLinecap="round"
        strokeWidth={1.5}
        x1={0}
        x2={W}
        y1={BASE + 2}
        y2={BASE + 2}
      />
      {runs.map((r) =>
        r.length < 2 ? null : (
          <g className={s.earlier} key={`${r[0].x}`}>
            <path
              d={`M${r[0].x} ${BASE} ${r.map((p) => `L${p.x} ${p.y}`).join(" ")} L${r.at(-1)?.x} ${BASE} Z`}
              fill="currentColor"
              opacity={0.16}
            />
            <path
              d={`M${r.map((p) => `${p.x} ${p.y}`).join(" L")}`}
              fill="none"
              opacity={0.8}
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={3}
            />
          </g>
        ),
      )}
      {points.map((p, i) =>
        p === null ? (
          <circle
            className={s.earlier}
            cx={xFor(i, n)}
            cy={BASE - 2}
            fill="currentColor"
            key={`m${i}`}
            opacity={0.4}
            r={2.5}
          />
        ) : null,
      )}
      {latest ? (
        <g className={s.latest}>
          <circle
            cx={latest.x}
            cy={latest.y}
            fill="none"
            opacity={0.35}
            r={11}
            stroke="currentColor"
            strokeWidth={2}
          />
          <circle cx={latest.x} cy={latest.y} fill="currentColor" r={6} />
        </g>
      ) : null}
    </>
  );
};

const Beads: FC<{ slots: Slot[] }> = ({ slots }) => {
  const s = trendBars();
  const y = scaleFor(slots);
  const n = slots.length;
  const pts = slots.map((slot, i) => (slot ? { x: xFor(i, n), y: y(slot.netWorth), slot } : null));
  const recorded = pts.filter((p) => p !== null);
  return (
    <>
      <line
        className={s.zero}
        opacity={0.3}
        stroke="currentColor"
        strokeWidth={1.5}
        x1={0}
        x2={W}
        y1={BASE + 2}
        y2={BASE + 2}
      />
      {recorded.length > 1 ? (
        <path
          className={s.earlier}
          d={`M${recorded.map((p) => `${p.x} ${p.y}`).join(" L")}`}
          fill="none"
          opacity={0.3}
          stroke="currentColor"
          strokeDasharray="1 6"
          strokeLinecap="round"
          strokeWidth={2.5}
        />
      ) : null}
      {pts.map((p, i) =>
        p === null ? (
          <circle
            className={s.earlier}
            cx={xFor(i, n)}
            cy={BASE - 2}
            fill="currentColor"
            key={`m${i}`}
            opacity={0.4}
            r={2.5}
          />
        ) : p.slot.latest ? (
          <g className={s.latest} key={p.slot.month}>
            <circle cx={p.x} cy={p.y} fill="currentColor" r={10} />
            <circle
              cx={p.x - 3.5}
              cy={p.y - 3.5}
              style={{ fill: "var(--colors-text-on-contrast)" }}
              opacity={0.55}
              r={2.6}
            />
          </g>
        ) : (
          <g className={s.earlier} key={p.slot.month}>
            <circle cx={p.x} cy={p.y} fill="currentColor" opacity={0.58} r={7} />
            <circle
              cx={p.x - 2.4}
              cy={p.y - 2.4}
              style={{ fill: "var(--colors-text-on-contrast)" }}
              opacity={0.35}
              r={1.8}
            />
          </g>
        ),
      )}
    </>
  );
};

/** Every alternative in every state, hidden; the prototype CSS shows one. */
export const ProtoTrend: FC<{
  trend: NetWorthTrend;
  now?: { month: string; netWorth: number };
}> = ({ trend, now }) => (
  <span aria-hidden="true" data-proto-trends="" style={{ display: "none" }}>
    {(["bars", "line", "beads"] as const).flatMap((variant) =>
      PROTO_TREND_STATES.map((state) => {
        const slots = stateSlots(withNow(trend.bars, now), state);
        return (
          <svg
            aria-hidden="true"
            data-proto-trend-state={state}
            data-proto-trend-variant={variant}
            focusable="false"
            key={`${variant}-${state}`}
            viewBox={`0 0 ${W} ${H}`}
          >
            {variant === "bars" ? (
              <Bars
                label={state === "flat" || state === "dip" ? "Illustrative" : undefined}
                slots={slots}
              />
            ) : null}
            {variant === "line" ? <Line slots={slots} /> : null}
            {variant === "beads" ? <Beads slots={slots} /> : null}
          </svg>
        );
      }),
    )}
  </span>
);
