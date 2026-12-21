import { zeroAmount } from "@flump/format";
import { Button, CurrencyInput, controlProps, Dialog, FormField } from "@repo/ui";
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

export const HOUSING_SAVE_ERROR = "We could not save that. Nothing has changed. Try again.";

/** The short tenure word for the housing row in "Where your money goes". */
export function housingTenureLabel(status: HousingTenure): string | undefined {
  switch (status) {
    case "renting":
      return "Renting";
    case "mortgage":
      return "Mortgage";
    case "own_outright":
      return "Own outright";
    case "living_with_family":
      return "Living with family or friends";
    default:
      return undefined;
  }
}

interface Copy {
  text: string;
  action?: string;
  field?: string;
  /** Says whose cost the amount is: the person's own, which the budget counts at 100%. */
  hint?: string;
  /** The dialog's description: what Save stores (P64). */
  saves?: string;
  /** £0 is a real answer when living with family or friends. */
  allowZero?: boolean;
}

/** The saved rent is the whole rent; a shared rent's share is set on the budget's rent line. */
const OWN_SHARE_HINT =
  "The whole rent for your home. If you share it, mark the rent line joint in Edit budget.";
/** Shown on Save when the amount is missing, or £0 where £0 is not an answer. */
const housingAmountError = (allowZero: boolean | undefined): string =>
  allowZero
    ? `Enter an amount. ${zeroAmount()} is fine.`
    : `Enter an amount more than ${zeroAmount()}.`;

function copyFor(status: HousingTenure, hasAmount: boolean): Copy | null {
  switch (status) {
    case "renting":
      return {
        text: "Your rent is saved in your details and used across Flump.",
        action: "Edit your rent",
        field: "Rent each month",
        hint: OWN_SHARE_HINT,
        saves: "Saves your rent to your details.",
      };
    case "living_with_family":
      return {
        text: "You live with family or friends. What you pay towards the household is saved in your details.",
        action: "Edit what you pay",
        field: "What you pay each month",
        saves: "Saves what you pay to your details.",
        allowZero: true,
      };
    // A mortgage row links to the mortgage page itself, so it opens no panel.
    case "mortgage":
    case "own_outright":
      return null;
    default:
      return {
        text: hasAmount
          ? "Your rent is saved in your details and used across Flump."
          : "Add your rent to your details so Flump can use it across the app.",
        action: hasAmount ? "Edit your rent" : "Add your rent",
        field: "Rent each month",
        hint: OWN_SHARE_HINT,
        saves: "Saves your rent to your details.",
      };
  }
}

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

  const copy = copyFor(housingStatus, savedAmount !== null && savedAmount > 0);
  if (!copy) {
    return null;
  }
  const text = copy.text;
  const valid = amount !== null && (copy.allowZero ? amount >= 0 : amount > 0);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    // Save stays enabled, as in every sheet (RC-12); a missing amount is explained on press.
    if (!valid || amount === null) {
      setError(housingAmountError(copy.allowZero));
      return;
    }
    setSaving(true);
    setError(undefined);
    try {
      await onSave(amount);
      setOpen(false);
    } catch {
      setError(HOUSING_SAVE_ERROR);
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

      {copy.field ? (
        <Dialog
          description={copy.saves}
          open={open}
          size="sm"
          title={copy.action ?? "Housing"}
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
            {/* The one sheet footer (RC-12): Save full width above Cancel on a phone. */}
            <div className={slots.footer}>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button disabled={saving} type="submit">
                {saving ? "Saving…" : "Save"}
              </Button>
            </div>
          </form>
        </Dialog>
      ) : null}
    </div>
  );
};
