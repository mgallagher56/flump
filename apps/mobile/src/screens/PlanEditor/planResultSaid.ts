import { PLAN_RESULT } from "@flump/copy/planAChange";
import { PLAN_NEW_PAY } from "@flump/copy/planAChangeForms";
import type { PlanSide } from "@flump/finance-engine/plans";
import { formatWholePounds, spokenPounds } from "../../components/Money/Money";
import type { FigureWords } from "../../features/budget/plans/figureWords";

export function planResultSaid({
  takeHome,
  tryWords,
  withPlan,
  words,
}: {
  takeHome: Readonly<Record<"now" | "next", number>> | null;
  tryWords: ReadonlyArray<string>;
  withPlan: Pick<PlanSide, "leftOver"> | null | undefined;
  words: Pick<FigureWords, "hidden" | "spoken">;
}): string | undefined {
  const figure = (value: number | null) =>
    words.hidden ? words.spoken(formatWholePounds(value)) : spokenPounds(value);
  const said = [
    ...(takeHome
      ? [
          `${PLAN_NEW_PAY.takeHome}, ${PLAN_NEW_PAY.aMonth}`,
          `${PLAN_NEW_PAY.now}: ${figure(takeHome.now)}`,
          `${PLAN_NEW_PAY.next}: ${figure(takeHome.next)}`,
        ]
      : []),
    ...(withPlan === undefined ? [] : [PLAN_RESULT.illustration]),
    ...(tryWords.length > 0
      ? tryWords.map((line) => words.spoken(line).replace(/\.$/, ""))
      : withPlan === undefined
        ? []
        : [PLAN_RESULT.withPlan, `${PLAN_RESULT.leftOver}: ${figure(withPlan?.leftOver ?? null)}`]),
  ];
  return said.length === 0 ? undefined : `${said.join(". ")}.`;
}
