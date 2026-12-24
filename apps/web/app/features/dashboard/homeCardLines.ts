import { homeLineWords } from "@flump/copy/homeLines";
import type { HomeLineWords } from "@flump/copy/homeLines";
import type { HomeCardLine, HomeCardLineKey, HomeCardLines } from "@flump/finance-engine";
import { isGraphColour, SECTION_COLOURS } from "./sectionColours";
import type { GraphColour } from "./sectionColours";

type PlotPoint = readonly [x: number, y: number];

interface HomeLineLabel {
  text: string;
  row: "amount" | "month";
  x: number;
  hideBelow: "3.5rem" | "5.25rem" | "5.75rem" | "7.6rem" | "11.75rem" | "18.5rem";
}

export interface HomeCardLineView extends Pick<HomeLineWords, "summary" | "estimate" | "notes"> {
  colour: GraphColour;
  recorded: ReadonlyArray<PlotPoint>;
  ahead: ReadonlyArray<PlotPoint>;
  ticks: ReadonlyArray<number>;
  labels: ReadonlyArray<HomeLineLabel>;
  checkedIn: boolean;
}

export type HomeCardLineViews = Record<HomeCardLineKey, HomeCardLineView | null>;

const LONG_HISTORY = 40;
const SHORT_HISTORY = 25;

const percent = (fraction: number): number => Math.round(fraction * 10_000) / 100;

const place = (p: { x: number; y: number }): PlotPoint => [percent(p.x), percent(1 - p.y)];

function nowLabel(text: string, x: number): Array<HomeLineLabel> {
  if (x === 0 || x === 100) {
    return [{ text, row: "month", x, hideBelow: x === 0 ? "5.75rem" : "3.5rem" }];
  }
  return x < SHORT_HISTORY
    ? []
    : [{ text, row: "month", x, hideBelow: x < LONG_HISTORY ? "18.5rem" : "11.75rem" }];
}

function viewOf(key: HomeCardLineKey, line: HomeCardLine | null): HomeCardLineView | null {
  const colour = SECTION_COLOURS[key];
  if (!line || !isGraphColour(colour)) {
    return null;
  }
  const { summary, estimate, notes, axis, ends } = homeLineWords(key, line);
  const recorded = line.recorded.map(place);
  const now = recorded.at(-1)?.[0] ?? 0;
  return {
    colour,
    summary,
    estimate,
    notes,
    recorded,
    ahead: (line.estimate ?? []).map(place),
    ticks: [...new Set([0, now, 100])],
    labels: [
      { text: ends.first, row: "amount", x: 0, hideBelow: "5.25rem" },
      { text: ends.last, row: "amount", x: 100, hideBelow: "3.5rem" },
      ...(axis.start === null
        ? []
        : [{ text: axis.start, row: "month", x: 0, hideBelow: "7.6rem" } as const]),
      ...nowLabel(axis.now, now),
      ...(axis.end === null
        ? []
        : [{ text: axis.end, row: "month", x: 100, hideBelow: "3.5rem" } as const]),
    ],
    checkedIn: line.checkedIn,
  };
}

export const homeCardLineViews = (lines: HomeCardLines): HomeCardLineViews => ({
  debt: viewOf("debt", lines.debt),
  mortgage: viewOf("mortgage", lines.mortgage),
  savings: viewOf("savings", lines.savings),
  pension: viewOf("pension", lines.pension),
});
