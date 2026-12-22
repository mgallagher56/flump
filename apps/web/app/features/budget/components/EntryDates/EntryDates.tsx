import { budgetDatesText, DATES } from "@flump/copy/budget";
import type { BudgetMonth } from "@flump/finance-engine";
import { Button } from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import type { BudgetEntry } from "~/types/budget";
import { BudgetDatesDialog, NO_BUDGET_DATES } from "../BudgetDatesDialog/BudgetDatesDialog";
import type { BudgetDatesValues } from "../BudgetDatesDialog/BudgetDatesDialog";
import { entryDates } from "./EntryDates.styles";

export interface EntryDatesProps {
  /** Prefix for the control ids and test ids, unique on the page. */
  idPrefix: string;
  /** The entry as saved, never a page row: those hold this month's amount and no changes. */
  entry: Pick<BudgetEntry, "name" | "frequency" | "startMonth" | "endMonth" | "amountChanges">;
  /** This month. */
  month: BudgetMonth;
  /**
   * Whether the person can set dates (the `budgetDates` area). Off, dates already saved still
   * count, so they are still said and can be removed.
   */
  canSetDates: boolean;
  /** True on a line that reads a saved figure: it holds a first and last month only. */
  linked?: boolean;
  /** Saves the dates. Left out on a line Flump adds itself, which has nothing saved to change. */
  onSave?: (dates: BudgetDatesValues) => Promise<boolean>;
}

/** When an entry starts, ends and changes, in words, with the button that opens its dates. */
export const EntryDates: FC<EntryDatesProps> = ({
  idPrefix,
  entry,
  month,
  canSetDates,
  linked = false,
  onSave,
}) => {
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  // Said in place of the button that has gone, and focused, so focus never falls to the page.
  const [removed, setRemoved] = useState(false);
  const removedRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (removed) {
      removedRef.current?.focus();
    }
  }, [removed]);
  const text = budgetDatesText({ ...entry, madeFromSavedFigure: !onSave }, month);
  if (!text && !(canSetDates && onSave)) {
    return removed ? (
      <span className={entryDates()} ref={removedRef} tabIndex={-1}>
        {DATES.removed}
      </span>
    ) : null;
  }

  const remove = async () => {
    if (!onSave || removing) {
      return;
    }
    setRemoving(true);
    const done = await onSave(NO_BUDGET_DATES);
    setRemoving(false);
    setRemoved(done);
  };
  const label = canSetDates ? (text ? DATES.change : DATES.add) : DATES.remove;

  return (
    <div className={entryDates()} data-testid={`${idPrefix}-dates`} id={`${idPrefix}-dates`}>
      {text ? <span>{text}</span> : null}
      {onSave ? (
        <Button
          aria-label={entry.name ? `${label}, ${entry.name}` : label}
          data-testid={`${idPrefix}-dates-btn`}
          id={`${idPrefix}-dates-btn`}
          pending={removing}
          size="sm"
          type="button"
          variant="link"
          onClick={() => (canSetDates ? setOpen(true) : void remove())}
        >
          {label}
        </Button>
      ) : null}
      {open && onSave ? (
        <BudgetDatesDialog
          allowChanges={!linked}
          entryName={entry.name}
          initial={{
            startMonth: entry.startMonth ?? null,
            endMonth: entry.endMonth ?? null,
            amountChanges: entry.amountChanges ?? [],
          }}
          today={month}
          onClose={() => setOpen(false)}
          onSave={onSave}
        />
      ) : null}
    </div>
  );
};
