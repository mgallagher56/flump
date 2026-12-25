import { heldBeforeWords } from "@flump/copy/accountForms";
import { heldBeforeKind } from "@flump/finance-engine";
import { Switch } from "@repo/ui";
import type { FC } from "react";

export interface HeldBeforeFieldProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** The account's type, which picks the words: money, a debt, a home or money owed to them. */
  type: string | null | undefined;
  /** The account is saved already, so the words are about when it was added. */
  editing?: boolean;
  /** The field's own name, for a form that shows it twice. */
  name?: string;
}

/**
 * "I already had this money before this month", for every form that adds or edits an account. Off
 * makes its whole balance a change in net worth in the month it was added, such as a bonus.
 */
export const HeldBeforeField: FC<HeldBeforeFieldProps> = ({
  checked,
  onChange,
  type,
  editing = false,
  name = "heldBefore",
}) => {
  const { label, hint } = heldBeforeWords(heldBeforeKind(type), editing);
  return (
    <Switch
      checked={checked}
      data-testid={`account-${name}`}
      hint={hint}
      label={label}
      name={name}
      onChange={(event) => onChange(event.target.checked)}
    />
  );
};
