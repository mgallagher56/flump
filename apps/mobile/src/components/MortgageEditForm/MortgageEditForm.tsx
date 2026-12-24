import { ACCOUNT_FORM, FIX_FIELDS } from "@flump/copy/accountForms";
import { DETAILS, EDIT_MORTGAGE, FIGURES, MORTGAGE } from "@flump/copy/mortgage";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { amountProblem, validateAccountForm } from "../../features/accounts/accountFormModel";
import type { AccountFormErrors, AccountFormField } from "../../features/accounts/accountFormModel";
import { typedPayment } from "../../features/mortgage/mortgageEditModel";
import type { MortgageEdit } from "../../features/mortgage/mortgageEditModel";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { HomeEquityLine } from "../HomeEquityLine/HomeEquityLine";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Money } from "../Money/Money";
import { OptionList } from "../OptionList/OptionList";
import { PercentInput } from "../PercentInput/PercentInput";
import { SelectField } from "../SelectField/SelectField";
import { Text } from "../Text/Text";
import { WholeNumberInput } from "../WholeNumberInput/WholeNumberInput";
import { createStyles } from "./MortgageEditForm.styles";

export interface MortgageEditFormProps {
  isBtl: boolean;
  accounts: ReadonlyArray<{ value: string; label: string }>;
  accountId: string;
  onSelectAccount: (id: string) => void;
  saved: MortgageEdit;
  mortgageType: "repayment" | "interest-only";
  properties: ReadonlyArray<{ id: string; name: string }> | null;
  homeSharePercent: number | null;
  mortgageSharePercent: number | null;
  offline?: boolean;
  savesLater?: boolean;
  onSave: (
    opened: MortgageEdit,
    edit: MortgageEdit,
  ) => Promise<{ message: string; mortgageStored: boolean } | null>;
  onAlert?: () => void;
  onCancel: () => void;
  testID?: string;
}

type Figure =
  | "balance"
  | "interestRate"
  | "monthlyContribution"
  | "termYears"
  | "termExtraMonths"
  | "homeValue";

const TYPE_OPTIONS = [
  { value: "repayment", label: DETAILS.repayment },
  { value: "interest-only", label: DETAILS.interestOnly },
] as const;

const numberOrNull = (text: string): number | null => (text === "" ? null : Number(text));

