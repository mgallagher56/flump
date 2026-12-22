import { DATES, DATES_PROBLEM } from "@flump/copy/budget";
import {
  budgetDatesProblem,
  MAX_BUDGET_AMOUNT_CHANGES,
  sortedAmountChanges,
} from "@flump/finance-engine";
import type { BudgetAmountChange, BudgetMonth } from "@flump/finance-engine";
import { Plus } from "@flump/icons/web";
import {
  Button,
  controlProps,
  CurrencyInput,
  Dialog,
  FormActions,
  FormField,
  Icon,
  InlineAlert,
} from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC, FormEvent } from "react";
import { BudgetMonthField } from "../BudgetMonthField/BudgetMonthField";
import { changesPart, datesForm } from "./BudgetDatesDialog.styles";

/** The dates as a line saves them: every part said, so a cleared one is cleared. */
export interface BudgetDatesValues {
  startMonth: BudgetMonth | null;
  endMonth: BudgetMonth | null;
  amountChanges: Array<BudgetAmountChange>;
}

export const NO_BUDGET_DATES: BudgetDatesValues = {
  startMonth: null,
  endMonth: null,
  amountChanges: [],
};

export interface BudgetDatesDialogProps {
  /** The entry's name, empty while a new entry has none. */
  entryName: string;
  initial: BudgetDatesValues;
  /** This month. */
  today: BudgetMonth;
  /** False on a line linked to a saved figure: its amount is changed where it is saved. */
  allowChanges: boolean;
  /** Saves the dates. Resolves `false` when that failed, and the form stays open. */
  onSave: (dates: BudgetDatesValues) => Promise<boolean>;
  onClose: () => void;
}

interface ChangeDraft {
  key: number;
  month: BudgetMonth | null;
  amount: number | null;
}

interface DatesErrors {
  end?: string;
  /** By the draft's key. */
  months: Map<number, string>;
  amounts: Map<number, string>;
}

const NO_ERRORS: DatesErrors = { months: new Map(), amounts: new Map() };

/** What stops the dates from being saved, each beside its own field, by the engine's one rule. */
function findErrors(
  startMonth: BudgetMonth | null,
  endMonth: BudgetMonth | null,
  drafts: ReadonlyArray<ChangeDraft>,
): DatesErrors {
  const errors: DatesErrors = { months: new Map(), amounts: new Map() };
  const rangeProblem = budgetDatesProblem({ startMonth, endMonth });
  if (rangeProblem) {
    errors.end = DATES_PROBLEM[rangeProblem];
  }
  // The range's own problem is said once, on the last month.
  const range = rangeProblem ? {} : { startMonth, endMonth };
  const seen: Array<BudgetAmountChange> = [];
  for (const { key, month, amount } of drafts) {
    if (amount === null) {
      errors.amounts.set(key, DATES_PROBLEM.amount);
    }
    if (month === null) {
      errors.months.set(key, DATES_PROBLEM.month);
      continue;
    }
    seen.push({ month, amount: amount ?? 0 });
    const problem = budgetDatesProblem({ ...range, amountChanges: seen });
    if (problem) {
      errors.months.set(key, DATES_PROBLEM[problem]);
      seen.pop();
    }
  }
  return errors;
}

/**
 * When a budget entry counts (budget lines with dates, 22 Dec 2026): the first and last month, and
 * new amounts from later months. Every part can be left empty. Mount it only while open, so the
 * form starts from `initial`.
 */
