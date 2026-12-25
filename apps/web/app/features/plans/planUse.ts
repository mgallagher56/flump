import { PLAN_A_CHANGE, PLAN_USE } from "@flump/copy/planAChange";
import { planChangeUse } from "@flump/finance-engine/plans";
import type { PlanChange } from "@flump/finance-engine/plans";
import type { PlanRows } from "./planBasis";
import { planUsePath } from "./plans";

export type PlanUseStep =
  | { kind: "budget"; to: string }
  | { kind: "words"; words: string; link: { to: string; label: string } | null };

export function planUseStep(planId: string, change: PlanChange, rows: PlanRows): PlanUseStep {
  const entries = rows.budgetEntries;
  const use = planChangeUse(change, entries, false);
  switch (use.kind) {
    case "add":
    case "edit":
      return { kind: "budget", to: planUsePath(planId, change.id) };
    case "gone":
      return { kind: "words", words: PLAN_USE.gone, link: null };
    case "remove":
    case "newTiming":
      return {
        kind: "words",
        words: PLAN_USE[use.kind],
        link: { to: "/app/budget", label: PLAN_A_CHANGE.goToBudget },
      };
    case "elsewhere": {
      const entryId = change.kind === "add" ? undefined : change.line.entryId;
      const account = entries.find(({ id }) => id === entryId)?.linkAccountId;
      const to = {
        take_home: "/app/take-home",
        housing: rows.userProfile?.housingStatus === "mortgage" ? "/app/mortgage" : "/app/budget",
        savings: account ? `/app/accounts/${account}` : "/app/accounts",
        debt: account ? `/app/accounts/${account}` : "/app/accounts",
      }[use.link];
      return {
        kind: "words",
        words: PLAN_USE.elsewhere[use.link],
        link: { to, label: PLAN_USE.goTo[use.link] },
      };
    }
  }
}
