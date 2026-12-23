import { ACCOUNT_FORM } from "@flump/copy/accountForms";
import { accountOption, FIGURES, MORTGAGE } from "@flump/copy/mortgage";
import {
  Button,
  CurrencyInput,
  controlProps,
  DatePicker,
  Dialog,
  FormField,
  InfoTip,
  InlineAlert,
  Money,
  PercentInput,
  RadioCardGroup,
  Select,
  WholeNumberInput,
} from "@repo/ui";
import type { FormFieldControlState } from "@repo/ui";
import type { FC } from "react";
import { HomeEquityLine } from "~/features/mortgage/components/HomeEquityLine/HomeEquityLine";
import { optionValue } from "~/utils/optionValue";
import {
  dialogBody,
  editGrid,
  estimateRow,
  homeValueNote,
  termPair,
  unsavedNote,
} from "./MortgageEditDialog.styles";

type MortgageKind = "repayment" | "interest-only";

interface MortgageAccountOption {
  id: string;
  name?: string;
  balance?: number;
}

export interface MortgageEditDialogProps {
  open: boolean;
  /** Closing the dialog (Cancel, Escape, the close button) discards the typed values. */
  onOpenChange: (open: boolean) => void;
  propertyCategory: "residential" | "btl";
  /** True when balance and rate can be stored (a linked account, or buy to let on the profile). */
  canSaveFigures: boolean;
  /** True when the term and fixed rate end date can be stored too (a linked mortgage account). */
  canSaveTerm: boolean;
  /**
   * Residential mortgage accounts the page can read from. The choice is not stored. There is no
   * "none" option: unlinking would blank the form and risk clearing stored figures on save.
   */
  mortgageAccounts?: ReadonlyArray<MortgageAccountOption>;
  selectedAccountId?: string | null;
  onSelectAccount?: (id: string | null) => void;
  editLoanAmount: number;
  /** Held as strings so a cleared field stays empty instead of showing 0. */
  editInterestRate: string;
  /** Years and months left, as typed. Saved together as `termMonths` (years * 12 + months). */
  editTermYears: string;
  editTermMonths: string;
  editMortgageType: MortgageKind;
  /** Fixed rate end date being edited (YYYY-MM-DD, or "" for none). */
  editFixEndDate?: string;
  /** Monthly payment being edited (saved on a linked residential account); `null` when empty. */
  editMonthlyPayment?: number | null;
  /** Payment for the values typed in the form; `null` when any is missing. */
  editPayment: number | null;
  saveError: string | null;
  onAddAccount: () => void;
  onSave: () => void;
  /** True while a save is being sent: the fields, Save and Cancel are held until it settles. */
  saving?: boolean;
  onEditLoanAmountChange: (value: number) => void;
  onEditInterestRateChange: (value: string) => void;
  onEditTermYearsChange: (value: string) => void;
  onEditTermMonthsChange: (value: string) => void;
  onEditMortgageTypeChange: (value: MortgageKind) => void;
  onEditFixEndDateChange?: (value: string) => void;
  onEditMonthlyPaymentChange?: (value: number | null) => void;
  /**
   * How the property value is offered: "input" shows the field (one or no property the mortgage
   * could be on), "fromAccounts" asks which property instead (two or more of them), and
   * "hidden" (the default) shows neither.
   */
  homeValueMode?: "input" | "fromAccounts" | "hidden";
  /** The home value being edited (or, with "fromAccounts", the saved total); `null` when empty. */
  editHomeValue?: number | null;
  onEditHomeValueChange?: (value: number | null) => void;
  /** With "fromAccounts": the properties the mortgage could be on, and the one chosen. */
  propertyOptions?: ReadonlyArray<{ id: string; name: string }>;
  editPropertyId?: string;
  onEditPropertyChange?: (id: string) => void;
  /** The user's share of a joint home, for the equity line; `null` when held solely. */
  homeSharePercent?: number | null;
  /** The user's share of a joint mortgage, for the equity line; `null` when held solely. */
  mortgageSharePercent?: number | null;
}

/** Ids of the hidden copies of the info buttons' text, named in their fields' aria-describedby. */
const NOTE_IDS = {
  balance: "mortgage-edit-balance-note",
  term: "mortgage-edit-term-note",
  payment: "mortgage-edit-payment-note",
  homeValue: "mortgage-edit-home-value-note",
} as const;

/** The field's own hint and error ids, plus the id of the text behind its info button. */
const withNote = (field: FormFieldControlState, noteId: string): FormFieldControlState => ({
  ...field,
  describedBy: [field.describedBy, noteId].filter(Boolean).join(" "),
});

const SAVED_ON_ACCOUNT = "Saved on your mortgage account";

