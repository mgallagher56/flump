import {
  TAX_POT,
  taxPotAbout,
  taxPotBillLabel,
  taxPotBillNote,
  taxPotCaption,
  taxPotNotes,
  taxPotOptions,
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
  Select,
  StatusBadge,
} from "@repo/ui";
import { useLayoutEffect, useRef, useState } from "react";
import type { FC } from "react";
import {
  body,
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
}

/**
 * The tax pot on Self Assessment (UK), which the phone's `TaxPotCard` matches. The engine works
 * everything out and `@flump/copy/taxPot` words it; the ruling is in
 * docs/audit/plans/decisions/2026-12-22-tax-pot.md. The account is saved on Save only.
 */
export const TaxPotCard: FC<TaxPotCardProps> = ({ pot, currentTaxYear, onSave }) => {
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
          <p className={text()}>{TAX_POT.intro}</p>
        </div>
        {pot.monthly === null ? null : (
          <div className={group()} data-testid="tax-pot-monthly" id="tax-pot-monthly">
            <span className={figureLabel()}>
              {TAX_POT.monthly}
              <StatusBadge size="sm" variant="neutral">
                {TAX_POT.estimate}
              </StatusBadge>
            </span>
            <Money fractionDigits={0} size="lg" value={pot.monthly} />
            {caption ? <p className={text()}>{caption}</p> : null}
          </div>
        )}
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
        {pot.bills.length > 0 ? (
          <div className={group()}>
            <h3 className={subtitle()} id="tax-pot-bills">
              {TAX_POT.bills}
            </h3>
            <DataList
              items={pot.bills.map((bill) => ({
                id: bill.taxYear,
                label: taxPotBillLabel(bill),
                secondary: <span className={numeric()}>{taxPotBillNote(bill, pot.account)}</span>,
                value: bill.bill,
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