const withField = (
  fields: ReadonlySet<AccountFormField>,
  field: AccountFormField,
  on: boolean,
): ReadonlySet<AccountFormField> => {
  const next = new Set(fields);
  if (on) {
    next.add(field);
  } else {
    next.delete(field);
  }
  return next;
};
export function MortgageEditForm({
  isBtl,
  accounts,
  accountId,
  onSelectAccount,
  saved,
  mortgageType,
  properties,
  homeSharePercent,
  mortgageSharePercent,
  offline = false,
  savesLater = false,
  onSave,
  onAlert,
  onCancel,
  testID = "mortgage-edit",
}: MortgageEditFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [opened, setOpened] = useState(saved);
  const [edit, setEdit] = useState(saved);
  const [unread, setUnread] = useState<ReadonlySet<AccountFormField>>(new Set());
  const [belowZero, setBelowZero] = useState<ReadonlySet<AccountFormField>>(new Set());
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const { mortgage } = edit;
  const shownType =
    mortgage.repaymentType === "repayment" || mortgage.repaymentType === "interest-only"
      ? mortgage.repaymentType
      : mortgageType;

  const fields: ReadonlyArray<AccountFormField> = [
    "balance",
    "interestRate",
    ...(isBtl
      ? []
      : (["termYears", "termExtraMonths", "fixedRateEndDate", "monthlyContribution"] as const)),
    ...(properties ? [] : (["homeValue"] as const)),
  ];
  const found = validateAccountForm({
    state: mortgage,
    editing: true,
    showsJoint: false,
    unread,
    belowZero,
    homeValue: edit.homeValue,
  });
  const problems: AccountFormErrors = Object.fromEntries(
    fields.flatMap((field) => (found[field] ? [[field, found[field]]] : [])),
  );
  const invalid = Object.keys(problems).length > 0;
  const errors = tried ? problems : {};
  const shownAlert = alert === FIX_FIELDS && !invalid ? null : alert;

  const change = (next: Partial<MortgageEdit["mortgage"]>) =>
    setEdit((was) => ({ ...was, mortgage: { ...was.mortgage, ...next } }));
  const setFigure = (field: Figure) => (value: number | null, text: string) => {
    if (field === "homeValue") {
      setEdit((was) => ({ ...was, homeValue: value }));
    } else {
      change({ [field]: value === null ? "" : String(value) });
    }
    setUnread((was) => withField(was, field, value === null && text.trim() !== ""));
    setBelowZero((was) => withField(was, field, amountProblem(value, text) === "belowZero"));
  };

  const fail = (message: string) => {
    setAlert(message);
    onAlert?.();
  };
  const submit = async () => {
    if (saving || offline) {
      return;
    }
    setTried(true);
    if (invalid) {
      fail(FIX_FIELDS);
      return;
    }
    setAlert(null);
    setSaving(true);
    const refused = await onSave(opened, edit);
    setSaving(false);
    if (refused) {
      if (refused.mortgageStored) {
        setOpened((was) => ({ ...edit, homeValue: was.homeValue }));
      }
      fail(refused.message);
    }
  };

  const money = (
    field: "balance" | "monthlyContribution" | "homeValue",
    label: string,
    hint: string,
    id: string,
  ) => (
    <FormField label={label} hint={hint} error={errors[field]}>
      <CurrencyInput
        value={field === "homeValue" ? edit.homeValue : numberOrNull(mortgage[field])}
        onValueChange={setFigure(field)}
        accessibilityLabel={label}
        editable={!saving}
        testID={`${testID}-${id}`}
      />
    </FormField>
  );
  const whole = (field: "termYears" | "termExtraMonths", label: string, id: string) => (
    <FormField
      label={label}
      hint={field === "termYears" ? EDIT_MORTGAGE.savedOnAccount : undefined}
      error={errors[field]}
    >
      <WholeNumberInput
        value={numberOrNull(mortgage[field])}
        onValueChange={setFigure(field)}
        accessibilityLabel={label}
        editable={!saving}
        testID={`${testID}-${id}`}
      />
    </FormField>
  );

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {isBtl ? EDIT_MORTGAGE.titleBtl : EDIT_MORTGAGE.title}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : savesLater ? (
        <InlineAlert tone="info" message={OFFLINE_EDITS.formNote} testID={`${testID}-later`} />
      ) : null}
      {shownAlert ? (
        <InlineAlert
          message={shownAlert}
          haptic={shownAlert !== FIX_FIELDS}
          testID={`${testID}-alert`}
        />
      ) : null}
      <FormField label={MORTGAGE.account}>
        <SelectField
          label={MORTGAGE.account}
          options={accounts}
          value={accountId}
          onChange={onSelectAccount}
          editable={!saving}
          testID={`${testID}-account`}
        />
      </FormField>
      {money("balance", FIGURES.balance, EDIT_MORTGAGE.savedOnAccount, "balance")}
      <FormField label={FIGURES.rate} error={errors.interestRate}>
        <PercentInput
          value={numberOrNull(mortgage.interestRate)}
          onValueChange={setFigure("interestRate")}
          accessibilityLabel={FIGURES.rate}
          editable={!saving}
          testID={`${testID}-rate`}
        />
      </FormField>
      {isBtl ? null : (
        <>
          {whole("termYears", FIGURES.yearsLeft, "years")}
          {whole("termExtraMonths", EDIT_MORTGAGE.months, "months")}
          <FormField label={EDIT_MORTGAGE.fixedRateEnds} error={errors.fixedRateEndDate}>
            <DateField
              label={EDIT_MORTGAGE.fixedRateEnds}
              value={mortgage.fixedRateEndDate}
              onValueChange={(next) => {
                change({ fixedRateEndDate: next.iso ?? "" });
                setUnread((was) =>
                  withField(was, "fixedRateEndDate", next.iso === null && !next.blank),
                );
              }}
              clearable
              editable={!saving}
              testID={`${testID}-fixed-rate`}
            />
          </FormField>
          {money("monthlyContribution", FIGURES.payment, EDIT_MORTGAGE.paymentNote, "payment")}
        </>
      )}
      {properties ? (
        properties.length > 0 ? (
          <FormField
            label={ACCOUNT_FORM.whichProperty}
            hint={isBtl ? FIGURES.ambiguousRental : FIGURES.ambiguousHome}
          >
            <SelectField
              label={ACCOUNT_FORM.whichProperty}
              options={[
                { value: "", label: ACCOUNT_FORM.notLinked },
                ...properties.map((p) => ({ value: p.id, label: p.name })),
              ]}
              value={edit.propertyId}
              onChange={(propertyId) => setEdit((was) => ({ ...was, propertyId }))}
              editable={!saving}
              testID={`${testID}-property`}
            />
          </FormField>
        ) : (
          <Text textStyle="body.sm" color="secondary">
            {isBtl ? FIGURES.ambiguousRental : FIGURES.ambiguousHome}
          </Text>
        )
      ) : (
        <>
          {money(
            "homeValue",
            isBtl ? EDIT_MORTGAGE.propertyWorth : EDIT_MORTGAGE.homeWorth,
            isBtl ? EDIT_MORTGAGE.propertyWorthNote : EDIT_MORTGAGE.homeWorthNote,
            "home-value",
          )}
          <HomeEquityLine
            homeValue={edit.homeValue}
            homeSharePercent={homeSharePercent}
            mortgageBalance={numberOrNull(mortgage.balance)}
            mortgageSharePercent={mortgageSharePercent}
            testID={`${testID}-equity`}
          />
        </>
      )}
      <OptionList
        label={DETAILS.repaymentType}
        options={TYPE_OPTIONS}
        value={shownType}
        onChange={(type) =>
          change({
            repaymentType: type === mortgageType ? opened.mortgage.repaymentType : type,
          })
        }
        busy={saving}
        testID={`${testID}-type`}
      />
      {isBtl || Number(mortgage.monthlyContribution) > 0 ? null : (
        <View style={styles.estimate} testID={`${testID}-estimate`}>
          <Text textStyle="label.md" color="secondary">
            {EDIT_MORTGAGE.paymentEstimate}
          </Text>
          <Money value={typedPayment(mortgage, shownType)} size="md" />
        </View>
      )}
      <View style={styles.actions}>
        <Button
          label={EDIT_MORTGAGE.save}
          pending={saving}
          disabled={offline}
          testID={`${testID}-save`}
          onPress={() => void submit()}
        />
        <Button
          label={EDIT_MORTGAGE.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}
