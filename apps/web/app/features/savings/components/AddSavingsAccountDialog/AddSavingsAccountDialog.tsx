import {
  accountFieldSet,
  DEFAULT_JOINT_SHARE_PERCENT,
  describeJointWholeValue,
  INVESTMENT_RISK_NOTICE,
  resolveSharePercent,
} from "@flump/finance-engine";
import type { AccountOwnership } from "@flump/finance-engine";
import {
  Button,
  CurrencyInput,
  controlProps,
  Dialog,
  FormActions,
  FormField,
  InfoTip,
  InlineAlert,
  PercentInput,
  Select,
  TextInput,
} from "@repo/ui";
import { useState } from "react";
import type { FC, FormEvent } from "react";
import { useFetcher } from "react-router";
import { ChildMoneyField } from "~/features/accounts/components/ChildMoneyField/ChildMoneyField";
import { HeldBeforeField } from "~/features/accounts/components/HeldBeforeField/HeldBeforeField";
import { JointOwnershipFields } from "~/features/accounts/components/JointOwnershipFields/JointOwnershipFields";
import { savingsKindGroupsFor, savingsKindFromValue } from "~/features/accounts/savingsKinds";
import { useFetcherOutcome } from "~/features/feedback/hooks/useFetcherOutcome";
import { useUkRules } from "~/hooks/useUkRules";
import { accountForm, fieldRow } from "./AddSavingsAccountDialog.styles";

export interface AddSavingsAccountDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Show sole/joint ownership and share controls for sole/new accounts (profile preference). */
  partnerMode?: boolean;
}

/** InfoTip descriptions the fields name in aria-describedby (owner item 23). */
const RETURN_INFO_ID = "savings-account-return-info";
const MONTHLY_INFO_ID = "savings-account-monthly-info";

interface AccountFormProps {
  onClose: () => void;
  partnerMode?: boolean;
}

