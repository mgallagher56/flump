import { PAID_FROM, PAY_HISTORY_FORM, PAY_MONTH_PROBLEMS } from "@flump/copy/payHistory";
import { pastMonthYears, payMonthProblem, pickPastMonth } from "@flump/finance-engine";
import type { SavedPayChange } from "@flump/finance-engine";
import { Button, InlineAlert } from "@repo/ui";
import { useRef, useState } from "react";
import type { FC } from "react";
import { MonthYearField } from "~/components/forms/MonthYearField/MonthYearField";
import { changePay, PayHistoryMovedOnError } from "~/services/payHistory";
import { noteActions, noteBox, noteMonth, noteText, noteTitle } from "./PaidFromNote.styles";

export interface PaidFromNoteProps {
  /** The pay history straight after the pay was saved, oldest first. */
  entries: ReadonlyArray<SavedPayChange>;
  /** Whether that save added the row for the pay held now: only then can it join the one before. */
  added: boolean;
  /** "YYYY-MM". */
  thisMonth: string;
  /** The history had changed elsewhere, so what is asked here is out of date. */
  onMovedOn: () => void;
}

type Answer = "month" | "mistake";

/**
 * Asked once pay has been saved, since a field on this page saves as it is left: when the new pay
 * began, or that it only put right a mistake. Left alone, the pay counts from this month.
 */
export const PaidFromNote: FC<PaidFromNoteProps> = ({ entries, added, thisMonth, onMovedOn }) => {
  const current = entries.find((entry) => entry.current);
  const [month, setMonth] = useState<string | null>(current?.startMonth ?? null);
  const [saving, setSaving] = useState<Answer | null>(null);
  const [answered, setAnswered] = useState<Answer | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const status = useRef<HTMLOutputElement>(null);
  if (!current) {
    return null;
  }
  const canBeMistake = added && entries.length > 1;
  const problem = payMonthProblem(month, {
    rows: entries,
    id: current.id,
    current: true,
    thisMonth,
  });

  const answer = async (next: Answer) => {
    if (saving) {
      return;
    }
    if (next === "month" && (problem || month === null)) {
      setTried(true);
      return;
    }
    setSaving(next);
    setMessage(null);
    try {
      await changePay(
        current,
        next === "month" ? { startMonth: month ?? undefined } : { correction: true },
      );
      setAnswered(next);
      // The button pressed goes with the question, so focus moves to what came of it.
      status.current?.focus();
    } catch (error) {
      if (error instanceof PayHistoryMovedOnError) {
        onMovedOn();
        return;
      }
      setMessage(error instanceof Error ? error.message : PAY_HISTORY_FORM.saveFailed);
      setSaving(null);
    }
  };

  return (
    <>
      <output
        className={noteText()}
        data-testid="paid-from-status"
        id="paid-from-status"
        ref={status}
        tabIndex={-1}
      >
        {answered ? (answered === "month" ? PAID_FROM.monthSaved : PAID_FROM.putRight) : null}
      </output>
      {answered ? null : (
        <section
          aria-labelledby="paid-from-title"
          className={noteBox()}
          data-testid="paid-from"
          id="paid-from"
        >
          <h3 className={noteTitle()} id="paid-from-title">
            {PAID_FROM.title}
          </h3>
          <div className={noteMonth()}>
            <MonthYearField
              error={tried && problem ? PAY_MONTH_PROBLEMS[problem] : undefined}
              emptyLabel={PAY_HISTORY_FORM.chooseMonth}
              id="paid-from"
              label={PAY_HISTORY_FORM.paidFrom}
              pick={(next) => pickPastMonth(next, month, thisMonth)}
              value={month}
              years={pastMonthYears(thisMonth)}
              onChange={setMonth}
            />
          </div>
          {message ? <InlineAlert tone="danger">{message}</InlineAlert> : null}
          <div className={noteActions()}>
            <Button
              data-testid="paid-from-save"
              id="paid-from-save"
              pending={saving === "month"}
              size="sm"
              variant="secondary"
              onClick={() => void answer("month")}
            >
              {PAID_FROM.saveMonth}
            </Button>
            {canBeMistake ? (
              <Button
                aria-describedby="paid-from-mistake-hint"
                data-testid="paid-from-mistake"
                id="paid-from-mistake"
                pending={saving === "mistake"}
                size="sm"
                variant="ghost"
                onClick={() => void answer("mistake")}
              >
                {PAID_FROM.mistake}
              </Button>
            ) : null}
          </div>
          {canBeMistake ? (
            <p className={noteText()} id="paid-from-mistake-hint">
              {PAID_FROM.mistakeHint}
            </p>
          ) : null}
        </section>
      )}
    </>
  );
};
