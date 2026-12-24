import {
  RATE_DATES,
  RATE_PERIOD_ERRORS,
  rateDatesIntro,
  rateDatesTitle,
  rateFrom,
  rateName,
  rateUntil,
  removeRate,
} from "@flump/copy/calculatedFigures";
import { ratePeriodsFromDrafts } from "@flump/finance-engine";
import type { MortgageRatePeriod, RatePeriodDraft } from "@flump/finance-engine";
import { Plus, Trash2 } from "@flump/icons/web";
import {
  Button,
  controlProps,
  DatePicker,
  Dialog,
  FormField,
  Icon,
  IconButton,
  InlineAlert,
  PercentInput,
} from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { addRow, body, intro, removeCell, row, rows } from "./RatePeriodsDialog.styles";

interface RateRow extends RatePeriodDraft {
  key: number;
}

export interface RatePeriodsDialogProps {
  open: boolean;
  /** Closing (Cancel, Escape, the close button) drops what was typed. */
  onOpenChange: (open: boolean) => void;
  accountName: string;
  /** The mortgage's own rate, used on any day no row covers; null when it has none. */
  accountRatePct: number | null;
  /** The saved periods, earliest first. */
  saved: ReadonlyArray<MortgageRatePeriod>;
  /** Saves the whole list (an empty list clears it). */
  onSave: (periods: Array<MortgageRatePeriod>) => void;
  pending?: boolean;
  /** Why the last save failed, from the page. */
  saveError?: string | null;
  /** The page's tax year ("2026/27"), to name the days to cover when the mortgage has no rate. */
  taxYear: string;
}

const blankRow = (key: number): RateRow => ({
  key,
  ratePct: null,
  startDate: "",
  endDate: "",
});

const draftsFrom = (saved: ReadonlyArray<MortgageRatePeriod>): Array<RateRow> =>
  saved.length > 0 ? saved.map((p, i) => ({ key: i, ...p })) : [blankRow(0)];

/**
 * A buy-to-let mortgage's rates between dates (owner, 20 Dec 2026, web app feedback A13), so Self
 * Assessment's interest estimate follows a rate change during the year: each day takes the rate
 * of the row that covers it, and any other day the mortgage's own rate. The rows are saved on the
 * mortgage account, together, when the user selects Save.
 */
export const RatePeriodsDialog: FC<RatePeriodsDialogProps> = ({
  open,
  onOpenChange,
  accountName,
  accountRatePct,
  saved,
  onSave,
  pending = false,
  saveError = null,
  taxYear,
}) => {
  const [drafts, setDrafts] = useState<Array<RateRow>>(() => draftsFrom(saved));
  const [nextKey, setNextKey] = useState(() => Math.max(saved.length, 1));
  const [formError, setFormError] = useState<string | null>(null);
  // Each opening starts from the saved rows: typed rows from a closed dialog are dropped.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDrafts(draftsFrom(saved));
      setNextKey(Math.max(saved.length, 1));
      setFormError(null);
    }
  }

  const update = (key: number, change: Partial<RateRow>) => {
    setFormError(null);
    setDrafts((all) => all.map((d) => (d.key === key ? { ...d, ...change } : d)));
  };
  const remove = (key: number) => {
    setFormError(null);
    setDrafts((all) => all.filter((d) => d.key !== key));
  };
  const add = () => {
    setFormError(null);
    setDrafts((all) => [...all, blankRow(nextKey)]);
    setNextKey((k) => k + 1);
  };

  const save = () => {
    if (pending) {
      return;
    }
    const result = ratePeriodsFromDrafts(drafts);
    if ("problem" in result) {
      setFormError(RATE_PERIOD_ERRORS[result.problem]);
      return;
    }
    onSave(result.periods);
  };

  const alert = formError ?? saveError;

  return (
    <Dialog
      footer={
        <>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {RATE_DATES.cancel}
          </Button>
          <Button pending={pending} type="button" onClick={save}>
            {RATE_DATES.save}
          </Button>
        </>
      }
      id="rate-periods-dialog"
      open={open}
      size="lg"
      title={rateDatesTitle(accountName)}
      onOpenChange={onOpenChange}
    >
      <div className={body()}>
        <p className={intro()}>{rateDatesIntro(accountRatePct, taxYear)}</p>
        <ul aria-label={RATE_DATES.list} className={rows()}>
          {drafts.map((d, i) => {
            const n = i + 1;
            return (
              <li key={d.key} className={row()} data-testid={`rate-period-${n}`}>
                <FormField label={rateName(n)}>
                  {(field) => (
                    <PercentInput
                      {...controlProps(field)}
                      max={100}
                      min={0}
                      value={d.ratePct}
                      onValueChange={(v) => update(d.key, { ratePct: v })}
                    />
                  )}
                </FormField>
                <FormField label={rateFrom(n)}>
                  {(field) => (
                    <DatePicker
                      {...controlProps(field)}
                      value={d.startDate}
                      onValueChange={(v) => update(d.key, { startDate: v })}
                    />
                  )}
                </FormField>
                <FormField label={rateUntil(n)}>
                  {(field) => (
                    <DatePicker
                      {...controlProps(field)}
                      value={d.endDate}
                      onValueChange={(v) => update(d.key, { endDate: v })}
                    />
                  )}
                </FormField>
                <div className={removeCell()}>
                  <IconButton
                    label={removeRate(n)}
                    size="sm"
                    variant="dangerSubtle"
                    onClick={() => remove(d.key)}
                  >
                    <Icon icon={Trash2} size="sm" />
                  </IconButton>
                </div>
              </li>
            );
          })}
        </ul>
        <div className={addRow()}>
          <Button size="sm" type="button" variant="secondary" onClick={add}>
            <Icon icon={Plus} size="sm" />
            {RATE_DATES.add}
          </Button>
        </div>
        {alert ? (
          <InlineAlert role="alert" tone="danger">
            {alert}
          </InlineAlert>
        ) : null}
      </div>
    </Dialog>
  );
};