export const BudgetDatesDialog: FC<BudgetDatesDialogProps> = ({
  entryName,
  initial,
  today,
  allowChanges,
  onSave,
  onClose,
}) => {
  const slots = changesPart();
  const [startMonth, setStartMonth] = useState(initial.startMonth);
  const [endMonth, setEndMonth] = useState(initial.endMonth);
  const [drafts, setDrafts] = useState<Array<ChangeDraft>>(() =>
    initial.amountChanges.map((change, key) => ({ key, ...change })),
  );
  const nextKey = useRef(initial.amountChanges.length);
  const [errors, setErrors] = useState<DatesErrors>(NO_ERRORS);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  // The control to focus once it is on the page: a new change's month, or "Add a change" after one
  // is taken out, so focus never falls to the page (UX A3).
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    if (focusNext.current) {
      document.getElementById(focusNext.current)?.focus();
      focusNext.current = null;
    }
  }, [drafts]);

  const addChange = () => {
    const key = nextKey.current++;
    focusNext.current = `budget-dates-change-${key}-month`;
    setDrafts((prev) => [...prev, { key, month: null, amount: null }]);
  };

  const editChange = (key: number, update: Partial<ChangeDraft>) => {
    setErrors(NO_ERRORS);
    setDrafts((prev) => prev.map((draft) => (draft.key === key ? { ...draft, ...update } : draft)));
  };

  const removeChange = (key: number) => {
    setErrors(NO_ERRORS);
    focusNext.current = "budget-dates-add-change";
    setDrafts((prev) => prev.filter((draft) => draft.key !== key));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    // The dialog can open from inside the add row's form, and React passes a submit up through a
    // portal: without this, saving the dates would also add the entry.
    event.stopPropagation();
    if (saving) {
      return;
    }
    const found = findErrors(startMonth, endMonth, drafts);
    setErrors(found);
    if (found.end || found.months.size > 0 || found.amounts.size > 0) {
      return;
    }
    setSaving(true);
    setFailed(false);
    const saved = await onSave({
      startMonth,
      endMonth,
      amountChanges: sortedAmountChanges(
        drafts.flatMap(({ month, amount }) =>
          month !== null && amount !== null ? [{ month, amount }] : [],
        ),
      ),
    });
    setSaving(false);
    if (saved) {
      onClose();
    } else {
      setFailed(true);
    }
  };

  return (
    <Dialog
      description={DATES.description}
      id="budget-dates-dialog"
      open
      title={DATES.title(entryName)}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <form className={datesForm()} noValidate onSubmit={(event) => void submit(event)}>
        <BudgetMonthField
          emptyLabel={DATES.noMonth}
          hint={DATES.startsHint}
          id="budget-dates-start"
          label={DATES.starts}
          today={today}
          value={startMonth}
          onChange={(month) => {
            setErrors(NO_ERRORS);
            setStartMonth(month);
          }}
        />
        <BudgetMonthField
          emptyLabel={DATES.noMonth}
          error={errors.end}
          hint={DATES.endsHint}
          id="budget-dates-end"
          label={DATES.ends}
          today={today}
          value={endMonth}
          onChange={(month) => {
            setErrors(NO_ERRORS);
            setEndMonth(month);
          }}
        />
        <div className={slots.root}>
          <h3 className={slots.heading} id="budget-dates-changes-heading">
            {DATES.changes}
          </h3>
          {allowChanges ? (
            <>
              {drafts.length > 0 ? (
                <ul aria-labelledby="budget-dates-changes-heading" className={slots.list}>
                  {drafts.map(({ key, month, amount }) => (
                    <li className={slots.item} key={key}>
                      <BudgetMonthField
                        emptyLabel={DATES.chooseMonth}
                        error={errors.months.get(key)}
                        id={`budget-dates-change-${key}`}
                        label={DATES.from}
                        today={today}
                        value={month}
                        onChange={(next) => editChange(key, { month: next })}
                      />
                      <FormField
                        error={errors.amounts.get(key)}
                        id={`budget-dates-amount-${key}`}
                        label={DATES.newAmount}
                      >
                        {(field) => (
                          <CurrencyInput
                            {...controlProps(field)}
                            value={amount}
                            onValueChange={(next) => editChange(key, { amount: next })}
                          />
                        )}
                      </FormField>
                      <div className={slots.foot}>
                        <Button
                          data-testid={`budget-dates-remove-change-${key}`}
                          id={`budget-dates-remove-change-${key}`}
                          size="sm"
                          type="button"
                          variant="ghost"
                          onClick={() => removeChange(key)}
                        >
                          {DATES.removeChange}
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className={slots.foot}>
                <Button
                  data-testid="budget-dates-add-change"
                  disabled={drafts.length >= MAX_BUDGET_AMOUNT_CHANGES}
                  id="budget-dates-add-change"
                  size="sm"
                  type="button"
                  variant="outline"
                  onClick={addChange}
                >
                  <Icon icon={Plus} size="sm" stamp="small" />
                  {DATES.addChange}
                </Button>
              </div>
            </>
          ) : (
            <p className={slots.note}>{DATES.linkedAmount}</p>
          )}
        </div>
        {failed ? <InlineAlert tone="danger">{DATES.saveFailed}</InlineAlert> : null}
        <FormActions>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button id="budget-dates-save" pending={saving} type="submit">
            {DATES.save}
          </Button>
        </FormActions>
      </form>
    </Dialog>
  );
};