/** A typed whole number as the dialog holds it: a string, "" when empty (never "0"). */
const wholeOrNull = (text: string): number | null => {
  if (text.trim() === "") {
    return null;
  }
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
};

const TYPE_OPTIONS = [
  { value: "repayment", label: "Repayment" },
  { value: "interest-only", label: "Interest-only" },
] as const;

/**
 * The one place saved mortgage figures change (E16 PR 6): balance, rate, years left, fixed rate end
 * date, monthly payment and repayment type, plus which mortgage account the page reads. Opened from "Edit" in
 * "Your details", the page prompt and the scenario zone's "Update your details".
 */
export const MortgageEditDialog: FC<MortgageEditDialogProps> = ({
  open,
  onOpenChange,
  propertyCategory,
  canSaveFigures,
  canSaveTerm,
  mortgageAccounts = [],
  selectedAccountId = null,
  onSelectAccount,
  editLoanAmount,
  editInterestRate,
  editTermYears,
  editTermMonths,
  editMortgageType,
  editFixEndDate = "",
  editMonthlyPayment = null,
  editPayment,
  saveError: errorText,
  onAddAccount,
  onSave,
  saving = false,
  onEditLoanAmountChange,
  onEditInterestRateChange,
  onEditTermYearsChange,
  onEditTermMonthsChange,
  onEditMortgageTypeChange,
  onEditFixEndDateChange,
  onEditMonthlyPaymentChange,
  homeValueMode = "hidden",
  propertyOptions = [],
  editPropertyId = "",
  onEditPropertyChange,
  editHomeValue = null,
  onEditHomeValueChange,
  homeSharePercent = null,
  mortgageSharePercent = null,
}) => {
  const rateValue = editInterestRate.trim() === "" ? null : Number(editInterestRate);
  const hasEnteredPayment = editMonthlyPayment !== null && editMonthlyPayment > 0;
  const isBtl = propertyCategory === "btl";

  return (
    <Dialog
      footer={
        <>
          <Button disabled={saving} variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button pending={saving} onClick={onSave}>
            Save
          </Button>
        </>
      }
      id="mortgage-edit-dialog"
      open={open}
      size="lg"
      title={
        propertyCategory === "btl" ? "Edit your buy to let mortgage" : "Edit your mortgage details"
      }
      onOpenChange={onOpenChange}
    >
      {/* Held while a save is being sent: a figure typed then would be in neither the save nor a retry. */}
      <div className={dialogBody()} inert={saving}>
        {errorText ? <InlineAlert tone="danger">{errorText}</InlineAlert> : null}

        {mortgageAccounts.length > 0 && onSelectAccount ? (
          <FormField label={MORTGAGE.account}>
            {(field) => (
              <Select
                {...controlProps(field)}
                data-testid="mortgage-account-select"
                options={mortgageAccounts.map((account) => ({
                  value: account.id,
                  label: accountOption(account.name, Math.abs(account.balance ?? 0)),
                }))}
                value={selectedAccountId ?? ""}
                onChange={(event) => onSelectAccount(event.target.value || null)}
              />
            )}
          </FormField>
        ) : null}

        <div className={editGrid()}>
          {canSaveFigures ? (
            <>
              <FormField
                label="Remaining balance"
                labelAddon={
                  <InfoTip
                    descriptionId={NOTE_IDS.balance}
                    label="About the remaining balance"
                    term="Remaining balance"
                  >
                    {SAVED_ON_ACCOUNT}
                  </InfoTip>
                }
              >
                {(field) => (
                  <CurrencyInput
                    {...controlProps(withNote(field, NOTE_IDS.balance))}
                    value={editLoanAmount > 0 ? editLoanAmount : null}
                    onValueChange={(v) => onEditLoanAmountChange(v ?? 0)}
                  />
                )}
              </FormField>
              <FormField label="Interest rate">
                {(field) => (
                  <PercentInput
                    {...controlProps(field)}
                    max={100}
                    min={0}
                    value={rateValue !== null && Number.isFinite(rateValue) ? rateValue : null}
                    onValueChange={(v) => onEditInterestRateChange(v === null ? "" : String(v))}
                  />
                )}
              </FormField>
            </>
          ) : (
            <div className={unsavedNote()}>
              <p>
                Your balance, rate and years left are saved on a mortgage account. Add one to keep
                these figures between visits.
              </p>
              <Button size="sm" variant="outline" onClick={onAddAccount}>
                Add mortgage account
              </Button>
            </div>
          )}
          {/* The term is stored in whole months, so it is typed as whole years and months. */}
          {canSaveTerm ? (
            <div className={termPair()}>
              <FormField
                label="Years left"
                labelAddon={
                  <InfoTip descriptionId={NOTE_IDS.term} label="About years left" term="Years left">
                    {SAVED_ON_ACCOUNT}
                  </InfoTip>
                }
              >
                {(field) => (
                  <WholeNumberInput
                    {...controlProps(withNote(field, NOTE_IDS.term))}
                    min={0}
                    value={wholeOrNull(editTermYears)}
                    onValueChange={(v) => onEditTermYearsChange(v === null ? "" : String(v))}
                  />
                )}
              </FormField>
              <FormField label="Months">
                {(field) => (
                  <WholeNumberInput
                    {...controlProps(field)}
                    max={11}
                    min={0}
                    value={wholeOrNull(editTermMonths)}
                    onValueChange={(v) => onEditTermMonthsChange(v === null ? "" : String(v))}
                  />
                )}
              </FormField>
            </div>
          ) : null}
          {canSaveTerm && onEditFixEndDateChange ? (
            <FormField label="Fixed rate end date (optional)">
              {(field) => (
                <DatePicker
                  {...controlProps(field)}
                  value={editFixEndDate}
                  onValueChange={(next) => onEditFixEndDateChange(next)}
                />
              )}
            </FormField>
          ) : null}
          {canSaveTerm && onEditMonthlyPaymentChange ? (
            <FormField
              label="Monthly payment"
              labelAddon={
                <InfoTip
                  descriptionId={NOTE_IDS.payment}
                  label="About the monthly payment"
                  term="Monthly payment"
                >
                  The amount you pay your lender each month, without any overpayment
                </InfoTip>
              }
            >
              {(field) => (
                <CurrencyInput
                  {...controlProps(withNote(field, NOTE_IDS.payment))}
                  value={editMonthlyPayment}
                  onValueChange={(v) => onEditMonthlyPaymentChange(v)}
                />
              )}
            </FormField>
          ) : null}
          {homeValueMode === "input" && onEditHomeValueChange ? (
            <FormField
              label={isBtl ? "What the property is worth" : "What your home is worth"}
              labelAddon={
                <InfoTip
                  descriptionId={NOTE_IDS.homeValue}
                  label={isBtl ? "About the property value" : "About your home value"}
                  term={isBtl ? "Property value" : "Home value"}
                >
                  {isBtl
                    ? "Your own estimate. Saved on the rental property on Accounts."
                    : "Your own estimate. Saved as your home on Accounts."}
                </InfoTip>
              }
            >
              {(field) => (
                <CurrencyInput
                  {...controlProps(withNote(field, NOTE_IDS.homeValue))}
                  min={0}
                  value={editHomeValue}
                  onValueChange={(v) => onEditHomeValueChange(v)}
                />
              )}
            </FormField>
          ) : null}
          {homeValueMode === "fromAccounts" ? (
            // Only with two or more possible properties: the same words as the page's line (HM-3).
            onEditPropertyChange && propertyOptions.length > 0 ? (
              <FormField
                hint={isBtl ? FIGURES.ambiguousRental : FIGURES.ambiguousHome}
                label={ACCOUNT_FORM.whichProperty}
              >
                {(field) => (
                  <Select
                    {...controlProps(field)}
                    options={[
                      { value: "", label: ACCOUNT_FORM.notLinked },
                      ...propertyOptions.map((p) => ({ value: p.id, label: p.name })),
                    ]}
                    value={editPropertyId}
                    onChange={(event) => onEditPropertyChange(event.target.value)}
                  />
                )}
              </FormField>
            ) : (
              <p className={homeValueNote()}>
                {isBtl ? FIGURES.ambiguousRental : FIGURES.ambiguousHome}
              </p>
            )
          ) : null}
        </div>

        {/* Only with one home: one mortgage set against several homes would misstate the equity. */}
        {homeValueMode === "input" ? (
          <HomeEquityLine
            homeSharePercent={homeSharePercent}
            homeValue={editHomeValue}
            mortgageBalance={editLoanAmount}
            mortgageSharePercent={mortgageSharePercent}
          />
        ) : null}

        {/* Stored on the mortgage account only (system audit leftovers, item 3): with no account
            there is nowhere to save it, so it is not offered. */}
        {canSaveFigures ? (
          <RadioCardGroup
            legend="Repayment type"
            options={TYPE_OPTIONS}
            value={editMortgageType}
            onValueChange={(value) => {
              const kind = optionValue(TYPE_OPTIONS, value);
              if (kind) {
                onEditMortgageTypeChange(kind);
              }
            }}
          />
        ) : null}

        {/* The estimate shows only while no payment is entered: an entered payment is the fact. */}
        {canSaveFigures && canSaveTerm && !hasEnteredPayment ? (
          <div className={estimateRow()}>
            <span>Monthly payment (estimate)</span>
            <Money
              fractionDigits={0}
              size="md"
              value={editPayment === null ? null : Math.round(editPayment)}
            />
          </div>
        ) : null}
      </div>
    </Dialog>
  );
};
