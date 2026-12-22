import { ACCOUNT_FORM } from "@flump/copy/accountForms";
import { Switch } from "@repo/ui";
import type { FC } from "react";

export interface ChildMoneyFieldProps {
  /** The switch as the person set it. */
  checked: boolean;
  /** A Junior ISA: always a child's money, so the switch shows on and cannot be turned off. */
  fixedOn: boolean;
  onChange: (checked: boolean) => void;
}

/**
 * "This is a child's money", for every form that adds or edits a savings or investment account.
 * The parent shows it only when the account's field set takes the mark (`accountFieldSet`).
 */
export const ChildMoneyField: FC<ChildMoneyFieldProps> = ({ checked, fixedOn, onChange }) => (
  <Switch
    checked={fixedOn || checked}
    data-testid="account-child-money"
    disabled={fixedOn}
    hint={fixedOn ? ACCOUNT_FORM.childMoneyJuniorIsa : ACCOUNT_FORM.childMoneyHint}
    label={ACCOUNT_FORM.childMoney}
    name="childMoney"
    onChange={(event) => onChange(event.target.checked)}
  />
);
