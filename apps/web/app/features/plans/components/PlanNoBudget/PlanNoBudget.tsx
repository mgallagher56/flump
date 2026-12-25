import { PLAN_A_CHANGE } from "@flump/copy/planAChange";
import { Wallet } from "@flump/icons/web";
import { Button, Icon } from "@repo/ui";
import { EmptyStateFrame } from "@repo/ui/patterns/EmptyState/EmptyState.frame";
import type { FC } from "react";
import { Link } from "react-router";

/** The frame alone: it shows an icon, so the page never loads the empty state's pictures. */
export const PlanNoBudget: FC = () => (
  <EmptyStateFrame
    action={
      <Button asChild>
        <Link to="/app/budget">{PLAN_A_CHANGE.goToBudget}</Link>
      </Button>
    }
    headingLevel="h2"
    icon={<Icon icon={Wallet} size="lg" />}
    id="plan-no-budget"
    title={PLAN_A_CHANGE.noBudget}
    tone="card"
  />
);
