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
export const PROTO_TREND_STATES = ["real", "one", "gaps", "full"] as const;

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

/**
 * Settled treatment (owner, 1 Dec 2026): rounded bars on the engine's own scale, which runs from
 * zero and is never cropped (`selectNetWorthTrend`: `top` and `height` are percentages of the
 * plot). A missing month is a small quiet dot on the zero line.
 */
const Bars: FC<{ slots: Slot[]; zero: number }> = ({ slots, zero }) => {
  const s = trendBars();
  const n = slots.length;
  return (
    <>
      <line
        className={s.zero}
        opacity={0.35}
        stroke="currentColor"
        strokeWidth={1.5}
        x1={0}
        x2={W}
        y1={zero + 2}
        y2={zero + 2}
      />
      {slots.map((slot, i) =>
        slot === null ? (
          <circle
            className={s.earlier}
            cx={xFor(i, n)}
            cy={zero - 2}
            fill="currentColor"
            key={`m${i}`}
            opacity={0.55}
            r={2.5}
          />
        ) : slot.height === 0 ? null : (
          <rect
            className={slot.latest ? s.latest : s.earlier}
            fill="currentColor"
            height={slot.height}
            key={slot.month}
            opacity={slot.latest ? 1 : 0.58}
            rx={Math.min(7, slot.height / 2)}
            width={18}
            x={xFor(i, n) - 9}
            y={slot.top}
          />
        ),
      )}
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
export const ProtoTrend: FC<{ trend: NetWorthTrend }> = ({ trend }) => (
  <span aria-hidden="true" data-proto-trends="" style={{ display: "none" }}>
    {(["bars", "line", "beads"] as const).flatMap((variant) =>
      PROTO_TREND_STATES.map((state) => {
        const slots = stateSlots(trend.bars, state);
        return (
          <svg
            aria-hidden="true"
            data-proto-trend-state={state}
            data-proto-trend-variant={variant}
            focusable="false"
            key={`${variant}-${state}`}
            viewBox={`0 0 ${W} ${H}`}
          >
            {variant === "bars" ? <Bars slots={slots} zero={trend.zeroLine} /> : null}
            {variant === "line" ? <Line slots={slots} /> : null}
            {variant === "beads" ? <Beads slots={slots} /> : null}
          </svg>
        );
      }),
    )}
  </span>
);
