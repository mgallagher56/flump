import type { AccountGoalDto } from "@flump/api-contract";
import { payoffGoalLines, payoffGoalMonthLabel } from "@flump/finance-engine";
import type { PayoffGoalMonth, PayoffGoalOutcome, PayoffGoalPounds } from "@flump/finance-engine";
import { CalendarCheck } from "@flump/icons/web";
import { Button, controlProps, FormField, InlineAlert, PageSection, Select } from "@repo/ui";
import { useEffect, useId, useRef, useState } from "react";
import type { FC, FormEvent } from "react";
import type { FetcherOutcomeStatus } from "~/features/feedback/hooks/useFetcherOutcome";
import { useSaidNotSaved } from "~/hooks/useExample";
import {
  payoffActions,
  payoffFields,
  payoffForm,
  payoffLine,
  payoffNote,
  payoffStatus,
  payoffTitle,
} from "./PayoffGoal.styles";

/** The furthest year offered: 40 years on covers a new mortgage's term. */
const YEARS_AHEAD = 40;

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export interface PayoffGoalProps {
  /** The debt's paid-off-by goal, or null when none is set. */
  goal: AccountGoalDto | null;
  /** The engine's working (`selectPayoffGoal`), or null without a goal. */
  outcome: PayoffGoalOutcome | null;
  /** This month (UK): the form offers later months only. */
  today: PayoffGoalMonth;
  /** Formats whole pounds, hiding them where the person chose to. */
  pounds: PayoffGoalPounds;
  /** A fact said under the figures, the same for every account of the type (a mortgage's). */
  note?: string | null;
  status: FetcherOutcomeStatus;
  error?: string | null;
  /** Saves a new goal for the month, as 'YYYY-MM-01'. */
  onSet: (targetDate: string) => void;
  onChange: (goal: AccountGoalDto, targetDate: string) => void;
  onRemove: (goal: AccountGoalDto) => void;
  /** Clears an earlier save's message when the form opens. */
  onOpen?: () => void;
}

const isoMonth = (month: PayoffGoalMonth): string =>
  `${month.year}-${String(month.month).padStart(2, "0")}-01`;

/**
 * "Paid off by" (owner, 18 Dec 2026): a month the person picks to have a card, loan or mortgage
 * cleared, and the monthly payment that would take, against the payment saved now. Figures only:
 * nothing here changes the payment (advice boundary R5), and a far or near month reads the same.
 */
