import { BUDGET_FREQUENCIES } from "@flump/api-contract";
import { perFrequency } from "@flump/copy/budget";
import { budgetAmountInMonth, budgetAmountUpdate } from "@flump/finance-engine";
import type { BudgetMonth } from "@flump/finance-engine";
import { Trash2 } from "@flump/icons/web";
import { Button, CurrencyInput, Icon, Money, Select, Switch } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import type { BudgetEntry } from "~/types/budget";
import { oneOf } from "~/utils/optionValue";
import {
  amountField,
  entryControls,
  entryName,
  entryRow,
  essentialSwitch,
  frequencySelect,
  linkedFigure,
  linkedSource,
} from "./WizardEntryRow.styles";

export interface WizardEntryRowProps {
  entry: BudgetEntry;
  /** The month the amount is for: a change of amount in force then is the one shown and edited. */
  month: BudgetMonth;
  onUpdate: (id: string, update: Partial<BudgetEntry>) => void;
  onDelete: (id: string) => void;
  deleting?: boolean;
  /**
   * Set on an entry linked to a saved fact (take-home, housing, or an account's monthly saving or
   * payment): its figure is read from there, so it shows that figure, or "Not set" when `value` is
   * null, never the stored £0, with where it comes from, and no amount field.
   */
  linked?: { value: number | null; source: string };
}

/** One editable entry in a wizard step: amount, frequency, essential switch and remove. */
export const WizardEntryRow: FC<WizardEntryRowProps> = ({
  entry,
  month,
  onUpdate,
  onDelete,
  deleting,
  linked,
}) => {
  // Keep what is typed (including an empty field); the entry itself always gets a number.
  const [draft, setDraft] = useState<number | null>(() => {
    const amount = Number(entry.amount);
    return budgetAmountInMonth(
      { amount: Number.isFinite(amount) ? amount : 0, amountChanges: entry.amountChanges },
      month,
    );
  });

  return (
    <div className={entryRow()} data-entry-id={entry.id}>
      <div>
        <p className={entryName()}>{entry.name}</p>
        {linked ? <p className={linkedSource()}>{linked.source}</p> : null}
        {!entry.isIncome && (
          // A switch, so it reads as an on and off choice (it was a small underlined word). Off is
          // flexible spending; the step says what each means (ESSENTIAL_SPENDING_HINT).
          <Switch
            aria-label={`Essential: ${entry.name}`}
            checked={entry.isEssential}
            className={essentialSwitch()}
            label="Essential"
            onChange={(e) => onUpdate(entry.id, { isEssential: e.target.checked })}
          />
        )}
      </div>
      {linked ? (
        <div className={entryControls()}>
          <span className={linkedFigure()}>
            <Money size="sm" value={linked.value} /> a month
          </span>
        </div>
      ) : (
        <div className={entryControls()}>
          <div className={amountField()}>
            <CurrencyInput
              aria-label={`Amount for ${entry.name}`}
              size="sm"
              value={draft}
              onValueChange={(value) => {
                setDraft(value);
                onUpdate(entry.id, budgetAmountUpdate(entry, month, value ?? 0));
              }}
            />
          </div>
          {entry.oneOff ? (
            <span className={linkedFigure()}>{perFrequency(entry.frequency, true)}</span>
          ) : (
            <Select
              aria-label={`Frequency for ${entry.name}`}
              className={frequencySelect()}
              size="sm"
              value={entry.frequency}
              onChange={(e) => {
                const frequency = oneOf(BUDGET_FREQUENCIES, e.target.value);
                if (frequency) {
                  onUpdate(entry.id, { frequency });
                }
              }}
            >
              <option value="monthly">a month</option>
              <option value="annual">a year</option>
              <option value="weekly">a week</option>
            </Select>
          )}
        </div>
      )}
      <Button
        aria-label={`Remove ${entry.name}`}
        disabled={deleting}
        size="sm"
        title={`Remove ${entry.name}`}
        variant="dangerSubtle"
        onClick={() => onDelete(entry.id)}
      >
        <Icon icon={Trash2} size="sm" stamp="small" />
      </Button>
    </div>
  );
};
