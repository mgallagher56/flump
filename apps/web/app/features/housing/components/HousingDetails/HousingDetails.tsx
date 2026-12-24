import { EDITOR, HOUSING_FORM, housingFormWords, housingTenureLabel } from "@flump/copy/budget";
import { Button, CurrencyInput, controlProps, Dialog, FormActions, FormField } from "@repo/ui";
import { useEffect, useState } from "react";
import type { FC, FormEvent } from "react";
import { housingDetails } from "./HousingDetails.styles";

export type HousingTenure = "renting" | "mortgage" | "own_outright" | "living_with_family" | null;

export interface HousingDetailsProps {
  /** How the user pays for housing, from their saved details. Null when not said yet. */
  housingStatus: HousingTenure;
  /**
   * The saved monthly amount, to fill the form. Never shown here: the budget's linked housing line
   * reads it, or the page offers to add it (audit slice 5 removed the "Saved in your details" hint).
   */
  savedAmount?: number | null;
  /** Saves the monthly amount to the profile. */
  onSave: (monthly: number) => Promise<void>;
}

/** The short tenure word for the housing row in "Where your money goes". */
export { housingTenureLabel };

/**
 * Housing inside the budget's housing row (E16 R2-6). The row's amount is the one housing figure
 * on the page; this line says where the saved figure lives and opens its form in a dialog, so no
 * form sits in the page and the amount is not shown twice. Facts only: no share, target or status
 * colour.
 */
export const HousingDetails: FC<HousingDetailsProps> = ({
  housingStatus,
  savedAmount = null,
  onSave,
}) => {
  const slots = housingDetails();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState<number | null>(savedAmount);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    if (!open) {
      setAmount(savedAmount);
    }
  }, [savedAmount, open]);

  const copy = housingFormWords(housingStatus, savedAmount !== null && savedAmount > 0);
  if (!copy) {
    return null;
  }
  const text = copy.text;
  const valid = amount !== null && (copy.allowZero ? amount >= 0 : amount > 0);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    // Save stays enabled, as in every sheet (RC-12); a missing amount is explained on press.
    if (!valid || amount === null) {
      setError(HOUSING_FORM.amountProblem(copy.allowZero));
      return;
    }
    setSaving(true);
    setError(undefined);
    try {
      await onSave(amount);
      setOpen(false);
    } catch {
      setError(HOUSING_FORM.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={slots.root} data-testid="housing-details" id="housing-details">
      <p className={slots.text}>{text}</p>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          setError(undefined);
          setOpen(true);
        }}
      >
        {copy.action}
      </Button>
      <Dialog
        description={copy.saves}
        open={open}
        size="sm"
        title={copy.action}
        onOpenChange={setOpen}
      >
        <form className={slots.form} onSubmit={(event) => void submit(event)}>
          <FormField error={error} hint={copy.hint} label={copy.field}>
            {(field) => (
              <CurrencyInput
                {...controlProps(field)}
                min={0}
                value={amount}
                onValueChange={(value) => setAmount(value)}
              />
            )}
          </FormField>
          <FormActions>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {EDITOR.cancel}
            </Button>
            <Button pending={saving} type="submit">
              {EDITOR.save}
            </Button>
          </FormActions>
        </form>
      </Dialog>
    </div>
  );
};
