import type { AccountGoalDto } from "@flump/api-contract";
import {
  GOALS,
  legacyGoalLine,
  legacyProgressLine,
  legacyReachedLine,
} from "@flump/copy/savingsGoals";
import { Button, InlineAlert } from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import type { FetcherOutcomeStatus } from "~/features/feedback/hooks/useFetcherOutcome";
import { GoalForm } from "~/features/savings/components/GoalForm/GoalForm";
import type { GoalFormValues } from "~/features/savings/components/GoalForm/GoalForm";
import { useSaidNotSaved } from "~/hooks/useExample";
import {
  goalActionsRow,
  goalLabelText,
  goalPrimaryLine,
  goalSecondaryLine,
  goalSectionRoot,
} from "./AccountGoalSection.styles";

export interface AccountGoalSectionProps {
  /** Current saved balance shown on the account page (debts positive). */
  currentBalance: number;
  isLiability: boolean;
  /** Earliest recorded balance in the same display sign (debts positive), for progress wording. */
  earliestRecord?: { value: number; month: number; year: number } | null;
  goals: ReadonlyArray<AccountGoalDto>;
  onSave: (goal: AccountGoalDto, values: GoalFormValues) => void;
  onRemove: (goal: AccountGoalDto) => void;
  status: FetcherOutcomeStatus;
  error?: string | null;
  onOpen?: () => void;
}

/**
 * Goals saved earlier on an account that no longer takes new ones: a current account, a pension or
 * a debt (owner, 10 Dec 2026: new goals go on savings and investment accounts only). Each stays
 * visible and can be changed or removed, so nothing saved is lost.
 * - Never suggests a goal, amount, or date (R2, R4, O13).
 * - Accepts any size without comment and lets a goal be changed or removed without guilt (N4, N5).
 * - Changes nothing on screen for a passed date or unreached goal (N3).
 */
export const AccountGoalSection: FC<AccountGoalSectionProps> = ({
  currentBalance,
  isLiability,
  earliestRecord,
  goals,
  onSave,
  onRemove,
  status,
  error,
  onOpen,
}) => {
  const saidNotSaved = useSaidNotSaved();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState<"change" | "remove" | null>(null);
  const pending = status === "pending";

  useEffect(() => {
    if (status === "succeeded" && lastAction) {
      setEditingId(null);
      setStatusNote(lastAction === "change" ? GOALS.changed : GOALS.removed);
      setLastAction(null);
    }
  }, [status, lastAction]);

  // After a save the form is gone, so focus moves to the line that says what happened (A3).
  const statusRef = useRef<HTMLOutputElement>(null);
  useEffect(() => {
    if (statusNote) {
      statusRef.current?.focus();
    }
  }, [statusNote]);

  if (goals.length === 0 && !statusNote) {
    return null;
  }
  const progressLine = legacyProgressLine(currentBalance, earliestRecord ?? null, isLiability);

  return (
    <section
      aria-label={GOALS.accountGoalsLabel}
      className={goalSectionRoot()}
      id="account-goal-section"
    >
      {goals.map((goal) => {
        const reachedLine = legacyReachedLine(goal, currentBalance, isLiability);
        return editingId === goal.id ? (
          <GoalForm
            error={error}
            initial={{
              accountId: goal.accountId,
              label: goal.label,
              targetAmount: goal.targetAmount,
              targetDate: goal.targetDate,
            }}
            key={goal.id}
            mode="change"
            onCancel={() => {
              onOpen?.();
              setEditingId(null);
            }}
            onSave={(values) => {
              setLastAction("change");
              onSave(goal, values);
            }}
            pending={pending}
          />
        ) : (
          <div key={goal.id}>
            {goal.label ? <p className={goalLabelText()}>{goal.label}</p> : null}
            <p className={goalPrimaryLine()} id={`account-goal-summary-${goal.id}`}>
              {legacyGoalLine(goal, isLiability)}
            </p>
            {reachedLine !== null ? (
              <p className={goalSecondaryLine()} id={`account-goal-reached-${goal.id}`}>
                {reachedLine}
              </p>
            ) : null}
            <div className={goalActionsRow()}>
              <Button
                disabled={pending}
                onClick={() => {
                  if (saidNotSaved()) {
                    return;
                  }
                  onOpen?.();
                  setStatusNote(null);
                  setEditingId(goal.id);
                }}
                size="sm"
                type="button"
                variant="outline"
              >
                {GOALS.changeGoal}
              </Button>
              <Button
                disabled={pending}
                onClick={() => {
                  setStatusNote(null);
                  setLastAction("remove");
                  onRemove(goal);
                }}
                size="sm"
                type="button"
                variant="ghost"
              >
                {GOALS.removeGoal}
              </Button>
            </div>
          </div>
        );
      })}
      {progressLine && goals.length > 0 ? (
        <p className={goalSecondaryLine()} id="account-goal-progress">
          {progressLine}
        </p>
      ) : null}
      {statusNote ? (
        <output
          className={goalSecondaryLine()}
          id="account-goal-status"
          ref={statusRef}
          tabIndex={-1}
        >
          {statusNote}
        </output>
      ) : null}
      {error && editingId === null ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
    </section>
  );
};