/** Mounted only while the dialog is open, so the fields start empty each time. */
const AccountForm: FC<AccountFormProps> = ({ onClose, partnerMode = false }) => {
  const fetcher = useFetcher();
  // The dialog closes only once the save lands, so a refused save keeps what was typed.
  const saveOutcome = useFetcherOutcome(fetcher, { onSuccess: onClose });
  const ukRules = useUkRules();

  const [name, setName] = useState("");
  // One choice names the kind, and with it the stored type and subtype. None is chosen to start.
  const [kindValue, setKindValue] = useState("");
  const kind = savingsKindFromValue(kindValue);
  const isInvestment = kind?.type === "Investment";
  // The fields for the chosen kind (the same set the Accounts dialog shows): a saver that is not
  // an ISA can be joint here too (SD-8).
  const fieldSet = accountFieldSet({
    type: kind?.type ?? "Saving",
    name,
    accountSubtype: kind?.subtype ?? "",
  });
  // A Junior ISA is always a child's money; any other savings account is when its switch is on.
  const [childMoney, setChildMoney] = useState(false);
  const childMoneyFixedOn = fieldSet.childMoney?.fixedOn === true;
  const [ownership, setOwnership] = useState<AccountOwnership>("sole");
  const [sharePercent, setSharePercent] = useState<number | null>(DEFAULT_JOINT_SHARE_PERCENT);
  const effectiveOwnership: AccountOwnership =
    fieldSet.joint && ownership === "joint" ? "joint" : "sole";
  const shareToSave = resolveSharePercent(effectiveOwnership, sharePercent);
  const [balance, setBalance] = useState<number | null>(null);
  const [heldBefore, setHeldBefore] = useState(true);
  // A joint account's balance is the whole of it, and says so beside the field (decision 9 A).
  const jointNote = describeJointWholeValue(
    { type: kind?.type ?? "Saving", ownership: effectiveOwnership, sharePercent: shareToSave },
    "balance",
  );
  // No assumed defaults: a new account starts with an empty rate and monthly amount, and empty
  // fields are saved as "not set" rather than 0.
  const [interestRate, setInterestRate] = useState<number | null>(null);
  const [monthlyContribution, setMonthlyContribution] = useState<number | null>(null);

  const canSave = name.trim().length > 0 && kind !== null;
  // The add button stays enabled, as in every sheet (RC-12, P28): a missing field is named on press.
  const [showErrors, setShowErrors] = useState(false);
  const nameError =
    showErrors && name.trim().length === 0 ? "Enter a name for the account." : undefined;
  const kindError = showErrors && kind === null ? "Choose the kind of account." : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (saveOutcome.pending) {
      return;
    }
    if (!canSave || !kind) {
      setShowErrors(true);
      return;
    }

    saveOutcome.begin();
    void fetcher.submit(
      {
        intent: "createSavingsAccount",
        name: name.trim(),
        type: kind.type,
        accountSubtype: kind.subtype,
        ...((childMoneyFixedOn || childMoney) && { childMoney: "true" }),
        ...(effectiveOwnership === "joint" && {
          ownership: effectiveOwnership,
          ...(shareToSave !== null && { sharePercent: String(shareToSave) }),
        }),
        balance: String(Number(balance) || 0),
        ...(!heldBefore && { heldBefore: "false" }),
        interestRate: interestRate === null ? "" : String(interestRate),
        monthlyContribution: monthlyContribution === null ? "" : String(monthlyContribution),
      },
      { method: "POST", action: "/app/savings" },
    );
  };

  return (
    <form className={accountForm()} noValidate onSubmit={submit}>
      <FormField error={nameError} label="Account name" required>
        {(field) => (
          <TextInput
            {...controlProps(field)}
            // Short enough to show whole in a 320px field (P44).
            placeholder="For example, Easy access"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </FormField>

      <FormField error={kindError} label="Kind of account" required>
        {(field) => (
          <Select
            {...controlProps(field)}
            placeholder="Choose the kind of account"
            value={kindValue}
            onChange={(e) => setKindValue(e.target.value)}
          >
            {savingsKindGroupsFor(ukRules).map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.kinds.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        )}
      </FormField>

      <ChildMoneyField checked={childMoney} fixedOn={childMoneyFixedOn} onChange={setChildMoney} />

      <div className={fieldRow()}>
        <FormField hint={jointNote ?? undefined} label="Current balance">
          {(field) => (
            <CurrencyInput {...controlProps(field)} value={balance} onValueChange={setBalance} />
          )}
        </FormField>
        <FormField
          // The risk line stays visible (fixed wording); only the explanation moves to the "i".
          hint={isInvestment ? INVESTMENT_RISK_NOTICE : undefined}
          label={isInvestment ? "Estimated annual return (%)" : "Interest rate (AER)"}
          labelAddon={
            isInvestment ? (
              <InfoTip descriptionId={RETURN_INFO_ID} term="Estimated annual return">
                An estimate used for projections.
              </InfoTip>
            ) : undefined
          }
        >
          {(field) => (
            <PercentInput
              {...controlProps(field)}
              aria-describedby={
                [isInvestment ? RETURN_INFO_ID : undefined, field.describedBy]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
              max={100}
              min={0}
              value={interestRate}
              onValueChange={setInterestRate}
            />
          )}
        </FormField>
      </div>

      <HeldBeforeField checked={heldBefore} type={kind?.type} onChange={setHeldBefore} />

      {fieldSet.joint && (partnerMode || ownership === "joint") ? (
        <JointOwnershipFields
          ownership={ownership}
          sharePercent={sharePercent}
          onOwnershipChange={setOwnership}
          onSharePercentChange={setSharePercent}
        />
      ) : null}

      <FormField
        label="Saved each month"
        labelAddon={
          <InfoTip descriptionId={MONTHLY_INFO_ID} term="Saved each month">
            What you put into this account each month.
          </InfoTip>
        }
      >
        {(field) => (
          <CurrencyInput
            {...controlProps(field)}
            aria-describedby={[field.describedBy, MONTHLY_INFO_ID].filter(Boolean).join(" ")}
            value={monthlyContribution}
            onValueChange={setMonthlyContribution}
          />
        )}
      </FormField>

      {saveOutcome.error ? <InlineAlert tone="danger">{saveOutcome.error}</InlineAlert> : null}

      <FormActions>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button pending={saveOutcome.pending} type="submit">
          Add account
        </Button>
      </FormActions>
    </form>
  );
};

export const AddSavingsAccountDialog: FC<AddSavingsAccountDialogProps> = ({
  isOpen,
  onClose,
  partnerMode = false,
}) => (
  <Dialog
    id="savings-account-dialog"
    open={isOpen}
    title="Add a savings account"
    onOpenChange={(open) => {
      if (!open) {
        onClose();
      }
    }}
  >
    {isOpen && <AccountForm partnerMode={partnerMode} onClose={onClose} />}
  </Dialog>
);
