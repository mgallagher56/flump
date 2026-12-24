import { HOME_NO_CARDS, HOME_SECTIONS } from "@flump/copy/homeCards";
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
            {HOME_SECTIONS.choose}
          </Button>
        }
        description={HOME_NO_CARDS.hidden}
        id="dashboard-empty-state"
        title={HOME_NO_CARDS.title}
      />
    ) : (
      <EmptyState
        action={
          <Button asChild size="sm">
            {accountsOpen ? (
              <Link to="/app/accounts">{HOME_NO_CARDS.addAccount}</Link>
            ) : (
              <Link to="/app/budget">{HOME_NO_CARDS.addBudget}</Link>
            )}
          </Button>
        }
        description={accountsOpen ? HOME_NO_CARDS.setup : HOME_NO_CARDS.setupAccountsClosed}
        id="dashboard-empty-state"
        title={HOME_NO_CARDS.title}
      />
    )}
  </div>
);
