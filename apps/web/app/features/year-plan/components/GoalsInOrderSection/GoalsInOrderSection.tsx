import { GOALS_IN_ORDER_SECTION } from "@flump/copy/goalsInOrderSection";
import { GOALS_NOT_READ } from "@flump/copy/goalsNotRead";
import type { GoalOrderFacts } from "@flump/finance-engine";
import { ListChecks } from "@flump/icons/web";
import { Button, Card, InlineAlert, PageSection, Skeleton, StatusBadge } from "@repo/ui";
import { lazy, Suspense } from "react";
import type { FC } from "react";
import type { GoalOrderSaves } from "../../useGoalOrder";
import { loading, stack } from "./GoalsInOrderSection.styles";

const GoalOrderPlanner = lazy(async () => {
  const module = await import("../GoalOrderPlanner/GoalOrderPlanner");
  return { default: module.GoalOrderPlanner };
});

export interface GoalsInOrderSectionProps {
  facts: GoalOrderFacts | null;
  order: GoalOrderSaves;
  onRetry: () => void;
}

export const GoalsInOrderSection: FC<GoalsInOrderSectionProps> = ({ facts, order, onRetry }) => (
  <PageSection
    description={GOALS_IN_ORDER_SECTION.description}
    domain="budget"
    icon={ListChecks}
    id="goals-in-order"
    title={GOALS_IN_ORDER_SECTION.title}
    titleAddon={<StatusBadge variant="neutral">{GOALS_IN_ORDER_SECTION.estimate}</StatusBadge>}
  >
    <Card grain="standard" padding="lg">
      <div className={stack}>
        {facts ? (
          <Suspense fallback={<Skeleton className={loading} shape="block" />}>
            <GoalOrderPlanner facts={facts} order={order} />
          </Suspense>
        ) : (
          <InlineAlert
            action={
              <Button onClick={onRetry} size="sm" variant="outline">
                {GOALS_NOT_READ.tryAgain}
              </Button>
            }
            tone="danger"
          >
            {GOALS_NOT_READ.loadError}
          </InlineAlert>
        )}
      </div>
    </Card>
  </PageSection>
);
