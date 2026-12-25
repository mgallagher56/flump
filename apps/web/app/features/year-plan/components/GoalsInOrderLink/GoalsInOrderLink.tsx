import { isPageEnabled } from "@flump/api-contract";
import { GOALS_IN_ORDER_SECTION } from "@flump/copy/goalsInOrderSection";
import { Button } from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUserProfile } from "~/hooks/useUserProfile";
import { linkRow } from "./GoalsInOrderLink.styles";

const BudgetPageLink: FC = () => {
  const { profile } = useUserProfile();
  if (!isPageEnabled(profile.enabledPages, "budget")) {
    return null;
  }
  return (
    <div className={linkRow()}>
      <Button asChild flush="start" size="sm" variant="ghost">
        <Link to="/app/year-plan#goals-in-order">{GOALS_IN_ORDER_SECTION.link}</Link>
      </Button>
    </div>
  );
};

export const GoalsInOrderLink: FC = () => {
  const features = useRolloutFeatures();
  const isOpen = features?.includes("yearPlan") && features.includes("goalsInOrder");
  return isOpen ? <BudgetPageLink /> : null;
};
