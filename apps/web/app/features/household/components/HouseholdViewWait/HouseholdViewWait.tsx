import { HOUSEHOLD_SWITCH } from "@flump/copy/householdSwitch";
import { Button, InlineAlert, PendingReveal, Skeleton } from "@repo/ui";
import type { FC } from "react";

export interface HouseholdViewWaitProps {
  /** The view's file did not come. */
  failed: boolean;
  onRetry: () => void;
}

/** In a page's Household view until its file is here: a placeholder, or why it did not open. */
export const HouseholdViewWait: FC<HouseholdViewWaitProps> = ({ failed, onRetry }) =>
  failed ? (
    <InlineAlert
      action={
        <Button
          data-testid="household-view-retry"
          id="household-view-retry"
          size="sm"
          variant="outline"
          onClick={onRetry}
        >
          {HOUSEHOLD_SWITCH.tryAgain}
        </Button>
      }
      tone="danger"
    >
      {HOUSEHOLD_SWITCH.failed}
    </InlineAlert>
  ) : (
    <PendingReveal
      pending
      fallback={<Skeleton shape="block" size="lg" />}
      id="household-view-loading"
    >
      {null}
    </PendingReveal>
  );
