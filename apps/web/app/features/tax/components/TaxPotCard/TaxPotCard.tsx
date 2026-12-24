import {
  TAX_POT,
  taxPotAbout,
  taxPotBillLabel,
  taxPotBillNote,
  taxPotCaption,
  taxPotHeadings,
  taxPotNotes,
  taxPotOptions,
  taxPotPaymentLabel,
  taxPotPaymentLines,
} from "@flump/copy/taxPot";
import type { TaxPot } from "@flump/finance-engine";
import {
  Button,
  Card,
  CollapsibleDrawer,
  controlProps,
  DataList,
  FormField,
  InlineAlert,
  Money,
  SegmentedControl,
  Select,
  StatusBadge,
} from "@repo/ui";
import { useLayoutEffect, useRef, useState } from "react";
import type { FC } from "react";
import {
  body,
  coversGroup,
  field as fieldStyle,
  figureLabel,
  group,
  numeric,
  saveButton,
  subtitle,
  text,
  title,
} from "./TaxPotCard.styles";

export interface TaxPotCardProps {
  /** The engine's figures (`selectTaxPot`), worked out for the saved account. */
  pot: TaxPot;
  currentTaxYear: string;
  /** Saves the account, or null for none. Rejects when the save fails. */
  onSave: (accountId: string | null) => Promise<void>;
  /** Saves whether payments on account are included. Rejects when the save fails. */
  onSaveCovers: (paymentsOnAccount: boolean) => Promise<void>;
}

/**
 * The tax pot on Self Assessment (UK), which the phone's `TaxPotCard` matches. The engine works
 * everything out and `@flump/copy/taxPot` words it; the ruling is in
 * docs/audit/plans/decisions/2026-12-22-tax-pot.md. The account is saved on Save only.
 */
