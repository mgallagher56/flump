import { PAST_POT_MONTHLY } from "@flump/copy/accountForms";
import { accountFieldSet, POT_STATUS_OPTIONS } from "@flump/finance-engine";
import {
  Button,
  CurrencyInput,
  controlProps,
  Dialog,
  FormActions,
  FormField,
  formFieldRowRecipe,
  Icon,
  InlineAlert,
  PercentInput,
  RadioCardGroup,
  TextInput,
} from "@repo/ui";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import type { FC, FormEvent, ReactNode } from "react";
import { useFetcher } from "react-router";
import { HeldBeforeField } from "~/features/accounts/components/HeldBeforeField/HeldBeforeField";
import { useFetcherOutcome } from "~/features/feedback/hooks/useFetcherOutcome";
import { useFormCheck } from "../../../../hooks/useFormCheck";
import { accountForm, providerField } from "./AddPensionAccountDialog.styles";

export interface AddPensionAccountDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /**
   * Optional trigger rendered beside the dialog. The caller wires its `onClick` to open the
   * dialog. There is no default trigger: the page header owns "Add pension pot".
   */
  triggerButton?: ReactNode;
  /** Self-employed: the monthly amount is not said to be on top of an employer's. */
  paysOwnPension?: boolean;
}

const COMMON_PROVIDERS = [
  "Nest",
  "Aviva",
  "Scottish Widows",
  "The People's Pension",
  "Legal & General",
  "Vanguard SIPP",
  "Hargreaves Lansdown SIPP",
  "AJ Bell",
  "Standard Life",
  "Fidelity",
];

interface PotFormProps {
  onClose: () => void;
  paysOwnPension: boolean;
}

/** Mounted only while the dialog is open, so the fields start empty each time. */
const PotForm: FC<PotFormProps> = ({ onClose, paysOwnPension }) => {
  const fetcher = useFetcher();
  // The dialog closes only once the save lands, so a refused save keeps what was typed.
  const saveOutcome = useFetcherOutcome(fetcher, { onSuccess: onClose });

  const [name, setName] = useState("");
  const [balance, setBalance] = useState<number | null>(null);
  const [heldBefore, setHeldBefore] = useState(true);
  // Blank by default: no rate means the page asks for one, never an assumed figure.
  const [interestRate, setInterestRate] = useState<number | null>(null);
  const [isCurrent, setIsCurrent] = useState(true);
  const [monthlyContribution, setMonthlyContribution] = useState<number | null>(null);
  // The labels come from the one field set for a pension, shared with the Accounts dialog.
  const fieldSet = accountFieldSet({ type: "Pension" });

  // The add button stays on, as in every pop-up (RC-12): a missing name is said on press.
  const { formRef, check, shown } = useFormCheck();
  const nameMissing = name.trim().length === 0;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    check();
    if (nameMissing || saveOutcome.pending) {
      return;
    }
    const monthly = isCurrent ? monthlyContribution : null;
    saveOutcome.begin();
    void fetcher.submit(
      {
        intent: "createPensionAccount",
        name: name.trim(),
        balance: balance === null ? "0" : String(balance),
        ...(!heldBefore && { heldBefore: "false" }),
        interestRate: interestRate === null ? "" : String(interestRate),
        isCurrent: String(isCurrent),
        monthlyContribution: monthly === null ? "" : String(monthly),
      },
      { method: "POST", action: "/app/pension" },
    );
  };

  return (
    <form ref={formRef} className={accountForm()} noValidate onSubmit={submit}>
      <FormField
        error={shown(nameMissing ? "Enter a name for the pot." : undefined)}
        hint="The workplace pension, personal pension or self-invested personal pension (SIPP) this pot is in."
        label="Pot or provider name"
        required
      >
        {(field) => (
          <>
            <TextInput
              {...controlProps(field)}
              className={providerField()}
              list="pension-provider-suggestions"
              suffix={<Icon icon={ChevronDown} size="sm" />}
              placeholder="For example, Nest workplace pension or Vanguard SIPP"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <datalist id="pension-provider-suggestions">
              {COMMON_PROVIDERS.map((provider) => (
                <option key={provider} value={provider} />
              ))}
            </datalist>
          </>
        )}
      </FormField>

      <RadioCardGroup
        legend="Pot status"
        name="pot-status"
        options={POT_STATUS_OPTIONS}
        value={isCurrent ? "current" : "past"}
        onValueChange={(next) => {
          const current = next === "current";
          setIsCurrent(current);
          if (!current) {
            setMonthlyContribution(null);
          }
        }}
      />

      <div className={formFieldRowRecipe()}>
        <FormField label="Current value">
          {(field) => (
            <CurrencyInput
              {...controlProps(field)}
              min={0}
              value={balance}
              onValueChange={setBalance}
            />
          )}
        </FormField>
        <FormField label={fieldSet.interestRate?.label ?? "Assumed growth a year (optional)"}>
          {(field) => (
            <PercentInput
              {...controlProps(field)}
              max={25}
              min={0}
              value={interestRate}
              onValueChange={setInterestRate}
            />
          )}
        </FormField>
      </div>

      <HeldBeforeField checked={heldBefore} type="Pension" onChange={setHeldBefore} />

      <FormField
        hint={
          isCurrent
            ? `${paysOwnPension ? "" : "Paid into this pot on top of any workplace contributions from salary. "}${fieldSet.monthlyContribution?.hint ?? ""}`
            : PAST_POT_MONTHLY
        }
        label={fieldSet.monthlyContribution?.label ?? "Extra paid in each month (optional)"}
      >
        {(field) => (
          <CurrencyInput
            {...controlProps(field)}
            disabled={!isCurrent}
            min={0}
            placeholder={isCurrent ? "None" : "None for past pots"}
            value={isCurrent ? monthlyContribution : null}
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
          Add pot
        </Button>
      </FormActions>
    </form>
  );
};

export const AddPensionAccountDialog: FC<AddPensionAccountDialogProps> = ({
  isOpen,
  onClose,
  triggerButton,
  paysOwnPension = false,
}) => (
  <>
    {triggerButton}
    <Dialog
      id="pension-account-dialog"
      open={isOpen}
      title="Add a pension pot"
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      {isOpen && <PotForm paysOwnPension={paysOwnPension} onClose={onClose} />}
    </Dialog>
  </>
);
