import { categoryLabel } from "@flump/copy/budget";
import { PLAN_LINE_WORDS } from "@flump/copy/planAChange";
import {
  fitsTry,
  isHomeLine,
  PLAN_TRIES,
  planChangesSoFar,
  planFormChanges,
  planLineRef,
} from "@flump/finance-engine/plans";
import type {
  PickedLine,
  PlanChange,
  PlanFrequency,
  PlanLineRef,
  PlanStarterDraft,
  PlanTry,
  YearPlanFacts,
} from "@flump/finance-engine/plans";
import { isLocalRow } from "../../../data/outbox";

const LONGEST_LINE_NAME = 120;

export interface PlanLineChoice extends PickedLine {
  key: string;
  frequency: PlanFrequency;
  joint: boolean;
  oneOff: boolean;
}

export interface PlanLineChoices {
  income: ReadonlyArray<PlanLineChoice>;
  spending: ReadonlyArray<PlanLineChoice>;
  home: ReadonlyArray<PlanLineChoice>;
  all: ReadonlyArray<PlanLineChoice>;
  tries: Readonly<Partial<Record<PlanTry, ReadonlyArray<PlanLineChoice>>>>;
}

export const planLineKey = (ref: PlanLineRef): string => ref.link ?? ref.entryId;

const frequencyOf = (frequency: string): PlanFrequency =>
  frequency === "weekly" || frequency === "annual" ? frequency : "monthly";

export function planLineChoices(
  { lines, thisMonth }: YearPlanFacts,
  accounts: Parameters<typeof fitsTry>[2] = [],
): PlanLineChoices {
  const choices = lines.flatMap((line) => {
    const ref = planLineRef(line);
    const ended = line.endMonth != null && line.endMonth < thisMonth;
    if (!ref || ended || isLocalRow(ref.entryId)) {
      return [];
    }
    const choice: PlanLineChoice = {
      key: planLineKey(ref),
      ref,
      name: (line.name.trim() || categoryLabel(line.category)).slice(0, LONGEST_LINE_NAME),
      frequency: frequencyOf(line.frequency),
      joint: line.ownership === "joint",
      oneOff: line.oneOff === true,
    };
    return [
      {
        choice,
        isIncome: line.isIncome,
        isSaving: line.category === "savings",
        isHome: isHomeLine(line),
        tries: PLAN_TRIES.filter((option) => fitsTry(line, option, accounts)),
      },
    ];
  });
  return {
    income: choices.filter((c) => c.isIncome).map((c) => c.choice),
    spending: choices.filter((c) => !c.isIncome && !c.isSaving).map((c) => c.choice),
    home: choices.filter((c) => c.isHome).map((c) => c.choice),
    all: choices.map((c) => c.choice),
    tries: Object.fromEntries(
      PLAN_TRIES.map((option) => [
        option,
        choices.filter((c) => c.tries.includes(option)).map((c) => c.choice),
      ]),
    ),
  };
}

export interface DraftContext {
  thisMonth: string;
  editing: PlanChange | null;
}

export const draftChanges = (
  draft: PlanStarterDraft,
  context: DraftContext,
  newId: () => string,
): Array<PlanChange> | null =>
  planFormChanges(draft, { ...context, newId, words: PLAN_LINE_WORDS });

export const draftChangesSoFar = (
  draft: PlanStarterDraft,
  context: DraftContext,
  newId: () => string,
): Array<PlanChange> => planChangesSoFar(draft, { ...context, newId, words: PLAN_LINE_WORDS });

export const withSentLines = (facts: YearPlanFacts): YearPlanFacts => ({
  ...facts,
  lines: facts.lines.filter((line) => !isLocalRow(planLineRef(line)?.entryId)),
});