export const TaxPotCard: FC<TaxPotCardProps> = ({ pot, currentTaxYear, onSave, onSaveCovers }) => {
  const saved = pot.account?.id ?? "";
  const [picked, setPicked] = useState(saved);
  // The saved account moved (saved here, or on another device): follow it, unless a choice is
  // still waiting to be saved, which stays with its Save button.
  const [lastSaved, setLastSaved] = useState(saved);
  if (saved !== lastSaved) {
    setLastSaved(saved);
    if (picked === lastSaved) {
      setPicked(saved);
    }
  }
  // An account that stops being one to choose while it waits to be saved is no choice any more.
  const canSave = picked === "" || pot.choices.some((choice) => choice.id === picked);
  const chosen = canSave ? picked : saved;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  // Save leaves the page once it has worked, so its result takes the focus as it appears: a plain
  // effect runs a moment later, with the focus nowhere in between.
  const statusRef = useRef<HTMLOutputElement>(null);
  useLayoutEffect(() => {
    if (statusNote) {
      statusRef.current?.focus();
    }
  }, [statusNote]);

  const save = async () => {
    setSaving(true);
    setError(null);
    setStatusNote(null);
    try {
      await onSave(chosen === "" ? null : chosen);
      setStatusNote(chosen === "" ? TAX_POT.removed : TAX_POT.saved);
    } catch {
      setError(TAX_POT.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  const [savingCovers, setSavingCovers] = useState(false);
  const [coversResult, setCoversResult] = useState<"saved" | "failed" | null>(null);
  const saveCovers = async (paymentsOnAccount: boolean) => {
    if (savingCovers) {
      return;
    }
    setSavingCovers(true);
    setCoversResult(null);
    try {
      await onSaveCovers(paymentsOnAccount);
      setCoversResult("saved");
    } catch {
      setCoversResult("failed");
    } finally {
      setSavingCovers(false);
    }
  };

  const headings = taxPotHeadings(pot);
  const rows = pot.payments
    ? pot.payments.list.map((payment) => ({
        id: payment.dueDate,
        label: taxPotPaymentLabel(payment),
        lines: taxPotPaymentLines(payment, pot.account),
        value: payment.amount,
      }))
    : pot.bills.map((bill) => ({
        id: bill.taxYear,
        label: taxPotBillLabel(bill),
        lines: [taxPotBillNote(bill, pot.account)],
        value: bill.bill,
      }));
  const caption = taxPotCaption(pot);
  const notes = taxPotNotes(pot);
  const about = taxPotAbout(pot, currentTaxYear);
  return (
    <Card
      aria-labelledby="tax-pot-heading"
      as="section"
      data-testid="tax-pot"
      grain="standard"
      id="tax-pot"
      padding="lg"
    >
      <div className={body()}>
        <div className={group()}>
          <h2 className={title()} id="tax-pot-heading">
            {TAX_POT.title}
          </h2>
          <p className={text()}>{headings.intro}</p>
        </div>
        {pot.monthly === null ? null : (
          <div className={group()} data-testid="tax-pot-monthly" id="tax-pot-monthly">
            <span className={figureLabel()}>
              {headings.monthly}
              <StatusBadge size="sm" variant="neutral">
                {TAX_POT.estimate}
              </StatusBadge>
            </span>
            <Money fractionDigits={0} size="lg" value={pot.monthly} />
            {caption ? <p className={text()}>{caption}</p> : null}
          </div>
        )}
        <div className={coversGroup()}>
          <SegmentedControl
            aria-describedby="tax-pot-covers-hint"
            data-testid="tax-pot-covers"
            id="tax-pot-covers"
            legend={TAX_POT.covers}
            options={[
              { value: "bills", label: TAX_POT.coversBills },
              { value: "payments", label: TAX_POT.coversPayments },
            ]}
            value={pot.payments ? "payments" : "bills"}
            onValueChange={(value) => void saveCovers(value === "payments")}
          />
          <div>
            <p className={text()} id="tax-pot-covers-hint">
              {TAX_POT.coversHint}
            </p>
            <output
              className={text()}
              data-testid="tax-pot-covers-status"
              id="tax-pot-covers-status"
            >
              {coversResult === "saved" ? TAX_POT.coversSaved : null}
            </output>
          </div>
          {coversResult === "failed" ? (
            <InlineAlert data-testid="tax-pot-covers-error" id="tax-pot-covers-error" tone="danger">
              {TAX_POT.coversFailed}
            </InlineAlert>
          ) : null}
        </div>
        <div className={fieldStyle()}>
          {pot.choices.length === 0 ? (
            <p className={text()} data-testid="tax-pot-no-choices" id="tax-pot-no-choices">
              {TAX_POT.noChoices}
            </p>
          ) : (
            <FormField
              hint={pot.account ? undefined : TAX_POT.noAccount}
              id="tax-pot-account"
              label={TAX_POT.account}
            >
              {(control) => (
                <Select
                  {...controlProps(control)}
                  data-testid="tax-pot-account"
                  disabled={saving}
                  onChange={(event) => {
                    setPicked(event.target.value);
                    setStatusNote(null);
                    setError(null);
                  }}
                  options={taxPotOptions(pot)}
                  value={chosen}
                />
              )}
            </FormField>
          )}
          {chosen === saved ? null : (
            <Button
              className={saveButton()}
              data-testid="tax-pot-save"
              id="tax-pot-save"
              pending={saving}
              size="sm"
              variant="secondary"
              onClick={() => void save()}
            >
              {chosen === "" ? TAX_POT.remove : TAX_POT.save}
            </Button>
          )}
          {error ? (
            <InlineAlert data-testid="tax-pot-error" id="tax-pot-error" tone="danger">
              {error}
            </InlineAlert>
          ) : null}
          {statusNote ? (
            <output
              className={text()}
              data-testid="tax-pot-status"
              id="tax-pot-status"
              ref={statusRef}
              tabIndex={-1}
            >
              {statusNote}
            </output>
          ) : null}
        </div>
        {rows.length > 0 ? (
          <div className={group()}>
            <h3 className={subtitle()} id="tax-pot-bills">
              {headings.rows}
            </h3>
            <DataList
              items={rows.map(({ id, label, lines, value }) => ({
                id,
                label,
                secondary: lines.map((line) => (
                  <span className={numeric()} key={line}>
                    {line}
                  </span>
                )),
                value,
                valueProps: { fractionDigits: 0 },
              }))}
              labelledBy="tax-pot-bills"
            />
          </div>
        ) : null}
        {notes.length > 0 ? (
          <div className={group()} data-testid="tax-pot-notes" id="tax-pot-notes">
            {notes.map((note) => (
              <p className={text()} key={note}>
                {note}
              </p>
            ))}
          </div>
        ) : null}
        {about.length > 0 ? (
          <CollapsibleDrawer title={TAX_POT.about} variant="quiet">
            <div className={group()}>
              {about.map((note) => (
                <p className={text()} key={note}>
                  {note}
                </p>
              ))}
            </div>
          </CollapsibleDrawer>
        ) : null}
      </div>
    </Card>
  );
};
