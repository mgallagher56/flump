import { budgetDatesText, DATES } from "@flump/copy/budget";
import { DUE_MONTHS, ONE_OFF } from "@flump/copy/budgetBills";
import { PAYMENT_DAY, paymentDayOptions } from "@flump/copy/budgetPayments";
import { NO_BUDGET_DATES, oneOffDraftFor, takesBudgetPaymentDay } from "@flump/finance-engine";
import type { BudgetMonth } from "@flump/finance-engine";
import { Button, Select } from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import type { BudgetEntry } from "~/types/budget";
import { BudgetDatesDialog } from "../BudgetDatesDialog/BudgetDatesDialog";
import { BudgetDueMonthsDialog } from "../BudgetDueMonthsDialog/BudgetDueMonthsDialog";
import { BudgetOneOffDialog } from "../BudgetOneOffDialog/BudgetOneOffDialog";
import { entryDates, paymentDayField } from "./EntryDates.styles";

export type EntryWhen = Partial<
  Pick<
    BudgetEntry,
    | "amount"
    | "frequency"
    | "startMonth"
    | "endMonth"
    | "amountChanges"
    | "dueMonths"
    | "oneOff"
    | "paymentDay"
  >
>;

export interface EntryDatesProps {
  /** Prefix for the control ids and test ids, unique on the page. */
  idPrefix: string;
  /** The entry as saved, never a page row: those hold this month's amount and no changes. */
  entry: Pick<BudgetEntry, "name" | "frequency"> &
    Partial<Pick<BudgetEntry, "isIncome" | "ownership" | "sharePercent">> &
    Omit<EntryWhen, "amount"> & { amount?: number | null };
  month: BudgetMonth;
  /**
   * Whether the person can set dates (the `budgetDates` area). Off, dates already saved still
   * count, so they are still said and can be removed.
   */
  canSetDates: boolean;
  canSetBills?: boolean;
  /** True on a line that reads a saved figure: it holds a first and last month only. */
  linked?: boolean;
  /** Saves the change. Left out on a line Flump adds itself, which has nothing saved to change. */
  onSave?: (when: EntryWhen) => Promise<boolean>;
  onSaveDay?: (paymentDay: number | null) => Promise<boolean>;
  settingDays?: boolean;
}

type Part = "dates" | "months" | "once";

interface PartAction {
  part: Part;
  label: string;
  clears?: { when: EntryWhen; done: string };
}

