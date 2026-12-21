import { selfAssessmentWorkings } from "@flump/finance-engine";
import type {
  SelfAssessmentWorkingKey,
  TaperNote,
  TaxCalculationResult,
} from "@flump/finance-engine";
import { Button, Card, CurrencyInput, Money, section24CarriedForward } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { NotSet } from "~/features/feedback/components/NotSet/NotSet";
import { PaymentsOnAccountCard } from "../PaymentsOnAccountCard/PaymentsOnAccountCard";
import {
  cardBody,
  cardTitle,
  list,
  paramsAndBreakdown,
  root,
  row,
  saveErrorText,
  saveRow,
  taperLine,
} from "./TaxReservePanel.styles";

/** What each line of the engine's workings is called. */
const WORKING_LABEL: Record<SelfAssessmentWorkingKey, string> = {
  salary: "Salary through PAYE",
  selfEmployedProfit: "Self-employed profit",
  rentalProfitShare: "Your share of rental profit, before mortgage interest",
  savingsAndDividends: "Savings interest and dividends",
  totalIncome: "Total income",
  personalAllowance: "Personal Allowance",
  taxableIncome: "Taxable income",
  salaryTax: "Income Tax on salary",
  selfEmployedTax: "Income Tax on self-employed profit",
  allowanceTaperTax: "Income Tax from Personal Allowance lost to savings and dividends",
  class4: "National Insurance on self-employed profit (Class 4)",
  rentalTax: "Tax on rental profit",
  section24Credit: "Tax credit for mortgage interest (Section 24)",
  savingsTax: "Tax on savings interest above the Personal Savings Allowance",
  dividendTax: "Dividend tax",
  taxForYear: "Income Tax and Class 4 National Insurance for the year",
  payeTaken: "Tax taken through PAYE (estimate)",
  bill: "Estimated tax bill",
};

/** The property allowance route cannot use finance costs, including any brought forward. */
const ALLOWANCE_IGNORES_BROUGHT_FORWARD =
  "This estimate uses the £1,000 property allowance, so finance costs brought forward are not used this year.";

export interface TaxReservePanelProps {
  taxYear: string;
  /**
   * The worked estimate. Undefined while a fact it depends on is not set: then only the PAYE
   * salary field shows, so the salary can be added here, and no workings from a stand-in £0.
   */
  result?: TaxCalculationResult;
  /** Total income in this estimate, before pension contributions and Gift Aid. */
  totalIncome: number;
  /** Yearly salary, 0 when that is the saved figure, null when it is not known. */
  payeSalary: number | null;
  onPayeSalaryChange: (value: number | null) => void;
  onSave: () => void;
  saving: boolean;
  /** Why the last save failed, shown by the Save details button; null or absent when it did not. */
  saveError?: string | null;
}

const SALARY_HEADING_ID = "tax-workings-paye-salary-heading";

const Line: FC<{
  label: ReactNode;
  value: ReactNode;
  emphasis?: "none" | "subtotal" | "total";
  closesIncome?: boolean;
}> = ({ label, value, emphasis = "none", closesIncome = false }) => (
  <div className={row({ emphasis, closesIncome })} data-closes-income={closesIncome || undefined}>
    <dt>{label}</dt>
    <dd>{value}</dd>
  </div>
);

const gbp = (value: number) => <Money fractionDigits={0} size="sm" value={value} />;
const pounds = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});

/**
 * Each line is shown to the pound, so the tax lines can add up to a pound or two more or less than
 * the figure they lead to; the engine says when, and this says why (as Budget's workings state their
 * rounding).
 */
const roundingSentence = (rounding: { linesTotal: number; shown: number }): string =>
  `Each amount is rounded to the nearest pound, so the tax lines add up to ${pounds.format(rounding.linesTotal)} rather than ${pounds.format(rounding.shown)}.`;

/** The Personal Allowance taper line (copy audit ruling 6); the engine says which applies. */
const taperSentence = (note: TaperNote | null): string | null =>
  note === null
    ? null
    : note.kind === "in-band"
      ? `Total income in this estimate is ${pounds.format(note.totalIncome)}, in the £100,000 to £125,140 band where the Personal Allowance reduces.`
      : `Total income in this estimate is ${pounds.format(note.totalIncome)}. The Personal Allowance reduces above £100,000.`;

