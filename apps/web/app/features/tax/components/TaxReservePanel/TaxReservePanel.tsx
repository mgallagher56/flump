import { selfAssessmentWorkings } from "@flump/finance-engine";
import type {
  SelfAssessmentWorkingKey,
  TaperNote,
  TaxCalculationResult,
} from "@flump/finance-engine";
import {
  Button,
  Card,
  CurrencyInput,
  controlProps,
  FormField,
  Money,
  section24CarriedForward,
} from "@repo/ui";
import type { FC, ReactNode } from "react";
import { NotSet } from "~/features/feedback/components/NotSet/NotSet";
import { PaymentsOnAccountCard } from "../PaymentsOnAccountCard/PaymentsOnAccountCard";
import {
  cardBody,
  cardIntro,
  cardTitle,
  list,
  paramsAndBreakdown,
  root,
  row,
  saveErrorText,
  saveRow,
  shareLine,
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
  selfEmployedTax: "Income Tax on self-employed profit",
  allowanceTaperTax: "Income Tax from Personal Allowance lost to savings and dividends",
  class4: "National Insurance on self-employed profit (Class 4)",
  rentalTax: "Tax on rental profit",
  section24Credit: "Tax credit for mortgage interest (Section 24)",
  savingsTax: "Tax on savings interest above the Personal Savings Allowance",
  dividendTax: "Dividend tax",
  bill: "Estimated tax bill",
};

/** The property allowance route cannot use finance costs, including any brought forward. */
const ALLOWANCE_IGNORES_BROUGHT_FORWARD =
  "This estimate uses the £1,000 property allowance, so finance costs brought forward are not used this year.";

export interface TaxReservePanelProps {
  taxYear: string;
  /**
   * The worked estimate. Undefined while a fact it depends on is not set: then only "Your
   * figures" shows, so the salary can be added here, and no workings from a stand-in £0.
   */
  result?: TaxCalculationResult;
  /** Total income in this estimate, before pension contributions and Gift Aid. */
  totalIncome: number;
  /** Yearly salary, 0 when that is the saved figure, null when it is not known. */
  payeSalary: number | null;
  onPayeSalaryChange: (value: number | null) => void;
  /**
   * The share each rental property gives the rental records, read from Accounts (owner decision
   * 6). Shown read-only under the rental line; the share is changed on Accounts only.
   */
  rentalShares?: ReadonlyArray<{ accountId: string; name: string; sharePercent: number }>;
  onSave: () => void;
  saving: boolean;
  /** Why the last save failed, shown by the Save details button; null or absent when it did not. */
  saveError?: string | null;
}

const Line: FC<{
  label: ReactNode;
  value: ReactNode;
  emphasis?: "none" | "subtotal" | "total";
}> = ({ label, value, emphasis = "none" }) => (
  <div className={row({ emphasis })}>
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

const percent = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });

/** The Personal Allowance taper line (copy audit ruling 6); the engine says which applies. */
const taperSentence = (note: TaperNote | null): string | null =>
  note === null
    ? null
    : note.kind === "in-band"
      ? `Total income in this estimate is ${pounds.format(note.totalIncome)}, in the £100,000 to £125,140 band where the Personal Allowance reduces.`
      : `Total income in this estimate is ${pounds.format(note.totalIncome)}. The Personal Allowance reduces above £100,000.`;

/**
 * "How the estimate is worked out": the figures the estimate uses (editable, saved only on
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
  rentalShares = [],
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
            <h3 className={cardTitle()}>Your figures</h3>
            <p className={cardIntro()}>
              Change these to see the estimate change. Nothing is saved until you select &quot;Save
              details&quot;.
            </p>
            <FormField
              label="Yearly salary before tax"
              hint="The salary your employer pays through PAYE"
            >
              {(field) => (
                <CurrencyInput
                  {...controlProps(field)}
                  value={payeSalary}
                  onValueChange={onPayeSalaryChange}
                />
              )}
            </FormField>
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
              {/* A line in the workings, not a banner: the bill above stays at £0. */}
              {workings.repayment !== null ? (
                <p className={taperLine()}>
                  {`The mortgage interest credit is more than the tax on your rent, so this estimate expects ${pounds.format(workings.repayment)} of PAYE tax to be repaid.`}
                </p>
              ) : null}
              {/* The Class 4 annual maximum, and the Class 1 it assumes (engine sentence). */}
              {workings.class4Note ? <p className={taperLine()}>{workings.class4Note}</p> : null}
              {/* The share each rental property gives, read from Accounts: never typed here. */}
              {rentalShares.map((share) => (
                <p className={shareLine()} key={share.accountId}>
                  {`${share.name}. Your share: ${percent.format(share.sharePercent)}%, from Accounts`}
                </p>
              ))}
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
