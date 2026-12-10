import type { AccountGoalDto } from "@flump/api-contract";
import { Button, InlineAlert } from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import type { FetcherOutcomeStatus } from "~/features/feedback/hooks/useFetcherOutcome";
import { GoalForm } from "~/features/savings/components/GoalForm/GoalForm";
import type { GoalFormValues } from "~/features/savings/components/GoalForm/GoalForm";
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

const wholeGbp = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const monthYearFormatter = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const monthOnlyFormatter = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  timeZone: "UTC",
});

function formatGoalMonthYear(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  return monthYearFormatter.format(parsed);
}

function formatMonthOnly(month: number, year: number): string {
  const parsed = new Date(Date.UTC(year, month - 1, 1));
  return monthOnlyFormatter.format(parsed);
}

function formatGoalSummaryLine(goal: AccountGoalDto, isLiability: boolean): string {
  const datePart = goal.targetDate ? ` by ${formatGoalMonthYear(goal.targetDate)}` : "";
  if (goal.targetAmount !== null) {
    const amount = wholeGbp.format(Math.round(goal.targetAmount));
    return isLiability
      ? `Goal: ${amount} owed${datePart}.`
      : `Goal: ${amount} in this account${datePart}.`;
  }
  if (goal.targetDate) {
    return `Goal: by ${formatGoalMonthYear(goal.targetDate)}.`;
  }
  return goal.label ? `Goal: ${goal.label}.` : "Goal set.";
}

function formatGoalProgressLine(
  currentBalance: number,
  earliestRecord: { value: number; month: number; year: number } | null | undefined,
  isLiability: boolean,
): string | null {
  if (!earliestRecord) {
    return null;
  }
  const delta = Math.round(currentBalance - earliestRecord.value);
  if (delta === 0) {
    return null;
  }
  const since = formatMonthOnly(earliestRecord.month, earliestRecord.year);
  if (isLiability && delta < 0) {
    return `${wholeGbp.format(Math.abs(delta))} paid off since ${since}.`;
  }
  const absFormatted = wholeGbp.format(Math.abs(delta));
  const signed = delta > 0 ? `+${absFormatted}` : `−${absFormatted}`;
  return `Balance changed by ${signed} since ${since}.`;
}

function isGoalReached(
  goal: AccountGoalDto,
  currentBalance: number,
  isLiability: boolean,
): boolean {
  if (goal.targetAmount === null) {
    return false;
  }
  return isLiability ? currentBalance <= goal.targetAmount : currentBalance >= goal.targetAmount;
}

function formatGoalReachedLine(goal: AccountGoalDto, currentBalance: number): string {
  const balance = wholeGbp.format(Math.round(currentBalance));
  if (goal.targetDate) {
    return `Balance ${balance}. You set this goal for ${formatGoalMonthYear(goal.targetDate)}.`;
  }
  return `Balance ${balance}. You set this goal.`;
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
  const [editingId, setEditingId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState<"change" | "remove" | null>(null);
  const pending = status === "pending";

  useEffect(() => {
    if (status === "succeeded" && lastAction) {
      setEditingId(null);
      setStatusNote(lastAction === "change" ? "Goal changed." : "Goal removed.");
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
  const progressLine = formatGoalProgressLine(currentBalance, earliestRecord, isLiability);

  return (
    <section aria-label="Account goals" className={goalSectionRoot()} id="account-goal-section">
      {goals.map((goal) =>
        editingId === goal.id ? (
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
              {formatGoalSummaryLine(goal, isLiability)}
            </p>
            {isGoalReached(goal, currentBalance, isLiability) ? (
              <p className={goalSecondaryLine()} id={`account-goal-reached-${goal.id}`}>
                {formatGoalReachedLine(goal, currentBalance)}
              </p>
            ) : null}
            <div className={goalActionsRow()}>
              <Button
                disabled={pending}
                onClick={() => {
                  onOpen?.();
                  setStatusNote(null);
                  setEditingId(goal.id);
                }}
                size="sm"
                type="button"
                variant="outline"
              >
                Change goal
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
                Remove goal
              </Button>
            </div>
          </div>
        ),
      )}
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