export const EntryDates: FC<EntryDatesProps> = ({
  idPrefix,
  entry,
  month,
  canSetDates,
  canSetBills = false,
  linked = false,
  onSave,
  onSaveDay,
  settingDays = true,
}) => {
  const [open, setOpen] = useState<Part | null>(null);
  const [removing, setRemoving] = useState<Part | null>(null);
  // Said in place of the button that has gone, and focused, so focus never falls to the page.
  const [removed, setRemoved] = useState<string | null>(null);
  const removedRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (removed) {
      removedRef.current?.focus();
    }
  }, [removed]);
  const [chosen, setChosen] = useState<{ day: number | null }>();
  const saving = useRef<{ day: number | null; done: Promise<void> } | null>(null);
  const sendWaitingDay = useRef<() => void>(undefined);
  const paymentDay = chosen ? chosen.day : (entry.paymentDay ?? null);
  useEffect(() => {
    if (!chosen || !onSaveDay) {
      return;
    }
    const { day } = chosen;
    const send = () => onSaveDay(day).catch(() => false);
    saving.current ??= {
      day,
      done: send().then(() => {
        saving.current = null;
        setChosen((latest) => (latest && latest.day !== day ? { ...latest } : undefined));
      }),
    };
    const { day: sent, done } = saving.current;
    sendWaitingDay.current = () => {
      if (saving.current && sent !== day) {
        void done.then(send);
      }
    };
  }, [chosen, onSaveDay]);
  useEffect(() => () => sendWaitingDay.current?.(), []);
  const showsShorterMonth = paymentDay !== null && paymentDay > 28;
  const takesDay = settingDays && onSaveDay !== undefined && takesBudgetPaymentDay(entry);
  const madeFromSavedFigure = !onSave;
  const text = budgetDatesText(
    { ...entry, madeFromSavedFigure, ...(takesDay && { paymentDay: null }) },
    month,
  );
  const hasDates = Boolean(
    budgetDatesText(
      { ...entry, dueMonths: [], oneOff: false, paymentDay: null, madeFromSavedFigure },
      month,
    ),
  );
  const hasMonths = (entry.dueMonths ?? []).length > 0;

  const actions: Array<PartAction> = [];
  if (onSave && entry.oneOff) {
    if (canSetBills) {
      actions.push({ part: "once", label: ONE_OFF.change });
    }
  } else if (onSave) {
    if (entry.frequency === "annual" && !linked && canSetBills) {
      actions.push({ part: "months", label: hasMonths ? DUE_MONTHS.change : DUE_MONTHS.add });
    } else if (hasMonths) {
      actions.push({
        part: "months",
        label: DUE_MONTHS.remove,
        clears: { when: { dueMonths: [] }, done: DUE_MONTHS.removed },
      });
    }
    if (canSetDates) {
      actions.push({ part: "dates", label: hasDates ? DATES.change : DATES.add });
    } else if (hasDates) {
      actions.push({
        part: "dates",
        label: DATES.remove,
        clears: { when: NO_BUDGET_DATES, done: DATES.removed },
      });
    }
  }
  if (!text && actions.length === 0 && !removed && !takesDay) {
    return null;
  }

  const press = async ({ part, clears }: PartAction) => {
    if (!clears) {
      setOpen(part);
      return;
    }
    if (!onSave || removing) {
      return;
    }
    setRemoving(part);
    const done = await onSave(clears.when);
    setRemoving(null);
    setRemoved(done ? clears.done : null);
  };
  const close = () => setOpen(null);

  return (
    <div className={entryDates()} data-testid={`${idPrefix}-dates`} id={`${idPrefix}-dates`}>
      {takesDay ? (
        <>
          <Select
            aria-describedby={showsShorterMonth ? `${idPrefix}-payment-day-hint` : undefined}
            aria-label={entry.name ? `${PAYMENT_DAY.label}, ${entry.name}` : PAYMENT_DAY.label}
            className={paymentDayField()}
            data-testid={`${idPrefix}-payment-day`}
            id={`${idPrefix}-payment-day`}
            options={paymentDayOptions(paymentDay)}
            size="sm"
            value={paymentDay ?? ""}
            onChange={(event) => {
              const { value } = event.target;
              setChosen({ day: value === "" ? null : Number(value) });
            }}
          />
          {showsShorterMonth ? (
            <span id={`${idPrefix}-payment-day-hint`}>{PAYMENT_DAY.shorterMonth}</span>
          ) : null}
        </>
      ) : null}
      {text ? <span>{text}</span> : null}
      {removed ? (
        <span ref={removedRef} tabIndex={-1}>
          {removed}
        </span>
      ) : null}
      {actions.map((action) => (
        <Button
          key={action.part}
          aria-label={entry.name ? `${action.label}, ${entry.name}` : action.label}
          data-testid={`${idPrefix}-${action.part}-btn`}
          id={`${idPrefix}-${action.part}-btn`}
          pending={removing === action.part}
          size="sm"
          type="button"
          variant="link"
          onClick={() => void press(action)}
        >
          {action.label}
        </Button>
      ))}
      {open === "dates" && onSave ? (
        <BudgetDatesDialog
          allowChanges={!linked}
          entryName={entry.name}
          initial={{
            startMonth: entry.startMonth ?? null,
            endMonth: entry.endMonth ?? null,
            amountChanges: entry.amountChanges ?? [],
          }}
          today={month}
          onClose={close}
          onSave={onSave}
        />
      ) : null}
      {open === "months" && onSave ? (
        <BudgetDueMonthsDialog
          entryName={entry.name}
          initial={entry.dueMonths ?? []}
          onClose={close}
          onSave={(dueMonths) => onSave({ dueMonths })}
        />
      ) : null}
      {open === "once" && onSave ? (
        <BudgetOneOffDialog
          entryName={entry.name}
          initial={oneOffDraftFor(entry, entry.amount ?? null, month)}
          isIncome={entry.isIncome ?? false}
          share={entry}
          today={month}
          onClose={close}
          onSave={onSave}
        />
      ) : null}
    </div>
  );
};
