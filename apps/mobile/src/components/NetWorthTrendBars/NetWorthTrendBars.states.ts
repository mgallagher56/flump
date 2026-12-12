import { selectNetWorthTrend } from "@flump/finance-engine/net-worth";
import type { NetWorthTrend, NetWorthTrendNow } from "@flump/finance-engine/net-worth";
import type { NetWorthTrendBarsProps } from "./NetWorthTrendBars";

/** The engine's bars for recorded months, as Home gets them (fitted, with today when given). */
function trendOf(
  points: ReadonlyArray<readonly [string, number]>,
  now: NetWorthTrendNow | null = null,
): NetWorthTrend {
  const trend = selectNetWorthTrend(
    points.map(([month, netWorth]) => ({ month, netWorth, allCarried: false })),
    { now },
  );
  if (!trend) {
    throw new Error("A gallery trend needs a recorded month.");
  }
  return trend;
}

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const netWorthTrendBarsStates = {
  sevenMonths: {
    trend: trendOf([
      ["2026-04", 49_000],
      ["2026-05", 49_600],
      ["2026-06", 50_100],
      ["2026-07", 50_900],
      ["2026-08", 51_200],
      ["2026-09", 51_780],
      ["2026-10", 52_100],
    ]),
  },
  withToday: {
    trend: trendOf(
      [
        ["2026-09", 51_780],
        ["2026-10", 52_100],
      ],
      { month: "2026-11", netWorth: 52_400 },
    ),
  },
  withBreak: {
    trend: trendOf([
      ["2026-04", 3000],
      ["2026-08", 3500],
      ["2026-09", 4000],
    ]),
  },
  /** Beside the hero's figure on a wide page: the plot takes its box's width, up to 112 high. */
  fill: {
    fill: true,
    trend: trendOf([
      ["2026-04", 49_000],
      ["2026-05", 49_600],
      ["2026-06", 50_100],
      ["2026-07", 50_900],
      ["2026-08", 51_200],
      ["2026-09", 51_780],
      ["2026-10", 52_100],
    ]),
  },
  oneMonth: { trend: trendOf([["2026-10", 4000]]) },
  level: {
    trend: trendOf([
      ["2026-08", 40_000],
      ["2026-09", 40_050],
      ["2026-10", 40_080],
    ]),
  },
  belowZero: {
    trend: trendOf([
      ["2026-08", -3000],
      ["2026-09", -1000],
      ["2026-10", 2000],
    ]),
  },
} satisfies Record<string, NetWorthTrendBarsProps>;
