import { PLAN_A_CHANGE } from "@flump/copy/planAChange";
import { Wallet } from "@flump/icons/web";
import { Button, EmptyState, Icon } from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";

export const PlanNoBudget: FC = () => (
  <EmptyState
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