export const PayoffGoal: FC<PayoffGoalProps> = ({
  goal,
  outcome,
  today,
  pounds,
  note,
  status,
  error,
  onSet,
  onChange,
  onRemove,
  onOpen,
}) => {
  const [formOpen, setFormOpen] = useState(false);
  const [lastAction, setLastAction] = useState<"set" | "change" | "remove" | null>(null);
  const pending = status === "pending";
  // A save that went through closes the form and says so, read from the outcome.
  const done = status === "succeeded" ? lastAction : null;
  const editing = done ? false : formOpen;
  const statusNote =
    done === "remove"
      ? "Month removed."
      : done === "change"
        ? "Month changed."
        : done
          ? "Month saved."
          : null;

  const statusRef = useRef<HTMLOutputElement>(null);
  useEffect(() => {
    if (statusNote) {
      statusRef.current?.focus();
    }
  }, [statusNote]);

  const saidNotSaved = useSaidNotSaved();
  const open = () => {
    if (saidNotSaved()) {
      return;
    }
    onOpen?.();
    setLastAction(null);
    setFormOpen(true);
  };
  const close = () => {
    onOpen?.();
    setFormOpen(false);
  };

  return (
    <PageSection
      action={
        goal === null && !editing ? (
          <Button onClick={open} size="sm" variant="outline">
            Set a month
          </Button>
        ) : undefined
      }
      description={
        goal === null
          ? "Pick a month to see the monthly payment it takes to clear this."
          : undefined
      }
      domain="debt"
      headingId="payoff-goal-heading"
      icon={CalendarCheck}
      id="payoff-goal"
      title="Paid off by"
    >
      {editing ? (
        <PayoffMonthForm
          error={error}
          initial={goal?.targetDate ?? null}
          onCancel={close}
          onSave={(targetDate) => {
            if (goal) {
              setLastAction("change");
              onChange(goal, targetDate);
            } else {
              setLastAction("set");
              onSet(targetDate);
            }
          }}
          pending={pending}
          today={today}
        />
      ) : null}

      {goal && outcome && !editing ? (
        <div>
          <p className={payoffTitle()} id="payoff-goal-title">
            {payoffGoalMonthLabel(goal.targetDate)}
          </p>
          {payoffGoalLines(outcome, goal.targetDate, pounds).map((line) => (
            <p className={payoffLine()} key={line}>
              {line}
            </p>
          ))}
          {note && outcome.status === "plan" ? <p className={payoffNote()}>{note}</p> : null}
          <div className={payoffActions()}>
            <Button disabled={pending} onClick={open} size="sm" type="button" variant="outline">
              Change month
            </Button>
            <Button
              disabled={pending}
              onClick={() => {
                setFormOpen(false);
                setLastAction("remove");
                onRemove(goal);
              }}
              size="sm"
              type="button"
              variant="ghost"
            >
              Remove
            </Button>
          </div>
        </div>
      ) : null}

      {statusNote ? (
        <output className={payoffStatus()} id="payoff-goal-status" ref={statusRef} tabIndex={-1}>
          {statusNote}
        </output>
      ) : null}
      {error && !editing ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
    </PageSection>
  );
};

interface PayoffMonthFormProps {
  initial: string | null;
  today: PayoffGoalMonth;
  pending: boolean;
  error?: string | null;
  onSave: (targetDate: string) => void;
  onCancel: () => void;
}

/** A month and a year, each a list, so every browser offers the same picker. */
const PayoffMonthForm: FC<PayoffMonthFormProps> = ({
  initial,
  today,
  pending,
  error,
  onSave,
  onCancel,
}) => {
  const match = initial ? /^(\d{4})-(\d{2})/.exec(initial) : null;
  const [month, setMonth] = useState(match ? String(Number(match[2])) : "");
  const [year, setYear] = useState(match ? match[1] : "");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const ids = { month: useId(), year: useId() };

  // From this year, or from a saved month's earlier year so changing a passed month starts on it.
  const firstYear = Math.min(today.year, match ? Number(match[1]) : today.year);
  const years = Array.from({ length: today.year + YEARS_AHEAD - firstYear + 1 }, (_, i) =>
    String(firstYear + i),
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const picked = { month: Number(month), year: Number(year) };
    if (!month || !year) {
      setFieldError("Choose a month and a year.");
      return;
    }
    if (picked.year * 12 + picked.month <= today.year * 12 + today.month) {
      setFieldError("Choose a month after this one.");
      return;
    }
    onSave(isoMonth(picked));
  };

  return (
    <form aria-label="Paid off by" className={payoffForm()} noValidate onSubmit={handleSubmit}>
      <div className={payoffFields()}>
        <FormField error={fieldError ?? undefined} id={ids.month} label="Month">
          {(fp) => (
            <Select
              {...controlProps(fp)}
              onChange={(e) => {
                setMonth(e.target.value);
                setFieldError(null);
              }}
              options={MONTHS.map((name, i) => ({ value: String(i + 1), label: name }))}
              placeholder="Choose a month"
              value={month}
            />
          )}
        </FormField>
        <FormField id={ids.year} label="Year">
          {(fp) => (
            <Select
              {...controlProps(fp)}
              onChange={(e) => {
                setYear(e.target.value);
                setFieldError(null);
              }}
              options={years.map((y) => ({ value: y, label: y }))}
              placeholder="Choose a year"
              value={year}
            />
          )}
        </FormField>
      </div>
      {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
      <div className={payoffActions()}>
        <Button disabled={pending} size="sm" type="submit">
          {pending ? "Saving…" : "Save month"}
        </Button>
        <Button disabled={pending} onClick={onCancel} size="sm" type="button" variant="ghost">
          Cancel
        </Button>
      </div>
    </form>
  );
};
