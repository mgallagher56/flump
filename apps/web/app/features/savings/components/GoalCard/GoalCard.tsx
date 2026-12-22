import { changeGoalLabel, GOALS, removeGoalLabel } from "@flump/copy/savingsGoals";
import {
  goalDateText,
  goalProgressText,
  goalSpentAtReachText,
  goalSpentTodayText,
  goalTimeText,
  goalTitle,
} from "@flump/finance-engine";
import type { GoalPounds, SavingsGoalView } from "@flump/finance-engine";
import { Button, ProgressBar } from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";
import {
  goalActions,
  goalCard,
  goalHeader,
  goalLine,
  goalLines,
  goalMeta,
  goalName,
} from "./GoalCard.styles";

export interface GoalCardProps {
  view: SavingsGoalView;
  /** Formats whole pounds, hiding them where the person chose to. */
  pounds: GoalPounds;
  /** Names the account under the goal, with a link to it (the Savings page). */
  showAccount?: boolean;
  pending?: boolean;
  onChange: () => void;
  onRemove: () => void;
}

/**
 * One savings goal (owner, 10 Dec 2026): how much is saved, an estimate of how long the rest could
 * take and what spending it would leave. Facts only: no nudge, and nothing changes for a passed
 * date or a goal not yet reached (E35 N3).
 */
export const GoalCard: FC<GoalCardProps> = ({
  view,
  pounds,
  showAccount = false,
  pending = false,
  onChange,
  onRemove,
}) => {
  const title = goalTitle(view);
  const progress = goalProgressText(view, pounds);
  const lines = [
    goalTimeText(view),
    goalDateText(view),
    goalSpentTodayText(view, pounds),
    goalSpentAtReachText(view, pounds),
  ].filter((line): line is string => line !== null);

  return (
    <li className={goalCard()}>
      {showAccount ? (
        <Link className={goalMeta()} to={`/app/accounts/${view.accountId}`}>
          {view.accountName}
        </Link>
      ) : null}
      {progress !== null && view.percent !== null ? (
        // The bar carries the goal's name as its label, so each bar in a list is named apart.
        <ProgressBar
          label={title}
          max={100}
          size="sm"
          value={view.percent}
          valueDisplay={progress}
        />
      ) : (
        <div className={goalHeader()}>
          <span className={goalName()}>{title}</span>
          {progress !== null ? <span className={goalLine()}>{progress}</span> : null}
        </div>
      )}
      <div className={goalLines()}>
        {lines.map((line) => (
          <p className={goalLine()} key={line}>
            {line}
          </p>
        ))}
      </div>
      <div className={goalActions()}>
        <Button
          aria-label={changeGoalLabel(title)}
          disabled={pending}
          onClick={onChange}
          size="sm"
          type="button"
          variant="outline"
        >
          {GOALS.change}
        </Button>
        <Button
          aria-label={removeGoalLabel(title)}
          disabled={pending}
          onClick={onRemove}
          size="sm"
          type="button"
          variant="ghost"
        >
          {GOALS.remove}
        </Button>
      </div>
    </li>
  );
};
