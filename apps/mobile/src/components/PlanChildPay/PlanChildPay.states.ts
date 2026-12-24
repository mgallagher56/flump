import type { HaveChildDraft } from "@flump/finance-engine/plans";
import type { PlanHaveChildProps } from "../PlanHaveChild/PlanHaveChild";
import { planHaveChildStates } from "../PlanHaveChild/PlanHaveChild.states";
import type { PlanChildPayProps } from "./PlanChildPay";

const partOf = (
  { onOpenChildcare: _, ...props }: PlanHaveChildProps,
  parent: PlanChildPayProps["parent"],
  over: Partial<HaveChildDraft> = {},
): PlanChildPayProps => ({ ...props, draft: { ...props.draft, ...over }, parent });

export const planChildPayStates = {
  start: partOf(planHaveChildStates.start, "mine", { whose: "mine" }),
  mine: partOf(planHaveChildStates.both, "mine"),
  noRegion: partOf(planHaveChildStates.noRegion, "mine"),
  second: partOf(planHaveChildStates.both, "second"),
  joint: partOf(planHaveChildStates.joint, "mine"),
  abroad: partOf(planHaveChildStates.abroad, "second"),
} satisfies Record<string, PlanChildPayProps>;
