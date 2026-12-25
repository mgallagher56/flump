import { emptyChart, sumOf } from "./types.js";
import type {
  HomeChartChoice,
  HomeChartSavedData,
  HomeChartEmpty,
  HomeChartResult,
} from "./types.js";

export interface GoalMark {
  id: string;
  label: string | null;
  target: number;
  /** How far up the column the mark sits, from 0 to 1. */
  at: number;
}

export interface GoalColumn {
  accountId: string;
  name: string;
  /** The account's whole balance. */
  saved: number;
  /** How full the column is, from 0 to 1. */
  filled: number;
  /** Smallest goal first. */
  marks: Array<GoalMark>;
}

export interface GoalMarksFigures extends HomeChartResult<"goalMarks"> {
  columns: Array<GoalColumn>;
  saved: number;
  goals: number;
  /** How many accounts there was no room for. */
  notDrawn: number;
}

/** The most accounts one chart shows. */
const MAX_GOAL_COLUMNS = 4;

/** Room above the highest amount, so its mark is not on the edge. */
const HEADROOM = 1.05;

/**
 * Each savings account as a column with its goals marked on it. Every goal is measured against the
 * whole account, as on the Savings page, and all the columns share one scale from £0.
 */
export function selectGoalMarks(
  choice: HomeChartChoice,
  data: HomeChartSavedData,
): GoalMarksFigures | HomeChartEmpty {
  if (!data.goals) {
    return emptyChart("notRead");
  }
  const byAccount = new Map<string, Omit<GoalColumn, "filled">>();
  for (const goal of data.goals) {
    if (goal.target === null || goal.target <= 0) {
      continue;
    }
    const column = byAccount.get(goal.accountId) ?? {
      accountId: goal.accountId,
      name: goal.accountName,
      saved: goal.saved,
      marks: [],
    };
    column.marks.push({ id: goal.id, label: goal.label, target: goal.target, at: 0 });
    byAccount.set(goal.accountId, column);
  }
  const all = [...byAccount.values()];
  const parts = all.map(({ accountId, name, saved }) => ({
    key: accountId,
    name,
    amount: saved,
    owed: false,
  }));
  const counted = all.filter(({ accountId }) => !choice.leftOut.includes(accountId));
  if (counted.length === 0) {
    return emptyChart(all.length > 0 ? "leftOut" : "goals", parts);
  }
  const drawn = counted.slice(0, MAX_GOAL_COLUMNS);
  const top =
    Math.max(
      ...drawn.flatMap(({ saved, marks }) => [saved, ...marks.map(({ target }) => target)]),
    ) * HEADROOM;
  return {
    kind: "goalMarks",
    parts,
    columns: drawn.map((column) => ({
      ...column,
      filled: column.saved / top,
      marks: [...column.marks]
        .sort((a, b) => a.target - b.target)
        .map((mark) => ({ ...mark, at: mark.target / top })),
    })),
    saved: sumOf(drawn.map(({ saved }) => saved)),
    goals: drawn.reduce((count, { marks }) => count + marks.length, 0),
    notDrawn: counted.length - drawn.length,
  };
}
