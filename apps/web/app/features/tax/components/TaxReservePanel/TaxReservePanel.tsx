import { pensionPaymentLines } from "@flump/copy/pensionPayments";
import {
  ALLOWANCE_IGNORES_BROUGHT_FORWARD,
  repaymentLine,
  roundingLine,
  taperSentence,
  WORKING_LABEL,
  workingsTitle,
} from "@flump/copy/selfAssessment";
import { selfAssessmentWorkings } from "@flump/finance-engine";
import type { TaxCalculationResult } from "@flump/finance-engine";
import { moneyFormat } from "@flump/format";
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
const pounds = () => moneyFormat(0);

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
              <h3 className={cardTitle()}>{workingsTitle(taxYear)}</h3>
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
                <p className={taperLine()}>
                  {roundingLine(workings.rounding.linesTotal, workings.rounding.shown)}
                </p>
              ) : null}
              {/* A line in the workings, not a banner: the bill above stays at £0. */}
              {workings.repayment !== null ? (
                <p className={taperLine()}>
                  {repaymentLine(workings.repayment, workings.repaymentFrom)}
                </p>
              ) : null}
              {workings.pension
                ? pensionPaymentLines(workings.pension).map((note) => (
                    <p className={taperLine()} key={note}>
                      {note}
                    </p>
                  ))
                : null}
              {/* The Class 4 annual maximum, and the Class 1 it assumes (engine sentence). */}
              {workings.class4Note ? <p className={taperLine()}>{workings.class4Note}</p> : null}
              {workings.allowanceIgnoresBroughtForward ? (
                <p className={taperLine()}>{ALLOWANCE_IGNORES_BROUGHT_FORWARD}</p>
              ) : null}
              {workings.financeCostsCarriedForward !== null ? (
                <p className={taperLine()}>
                  {section24CarriedForward(pounds().format(workings.financeCostsCarriedForward))}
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
