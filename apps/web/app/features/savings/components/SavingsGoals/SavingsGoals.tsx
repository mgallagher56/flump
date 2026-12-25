import type { AccountGoalDto } from "@flump/api-contract";
import { GOALS } from "@flump/copy/savingsGoals";
import { goalsSpentTodayText } from "@flump/finance-engine";
import type { GoalPounds, SavingsGoals as SavingsGoalsFigures } from "@flump/finance-engine";
import { CalendarCheck, Plus } from "@flump/icons/web";
import { Button, Icon, PageSection } from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import type { FetcherOutcomeStatus } from "~/features/feedback/hooks/useFetcherOutcome";
import { useSaidNotSaved } from "~/hooks/useExample";
import { GoalCard } from "../GoalCard/GoalCard";
import { GoalForm } from "../GoalForm/GoalForm";
import type { GoalFormValues } from "../GoalForm/GoalForm";
import { goalList, goalsSummary, statusLine } from "./SavingsGoals.styles";

export interface SavingsGoalsProps {
  /** The engine's goals, progress and spending (`selectSavingsGoals`). */
  figures: SavingsGoalsFigures;
  /** The saved goals, for the form's starting values and each goal's version. */
  records: ReadonlyArray<AccountGoalDto>;
  /** The accounts a new goal can go on; empty hides "Add a goal". */
  accounts: ReadonlyArray<{ id: string; name: string }>;
  /** Formats whole pounds, hiding them where the person chose to. */
  pounds: GoalPounds;
  /** The Savings page names each goal's account; the account page does not. */
  showAccount: boolean;
  status: FetcherOutcomeStatus;
  error?: string | null;
  onCreate: (values: GoalFormValues) => void;
  onUpdate: (goal: AccountGoalDto, values: GoalFormValues) => void;
  onRemove: (goal: AccountGoalDto) => void;
  /** Clears an earlier save's message when a form opens. */
  onOpen?: () => void;
}

type Editing = { kind: "create" } | { kind: "change"; goalId: string } | null;

/**
 * "Your goals" (owner, 10 Dec 2026): what someone is saving for, how far they have got, an
 * estimate of how long the rest could take and their savings with the goal spent. On the Savings
 * page and each savings account's page, from the same engine call.
 */
export const SavingsGoals: FC<SavingsGoalsProps> = ({
  figures,
  records,
  accounts,
  pounds,
  showAccount,
  status,
  error,
  onCreate,
  onUpdate,
  onRemove,
  onOpen,
}) => {
  const [openForm, setOpenForm] = useState<Editing>(null);
  const [lastAction, setLastAction] = useState<"create" | "change" | "remove" | null>(null);
  const pending = status === "pending";
  // A save that went through closes its form and says so, read from the outcome (no effect).
  const done = status === "succeeded" ? lastAction : null;
  const editing = done ? null : openForm;
  const statusNote =
    done === "change"
      ? GOALS.changed
      : done === "remove"
        ? GOALS.removed
        : done
          ? GOALS.saved
          : null;

  const saidNotSaved = useSaidNotSaved();
  const open = (next: Editing) => {
    if (saidNotSaved()) {
      return;
    }
    onOpen?.();
    setLastAction(null);
    setOpenForm(next);
  };
  const close = () => {
    onOpen?.();
    setOpenForm(null);
  };
  // After a save the form is gone, so focus moves to the line that says what happened (A3).
  const statusRef = useRef<HTMLOutputElement>(null);
  useEffect(() => {
    if (statusNote) {
      statusRef.current?.focus();
    }
  }, [statusNote]);

  const summary = goalsSpentTodayText(figures, pounds);
  const canAdd = accounts.length > 0;
  const firstAccount = accounts.length === 1 ? (accounts[0]?.id ?? "") : "";

  return (
    <PageSection
      action={
        canAdd && editing?.kind !== "create" ? (
          <Button onClick={() => open({ kind: "create" })} size="sm" variant="outline">
            <Icon icon={Plus} size="sm" />
            {GOALS.add}
          </Button>
        ) : undefined
      }
      description={figures.goals.length > 0 ? GOALS.description : GOALS.emptyDescription}
      domain="savings"
      headingId="savings-goals-heading"
      icon={CalendarCheck}
      id="savings-goals"
      title={GOALS.title}
    >
      {editing?.kind === "create" ? (
        <GoalForm
          accounts={accounts}
          error={error}
          initial={{ accountId: firstAccount, label: null, targetAmount: null, targetDate: null }}
          mode="create"
          onCancel={close}
          onSave={(values) => {
            setLastAction("create");
            onCreate(values);
          }}
          pending={pending}
        />
      ) : null}

      {figures.goals.length > 0 ? (
        <ul aria-label="Goals" className={goalList()}>
          {figures.goals.map((view) => {
            const record = records.find((r) => r.id === view.id);
            if (editing?.kind === "change" && editing.goalId === view.id && record) {
              return (
                <li key={view.id}>
                  <GoalForm
                    error={error}
                    initial={{
                      accountId: record.accountId,
                      label: record.label,
                      targetAmount: record.targetAmount,
                      targetDate: record.targetDate,
                    }}
                    mode="change"
                    onCancel={close}
                    onSave={(values) => {
                      setLastAction("change");
                      onUpdate(record, values);
                    }}
                    pending={pending}
                  />
                </li>
              );
            }
            return (
              <GoalCard
                key={view.id}
                onChange={() => open({ kind: "change", goalId: view.id })}
                onRemove={() => {
                  if (!record) {
                    return;
                  }
                  setOpenForm(null);
                  setLastAction("remove");
                  onRemove(record);
                }}
                pending={pending}
                pounds={pounds}
                showAccount={showAccount}
                view={view}
              />
            );
          })}
        </ul>
      ) : null}

      {summary !== null && figures.goals.length > 1 ? (
        <p className={goalsSummary()} id="goals-summary">
          {summary}
        </p>
      ) : null}

      {statusNote ? (
        <output className={statusLine()} ref={statusRef} tabIndex={-1}>
          {statusNote}
        </output>
      ) : null}
      {error && editing === null ? (
        <p className={statusLine()} role="alert">
          {error}
        </p>
      ) : null}
    </PageSection>
  );
};
