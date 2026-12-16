import { Button, EmptyState } from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";
import { emptyStateSlot } from "./DashboardEmptyState.styles";

export interface DashboardEmptyStateProps {
  /** `setup`: nothing has figures yet. `hidden`: sections exist but the user hid them all. */
  reason: "setup" | "hidden";
  /** Opens "Choose what shows here". Used by the `hidden` reason. */
  onChooseWidgets?: () => void;
  /**
   * Whether Accounts is open to this person (rollout flags). While it is not, the next action is
   * the budget instead, so the button never leads to a page that is not there yet.
   */
  accountsOpen?: boolean;
}

/**
 * Shown when the section grid would be empty. One button, always a next action. No illustration:
 * the page icon in the header is the one in view.
 */
export const DashboardEmptyState: FC<DashboardEmptyStateProps> = ({
  reason,
  onChooseWidgets,
  accountsOpen = true,
}) => (
  <div className={emptyStateSlot()}>
    {reason === "hidden" ? (
      <EmptyState
        action={
          <Button id="dashboard-empty-choose" size="sm" onClick={onChooseWidgets}>
            Choose what shows here
          </Button>
        }
        description="Every section is hidden. Choose which ones to show."
        id="dashboard-empty-state"
        title="Nothing to show yet"
      />
    ) : (
      <EmptyState
        action={
          <Button asChild size="sm">
            {accountsOpen ? (
              <Link to="/app/accounts">Add an account</Link>
            ) : (
              <Link to="/app/budget">Add your budget</Link>
            )}
          </Button>
        }
        description={
          accountsOpen
            ? "Add an account or your budget. Each section appears here once it has your figures."
            : "Add your budget. Each section appears here once it has your figures."
        }
        id="dashboard-empty-state"
        title="Nothing to show yet"
      />
    )}
  </div>
);