/**
 * "How the estimate is worked out": the PAYE salary the estimate uses (editable, saved only on
 * "Save details"), the workings line by line, one quiet line about the Personal Allowance taper
 * when income is near it, and the payment dates. The Self Assessment page shows it in a dialog,
 * which names it, so the panel has no heading of its own.
 */
export const TaxReservePanel: FC<TaxReservePanelProps> = ({
  taxYear,
  result,
  totalIncome,
  payeSalary,
  onPayeSalaryChange,
  onSave,
  saving,
  saveError = null,
}) => {
  // The workings, their notes and the taper line come from the engine; this panel lays them out.
  const workings = result ? selfAssessmentWorkings(result, payeSalary, totalIncome) : null;
  const taperNote = taperSentence(workings?.taper ?? null);

  return (
    <div className={root()}>
      <div className={paramsAndBreakdown()}>
        <Card grain="standard" padding="lg">
          <div className={cardBody()}>
            {/* The one figure typed here, named by its heading (Marc, 20 Dec 2026, A5). */}
            <h3 className={cardTitle()} id={SALARY_HEADING_ID}>
              PAYE salary before tax
            </h3>
            <CurrencyInput
              aria-labelledby={SALARY_HEADING_ID}
              id="tax-workings-paye-salary"
              value={payeSalary}
              onValueChange={onPayeSalaryChange}
            />
            {saveError ? (
              <p className={saveErrorText()} role="alert">
                {saveError}
              </p>
            ) : null}
            <div className={saveRow()}>
              <Button
                disabled={saving}
                size="sm"
                type="button"
                variant="secondary"
                onClick={onSave}
              >
                {saving ? "Saving…" : "Save details"}
              </Button>
            </div>
          </div>
        </Card>

        {workings ? (
          <Card grain="standard" padding="lg">
            <div className={cardBody()}>
              <h3 className={cardTitle()}>Workings for {taxYear}</h3>
              <dl className={list()}>
                {workings.rows.map((line) => (
                  <Line
                    key={line.key}
                    closesIncome={line.key === "totalIncome"}
                    emphasis={line.emphasis}
                    label={WORKING_LABEL[line.key]}
                    value={
                      line.amount === null ? (
                        <NotSet href="/app/profile#settings-age-and-pay" subject="salary" />
                      ) : (
                        gbp(line.amount)
                      )
                    }
                  />
                ))}
              </dl>
              {workings.rounding !== null ? (
                <p className={taperLine()}>{roundingSentence(workings.rounding)}</p>
              ) : null}
              {/* A line in the workings, not a banner: the bill above stays at £0. */}
              {workings.repayment !== null ? (
                <p className={taperLine()}>
                  {`The mortgage interest credit is more than the tax on your rent, so this estimate expects ${pounds.format(workings.repayment)} of PAYE tax to be repaid.`}
                </p>
              ) : null}
              {/* The Class 4 annual maximum, and the Class 1 it assumes (engine sentence). */}
              {workings.class4Note ? <p className={taperLine()}>{workings.class4Note}</p> : null}
              {workings.allowanceIgnoresBroughtForward ? (
                <p className={taperLine()}>{ALLOWANCE_IGNORES_BROUGHT_FORWARD}</p>
              ) : null}
              {workings.financeCostsCarriedForward !== null ? (
                <p className={taperLine()}>
                  {section24CarriedForward(pounds.format(workings.financeCostsCarriedForward))}
                </p>
              ) : null}
              {taperNote ? <p className={taperLine()}>{taperNote}</p> : null}
            </div>
          </Card>
        ) : null}
      </div>

      {result ? (
        <PaymentsOnAccountCard
          annualSelfAssessmentTax={result.netAdditionalTaxToPay}
          taxDeductedAtSource={result.payeTaxDue}
          taxYear={taxYear}
        />
      ) : null}
    </div>
  );
};
