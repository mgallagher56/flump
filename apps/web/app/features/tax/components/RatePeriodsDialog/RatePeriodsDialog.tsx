import { ratePeriodsProblem } from "@flump/finance-engine";
import type { MortgageRatePeriod } from "@flump/finance-engine";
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

/** One row as typed: blank fields stay blank rather than turning into 0 or a date. */
export interface RatePeriodDraft {
  key: number;
  ratePct: number | null;
  startDate: string;
  endDate: string;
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

const rateFormat = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });

/** Why the typed rows cannot be saved, in words. */
export const RATE_PERIOD_ERRORS = {
  incomplete: "Fill in the rate and both dates for each rate, or remove it.",
  date: "Choose a real date for each start and end.",
  order: "Each rate's start date must be on or before its end date.",
  rate: "Each rate must be from 0% to 100%.",
  overlap: "Two rates cannot cover the same day. Change the dates so they do not overlap.",
} as const;

const blankRow = (key: number): RatePeriodDraft => ({
  key,
  ratePct: null,
  startDate: "",
  endDate: "",
});

const draftsFrom = (saved: ReadonlyArray<MortgageRatePeriod>): Array<RatePeriodDraft> =>
  saved.length > 0 ? saved.map((p, i) => ({ key: i, ...p })) : [blankRow(0)];

const isBlank = (d: RatePeriodDraft) =>
  d.ratePct === null && d.startDate === "" && d.endDate === "";

/**
 * The typed rows as the periods to save, or the reason they cannot be saved. Wholly blank rows are
 * dropped, so an untouched row never blocks a save; the rest follow the one rule the backend
 * checks (`ratePeriodsProblem`).
 */
export function periodsFromDrafts(
  drafts: ReadonlyArray<RatePeriodDraft>,
): { periods: Array<MortgageRatePeriod> } | { error: string } {
  const filled = drafts.filter((d) => !isBlank(d));
  const periods: Array<MortgageRatePeriod> = [];
  for (const d of filled) {
    if (d.ratePct === null || d.startDate === "" || d.endDate === "") {
      return { error: RATE_PERIOD_ERRORS.incomplete };
    }
    periods.push({ startDate: d.startDate, endDate: d.endDate, ratePct: d.ratePct });
  }
  const problem = ratePeriodsProblem(periods);
  if (problem !== null) {
    return { error: RATE_PERIOD_ERRORS[problem] };
  }
  return { periods: periods.sort((a, b) => (a.startDate < b.startDate ? -1 : 1)) };
}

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
  const [drafts, setDrafts] = useState<Array<RatePeriodDraft>>(() => draftsFrom(saved));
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

  const update = (key: number, change: Partial<RatePeriodDraft>) => {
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
    const result = periodsFromDrafts(drafts);
    if ("error" in result) {
      setFormError(result.error);
      return;
    }
    onSave(result.periods);
  };

  // The estimate counts whole calendar months, April to March, so a mortgage with no rate of its
  // own needs every day from 1 April to 31 March covered.
  const firstYear = Number(taxYear.slice(0, 4));
  const otherDays =
    accountRatePct === null
      ? `This mortgage has no rate saved, so cover every day from 1 April ${firstYear} to 31 March ${firstYear + 1}.`
      : `On any other day, the estimate uses this mortgage's ${rateFormat.format(accountRatePct)}% rate.`;
  const alert = formError ?? saveError;

  return (
    <Dialog
      footer={
        <>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={pending} type="button" onClick={save}>
            Save rate dates
          </Button>
        </>
      }
      id="rate-periods-dialog"
      open={open}
      size="lg"
      title={`Rate dates: ${accountName}`}
      onOpenChange={onOpenChange}
    >
      <div className={body()}>
        <p className={intro()}>
          {`Add each rate your lender charged and the first and last day it applied. ${otherDays}`}
        </p>
        <ul aria-label="Rates and their dates" className={rows()}>
          {drafts.map((d, i) => {
            const n = i + 1;
            return (
              <li key={d.key} className={row()} data-testid={`rate-period-${n}`}>
                <FormField label={`Rate ${n}`}>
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
                <FormField label={`Rate ${n} from`}>
                  {(field) => (
                    <DatePicker
                      {...controlProps(field)}
                      value={d.startDate}
                      onValueChange={(v) => update(d.key, { startDate: v })}
                    />
                  )}
                </FormField>
                <FormField label={`Rate ${n} until`}>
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
                    label={`Remove rate ${n}`}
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
            Add a rate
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
