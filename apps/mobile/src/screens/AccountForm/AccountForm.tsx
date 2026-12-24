import {
  ACCOUNT_FORM,
  DELETE_ACCOUNT,
  FIX_FIELDS,
  heldBeforeWords,
  PAST_POT_MONTHLY,
} from "@flump/copy/accountForms";
import { ACCOUNT, ACCOUNTS, TYPE_LABEL } from "@flump/copy/accounts";
import {
  accountFormSections,
  describeJointLiabilityNotice,
  describeJointWholeValue,
  heldBeforeKind,
  HOME_FORM_COPY,
  homeEquityOwed,
  HOME_FORM_TYPE,
  HOME_FORM_TYPE_LABEL,
  homeFormSections,
  isHomeFormAccountType,
  MORTGAGE_REPAYMENT_OPTIONS,
  OWNERSHIP_OPTIONS,
  PROPERTY_SUBTYPE_OPTIONS,
  STUDENT_LOAN_PLAN_OPTIONS,
} from "@flump/finance-engine/account-form";
import type {
  ACCOUNT_FORM_TYPES,
  AccountFormSectionId,
  AccountOwnership,
  HomeFormSectionId,
  HomeKind,
} from "@flump/finance-engine/account-form";
import { accountKindOptions } from "@flump/finance-engine/account-form";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { CurrencyInput } from "../../components/CurrencyInput/CurrencyInput";
import { DateField } from "../../components/DateField/DateField";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { FormField } from "../../components/FormField/FormField";
import { HomeEquityLine } from "../../components/HomeEquityLine/HomeEquityLine";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { OptionList } from "../../components/OptionList/OptionList";
import { PercentInput } from "../../components/PercentInput/PercentInput";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { SelectField } from "../../components/SelectField/SelectField";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { Switch } from "../../components/Switch/Switch";
import { Text } from "../../components/Text/Text";
import { TextField } from "../../components/TextField/TextField";
import { WholeNumberInput } from "../../components/WholeNumberInput/WholeNumberInput";
import { CHECK_IN } from "../../copy/checkIn";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useUkRules } from "../../country/ukRules";
import { useAccounts } from "../../data/checkIn";
import { useProfile } from "../../data/profile";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import type { AccountFormMode, FormAccount } from "../../features/accounts/useAccountForm";
import { useAccountForm } from "../../features/accounts/useAccountForm";
import type { AccountForm as Form } from "../../features/accounts/useAccountForm";
import { useHomeForm } from "../../features/accounts/useHomeForm";
import type { HomeForm, HomeFormMode } from "../../features/accounts/useHomeForm";
import { kindOptionsFor, offersBuyToLet } from "../../navigation/buyToLetOffers";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./AccountForm.styles";

export interface AccountFormScreenProps extends Omit<
  AccountFormProps,
  "mode" | "accounts" | "partnerMode"
> {
  /** Add (with web's estimate prefill for "Add an estimate"), or edit the account with this id. */
  open:
    | {
        kind: "add";
        estimate?: boolean;
        /** "Mortgage" opens the combined home form with its mortgage switched on. */
        type?: (typeof ACCOUNT_FORM_TYPES)[number] | "Mortgage";
        /** A home or property's starting kind: buy to let's add starts on "rental". */
        subtype?: "home" | "rental";
      }
    | { kind: "edit"; id: string };
  /** Back to the accounts list, when the account to edit is not there. */
  onBackToAccounts: () => void;
}

/**
 * The form with what it reads: the accounts (for the account to edit, the mortgage's property and
 * the estimate's prefill) and the profile's partner mode, both from the cached queries the list
 * already made. Nothing shows until the accounts are read; a failed read says so with Try again.
 */
export function AccountFormScreen({ open, onBackToAccounts, ...props }: AccountFormScreenProps) {
  const accounts = useAccounts();
  // The account the edit form opened with. Once a delete lands it leaves the cached list at once,
  // and the form keeps it while the screen closes, so it never reads as not found.
  const opened = useRef<FormAccount | null>(null);
  const profile = useProfile();
  const list = useMemo(
    () => (accounts.data ?? []) as unknown as ReadonlyArray<FormAccount>,
    [accounts.data],
  );
  const title = open.kind === "edit" ? ACCOUNT_FORM.editTitle : ACCOUNT_FORM.addTitle;
  const header = props.header ?? (() => null);
  if (accounts.isError && !accounts.data) {
    return (
      <>
        {header(title)}
        <Screen edges={EDGES} testID="account-form">
          <ErrorState
            heading={CHECK_IN.loadErrorHeading}
            body={CHECK_IN.loadErrorBody}
            retryLabel={CHECK_IN.tryAgain}
            testID="account-form-error"
            retryTestID="account-form-retry"
            onRetry={() => void accounts.refetch()}
          />
        </Screen>
      </>
    );
  }
  // The profile only decides whether ownership shows on a sole account; a failed read leaves it off.
  if (!accounts.data || (profile.isPending && !profile.isError)) {
    return (
      <>
        {header(title)}
        <AccountFormLoading />
      </>
    );
  }
  // Read loosely, as S6 reads the home estimate: the profile pick keeps fields it does not name,
  // and an older backend without partner mode leaves it off, web's default.
  const landlordOn = offersBuyToLet(profile.data?.enabledPages, profile.data?.country);
  const partnerMode =
    typeof profile.data === "object" &&
    profile.data !== null &&
    "partnerMode" in profile.data &&
    profile.data.partnerMode === true;
  if (open.kind === "edit") {
    const found = list.find((a) => a.id === open.id);
    if (found) {
      opened.current = found;
    }
    // Only the account this form opened with, never one from an earlier id.
    const account = found ?? (opened.current?.id === open.id ? opened.current : null);
    if (!account) {
      return (
        <>
          {header(title)}
          <Screen edges={EDGES} testID="account-form">
            {/* The account page's not-found card: the sentence and the one way back. */}
            <Card variant="glass" testID="account-form-not-found-card">
              <Text textStyle="heading.sm" testID="account-form-not-found">
                {ACCOUNT.notFound}
              </Text>
              <Button
                label={ACCOUNT.backToAccounts}
                variant="outline"
                testID="account-form-back"
                onPress={onBackToAccounts}
              />
            </Card>
          </Screen>
        </>
      );
    }
    return (
      <AccountForm
        {...props}
        mode={{ kind: "edit", account }}
        accounts={list}
        partnerMode={partnerMode}
        offersBuyToLet={landlordOn}
      />
    );
  }
  return (
    <AccountForm
      {...props}
      mode={{ kind: "add", estimate: open.estimate, type: open.type, subtype: open.subtype }}
      accounts={list}
      partnerMode={partnerMode}
      offersBuyToLet={landlordOn}
    />
  );
}

/** S5's loading rule: nothing for 200 ms, then a busy placeholder that stays at least 400 ms. */
function AccountFormLoading() {
  const skeleton = useDelayedLoading(true);
  return (
    <Screen edges={EDGES} testID="account-form-loading">
      {skeleton ? <Skeleton label={ACCOUNTS.loading} testID="account-form-skeleton" /> : null}
    </Screen>
  );
}

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

const typeOption = (type: string) => ({ value: type, label: TYPE_LABEL[type] ?? type });
/** The add form's type select: one "Home or property" entry for a home and its mortgage. */
const addTypeOption = (type: string) =>
  type === HOME_FORM_TYPE ? { value: type, label: HOME_FORM_TYPE_LABEL } : typeOption(type);
const PLAN_OPTIONS = [
  { value: "", label: ACCOUNT_FORM.choosePlan },
  ...STUDENT_LOAN_PLAN_OPTIONS.map((p) => ({ value: p.value, label: p.label })),
];
const REPAID_OPTIONS = [{ value: "", label: ACCOUNT_FORM.notSet }, ...MORTGAGE_REPAYMENT_OPTIONS];

interface AccountFormProps {
  mode: AccountFormMode;
  accounts: ReadonlyArray<FormAccount>;
  partnerMode: boolean;
  /** The landlord switch is on: new rows are offered buy to let kinds (a saved row keeps its own). */
  offersBuyToLet?: boolean;
  onSaved: (notice?: string) => void;
  onDeleted: () => void;
  onCancel: () => void;
  /**
   * The connection dropped while the form was open (E12 S7 follow-up): what was typed stays, Save
   * and Delete are off, and one line says saving needs a connection.
   */
  offline?: boolean;
  /**
   * Offline, with edits kept on the phone (11 December 2026): an edit of an account (not a home,
   * whose save is one request for two rows, nor an add or a delete) saves and is sent on reconnect.
   */
  savesLater?: boolean;
  /** The stack header with the form's title (the route's `Stack.Screen`). */
  header?: (title: string) => ReactNode;
}

/**
 * Add or edit one account. A saved Property or Mortgage, and an add of "Home or property", open
 * the combined home form (owner, 10 December 2026: "Two rows, one form"), as web's dialog does;
 * every other account opens the account form for its type.
 */
function AccountForm(props: AccountFormProps) {
  const { mode } = props;
  const [addType, setAddType] = useState<string | null>(() =>
    mode.kind === "add" ? (mode.estimate ? HOME_FORM_TYPE : (mode.type ?? null)) : null,
  );
  const [addName, setAddName] = useState("");
  // A home and any other account are saved by different routes, so neither can find out whether the
  // other's save landed: once one may have, the form it changes to saves nothing and says why.
  const [blocked, setBlocked] = useState<string | null>(null);
  // Read out a moment later: the list the type was chosen from is still closing.
  useEffect(() => {
    if (!blocked) {
      return;
    }
    const timer = setTimeout(() => AccessibilityInfo.announceForAccessibility(blocked), 500);
    return () => clearTimeout(timer);
  }, [blocked]);
  const changeTo = (type: string, left: { name: string; blocks: string | null }) => {
    setAddName(left.name);
    setAddType(type);
    setBlocked(left.blocks);
  };
  if (mode.kind === "edit") {
    return isHomeFormAccountType(mode.account.type) ? (
      <HomeAccountForm {...props} homeMode={{ kind: "edit", account: mode.account }} />
    ) : (
      <TypedAccountForm {...props} offline={props.offline === true && !props.savesLater} />
    );
  }
  if (addType === HOME_FORM_TYPE || addType === "Mortgage") {
    return (
      <HomeAccountForm
        {...props}
        homeMode={{
          kind: "add",
          estimate: mode.estimate,
          withMortgage: addType === "Mortgage",
          name: addName,
          subtype: mode.subtype,
          blocked,
        }}
        onChooseType={changeTo}
      />
    );
  }
  return (
    <TypedAccountForm
      {...props}
      // Keyed on the type chosen on the home form, so the account form opens on it.
      key={addType ?? "start"}
      mode={{ kind: "add", type: addType ?? undefined, name: addName, blocked }}
      onChooseHome={(left) => {
        changeTo(HOME_FORM_TYPE, left);
      }}
    />
  );
}

/**
 * Add or edit one account (E12 S8, plan 9.9b), with web's fields for its type, web's words and
 * web's rules from the engine's shared form logic. Delete sits inside edit, as web's, and asks
 * first with `ConfirmDialog`, saying what is removed.
 */
function TypedAccountForm({
  mode,
  accounts,
  partnerMode,
  offersBuyToLet: landlordOn = false,
  onSaved,
  onDeleted,
  onCancel,
  offline = false,
  savesLater = false,
  header = () => null,
  onChooseHome,
}: AccountFormProps & { onChooseHome?: (left: { name: string; blocks: string | null }) => void }) {
  // Only an edit is kept to send later; an add offline still waits for the connection.
  const later = savesLater && mode.kind === "edit";
  const noSave = offline || (savesLater && !later);
  const form = useAccountForm({ mode, accounts, partnerMode, onSaved, onDeleted });
  const [confirming, setConfirming] = useState(false);
  const screenRef = useRef<ScreenHandle>(null);
  // A new alert sits at the top while Save is at the bottom: bring it into view.
  useEffect(() => {
    if (form.alertCount > 0) {
      screenRef.current?.scrollToTop();
    }
  }, [form.alertCount]);
  const deleteName = (mode.kind === "edit" && mode.account.name) || DELETE_ACCOUNT.fallbackName;
  return (
    <>
      {header(form.editing ? ACCOUNT_FORM.editTitle : ACCOUNT_FORM.addTitle)}
      <Screen edges={EDGES} keyboardAware ref={screenRef} testID="account-form">
        {noSave ? (
          <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID="account-form-offline" />
        ) : later ? (
          <InlineAlert tone="info" message={OFFLINE_EDITS.formNote} testID="account-form-later" />
        ) : null}
        {form.alert ? (
          // useAccountForm reads it out on both platforms. "Fix the fields" goes and comes back as
          // the person types, so it gives no buzz.
          <InlineAlert
            message={form.alert}
            announce={false}
            haptic={form.alert !== FIX_FIELDS}
            testID="account-form-alert"
          />
        ) : null}
        <Fields form={form} landlordOn={landlordOn} onChooseHome={onChooseHome} />
        <Button
          label={form.editing ? ACCOUNT_FORM.save : ACCOUNT_FORM.addTitle}
          pending={form.busy === "saving"}
          disabled={noSave}
          testID="account-form-save"
          onPress={() => {
            if (!noSave) {
              void form.save();
            }
          }}
        />
        <Button
          label={ACCOUNT_FORM.cancel}
          variant="ghost"
          testID="account-form-cancel"
          onPress={onCancel}
        />
        {form.editing ? (
          <Button
            label={ACCOUNT_FORM.delete}
            variant="dangerSubtle"
            pending={form.busy === "deleting"}
            disabled={offline || savesLater}
            testID="account-form-delete"
            onPress={() => setConfirming(true)}
          />
        ) : null}
      </Screen>
      {/* Confirmed after the connection drops, it closes and sends nothing. */}
      <ConfirmDialog
        visible={confirming}
        title={DELETE_ACCOUNT.title(deleteName)}
        message={DELETE_ACCOUNT.consequence}
        confirmLabel={DELETE_ACCOUNT.confirm(deleteName)}
        cancelLabel={ACCOUNT_FORM.cancel}
        tone="destructive"
        onConfirm={() => {
          setConfirming(false);
          if (!offline && !savesLater) {
            void form.remove();
          }
        }}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}

/** A note under a field: a fact about what saving does, never an error. */
function Note({ children, testID }: { children: string; testID?: string }) {
  return (
    <Text textStyle="body.sm" color="secondary" testID={testID}>
      {children}
    </Text>
  );
}

/** "I already had this money before this month", as web's `HeldBeforeField`. */
function HeldBeforeSwitch({
  type,
  editing,
  value,
  onChange,
  editable,
  testID,
}: {
  type: string | null | undefined;
  /** The account is saved already, so the words are about when it was added. */
  editing: boolean;
  value: boolean;
  onChange: (on: boolean) => void;
  editable: boolean;
  testID: string;
}) {
  const { label, hint } = heldBeforeWords(heldBeforeKind(type), editing);
  return (
    <Switch
      label={label}
      hint={hint}
      value={value}
      onValueChange={onChange}
      disabled={!editable}
      testID={testID}
    />
  );
}

function Fields({
  form,
  landlordOn,
  onChooseHome,
}: {
  form: Form;
  landlordOn: boolean;
  onChooseHome?: (left: { name: string; blocks: string | null }) => void;
}) {
  const { form: values, fieldSet, errors, links } = form;
  const editable = form.busy === null;
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const ukRules = useUkRules();
  const kindOptions = fieldSet.kind
    ? [
        { value: "", label: ACCOUNT_FORM.notSet },
        ...kindOptionsFor(
          accountKindOptions(fieldSet.kind.options, form.savedKind, { ukRules }),
          landlordOn,
          values.accountSubtype,
        ),
      ]
    : [];
  const balanceLabel = form.owed ? ACCOUNT_FORM.owed : ACCOUNT_FORM.balance;
  // Web's titled sections, from the engine so both read the same; an empty one is not listed.
  const sections = accountFormSections({
    type: values.type,
    showsOwnership: form.showsJoint || form.becomesSole,
    showsProperty: links.showLinkSelect || links.showHomeValue,
  });
  const headingOf = (id: AccountFormSectionId): string | undefined =>
    sections.find((section) => section.id === id)?.heading;
  return (
    <View style={styles.sections}>
      <View style={styles.section}>
        <SectionHeader title={headingOf("about") ?? ""} testID="account-form-section-about" />
        <FormField label={ACCOUNT_FORM.name} error={errors.name}>
          <TextField
            value={values.name}
            onChangeText={(text) => form.set("name", text)}
            accessibilityLabel={ACCOUNT_FORM.name}
            editable={editable}
            testID="account-form-name"
          />
        </FormField>
        <FormField label={ACCOUNT_FORM.accountType}>
          <SelectField
            label={ACCOUNT_FORM.accountType}
            options={form.typeOptions.map(form.editing ? typeOption : addTypeOption)}
            value={values.type}
            onChange={(type) =>
              !form.editing && type === HOME_FORM_TYPE && onChooseHome
                ? onChooseHome({ name: values.name, blocks: form.blocks })
                : form.setType(type)
            }
            editable={editable}
            testID="account-form-type"
          />
        </FormField>
        {form.typeFlipsSign ? (
          <Note testID="account-form-type-flips-sign">{ACCOUNT_FORM.typeFlipsSign}</Note>
        ) : null}
        {fieldSet.kind ? (
          <FormField label={fieldSet.kind.label}>
            <SelectField
              label={fieldSet.kind.label}
              options={kindOptions}
              value={values.accountSubtype}
              onChange={(v) => form.set("accountSubtype", v)}
              editable={editable}
              testID="account-form-kind"
            />
          </FormField>
        ) : null}
        {fieldSet.childMoney ? (
          <Switch
            label={ACCOUNT_FORM.childMoney}
            hint={
              fieldSet.childMoney.fixedOn
                ? ACCOUNT_FORM.childMoneyJuniorIsa
                : ACCOUNT_FORM.childMoneyHint
            }
            value={fieldSet.childMoney.fixedOn || values.childMoney}
            onValueChange={(on) => form.set("childMoney", on)}
            disabled={!editable || fieldSet.childMoney.fixedOn}
            testID="account-form-child-money"
          />
        ) : null}
        {fieldSet.studentLoanPlan ? (
          <FormField label={ACCOUNT_FORM.repaymentPlan} error={errors.studentLoanPlan}>
            <SelectField
              label={ACCOUNT_FORM.repaymentPlan}
              options={PLAN_OPTIONS}
              value={values.studentLoanPlan}
              onChange={(v) => form.set("studentLoanPlan", v)}
              editable={editable}
              testID="account-form-plan"
            />
          </FormField>
        ) : null}
      </View>
      <View style={styles.section}>
        <SectionHeader title={headingOf("amount") ?? ""} testID="account-form-section-amount" />
        <FormField
          label={balanceLabel}
          hint={
            [fieldSet.balanceHint, form.wholeBalanceHint].filter(Boolean).join(" ") || undefined
          }
          error={errors.balance}
        >
          <CurrencyInput
            value={values.balance === "" ? null : Number(values.balance)}
            onValueChange={(v, text) => form.setFigure("balance", v, text)}
            // A balance can be below zero (an overdrawn current account); an amount owed cannot.
            allowNegative={!form.owed}
            accessibilityLabel={balanceLabel}
            editable={editable}
            testID="account-form-balance"
          />
        </FormField>
        <HeldBeforeSwitch
          type={values.type}
          editing={form.editing}
          value={values.heldBefore}
          onChange={(on) => form.set("heldBefore", on)}
          editable={editable}
          testID="account-form-held-before"
        />
        {fieldSet.interestRate ? (
          <FormField
            label={fieldSet.interestRate.label}
            hint={fieldSet.interestRate.hint}
            error={errors.interestRate}
          >
            <PercentInput
              value={values.interestRate === "" ? null : Number(values.interestRate)}
              onValueChange={(v, text) => form.setFigure("interestRate", v, text)}
              accessibilityLabel={fieldSet.interestRate.label}
              editable={editable}
              testID="account-form-rate"
            />
          </FormField>
        ) : null}
        {fieldSet.potStatus ? (
          // Web's Pension dialog's "Pot status" (S12 ruling 2): a past pot takes no regular payment.
          <OptionList
            label={fieldSet.potStatus.legend}
            options={fieldSet.potStatus.options}
            value={values.isCurrent ? "current" : "past"}
            onChange={(v) => form.setPotStatus(v === "current")}
            busy={!editable}
            testID="account-form-pot-status"
          />
        ) : null}
        {fieldSet.potStatus ? (
          <Note testID="account-form-pot-status-detail">
            {fieldSet.potStatus.options.find(
              (o) => o.value === (values.isCurrent ? "current" : "past"),
            )?.description ?? ""}
          </Note>
        ) : null}
        {fieldSet.monthlyContribution ? (
          <FormField
            label={fieldSet.monthlyContribution.label}
            hint={
              fieldSet.potStatus && !values.isCurrent
                ? PAST_POT_MONTHLY
                : fieldSet.monthlyContribution.hint
            }
            error={errors.monthlyContribution}
          >
            <CurrencyInput
              value={
                values.monthlyContribution === "" || (fieldSet.potStatus && !values.isCurrent)
                  ? null
                  : Number(values.monthlyContribution)
              }
              onValueChange={(v, text) => form.setFigure("monthlyContribution", v, text)}
              accessibilityLabel={fieldSet.monthlyContribution.label}
              editable={editable && !(fieldSet.potStatus && !values.isCurrent)}
              testID="account-form-monthly"
            />
          </FormField>
        ) : null}
        {fieldSet.creditFields ? (
          <>
            <FormField
              label={ACCOUNT_FORM.creditLimit}
              hint={ACCOUNT_FORM.creditLimitHint}
              error={errors.creditLimit}
            >
              <CurrencyInput
                value={values.creditLimit === "" ? null : Number(values.creditLimit)}
                onValueChange={(v, text) => form.setFigure("creditLimit", v, text)}
                accessibilityLabel={ACCOUNT_FORM.creditLimit}
                accessibilityHint={ACCOUNT_FORM.creditLimitHint}
                editable={editable}
                testID="account-form-credit-limit"
              />
            </FormField>
            <FormField
              label={ACCOUNT_FORM.promoEnds}
              hint={ACCOUNT_FORM.promoEndsHint}
              error={errors.promoZeroPercentUntil}
            >
              <DateField
                label={ACCOUNT_FORM.promoEnds}
                value={values.promoZeroPercentUntil}
                onValueChange={(next) => form.setDate("promoZeroPercentUntil", next)}
                clearable
                editable={editable}
                testID="account-form-promo"
              />
            </FormField>
          </>
        ) : null}
      </View>
      {headingOf("overdraft") && fieldSet.overdraft ? (
        <View style={styles.section}>
          <SectionHeader
            title={headingOf("overdraft") ?? ""}
            testID="account-form-section-overdraft"
          />
          <FormField
            label={fieldSet.overdraft.limit.label}
            hint={fieldSet.overdraft.limit.hint}
            error={errors.creditLimit}
          >
            <CurrencyInput
              value={values.creditLimit === "" ? null : Number(values.creditLimit)}
              onValueChange={(v, text) => form.setFigure("creditLimit", v, text)}
              accessibilityLabel={fieldSet.overdraft.limit.label}
              accessibilityHint={fieldSet.overdraft.limit.hint}
              editable={editable}
              testID="account-form-overdraft-limit"
            />
          </FormField>
          <FormField label={fieldSet.overdraft.rate.label} error={errors.interestRate}>
            <PercentInput
              value={values.interestRate === "" ? null : Number(values.interestRate)}
              onValueChange={(v, text) => form.setFigure("interestRate", v, text)}
              accessibilityLabel={fieldSet.overdraft.rate.label}
              editable={editable}
              testID="account-form-overdraft-rate"
            />
          </FormField>
        </View>
      ) : null}
      {headingOf("ownership") ? (
        <View style={styles.section}>
          <SectionHeader
            title={headingOf("ownership") ?? ""}
            testID="account-form-section-ownership"
          />
          {form.showsJoint ? (
            <>
              <FormField label={ACCOUNT_FORM.ownership}>
                <SelectField
                  label={ACCOUNT_FORM.ownership}
                  options={OWNERSHIP_OPTIONS}
                  value={values.ownership}
                  onChange={(v) => form.setOwnership(v === "joint" ? "joint" : "sole")}
                  editable={editable}
                  testID="account-form-ownership"
                />
              </FormField>
              {values.ownership === "joint" ? (
                <FormField label={ACCOUNT_FORM.yourShare} error={errors.sharePercent}>
                  <PercentInput
                    value={values.sharePercent}
                    decimals={0}
                    onValueChange={form.setShare}
                    accessibilityLabel={ACCOUNT_FORM.yourShare}
                    editable={editable}
                    testID="account-form-share"
                  />
                </FormField>
              ) : null}
              {form.jointLiabilityNotice ? (
                <Note testID="account-form-joint-notice">{form.jointLiabilityNotice}</Note>
              ) : null}
            </>
          ) : form.becomesSole ? (
            <Note testID="account-form-becomes-sole">{ACCOUNT_FORM.becomesSole(ukRules)}</Note>
          ) : null}
        </View>
      ) : null}
      {headingOf("mortgageTerm") ? (
        <View style={styles.section}>
          <SectionHeader
            title={headingOf("mortgageTerm") ?? ""}
            testID="account-form-section-mortgageTerm"
          />
          <FormField label={ACCOUNT_FORM.repaid}>
            <SelectField
              label={ACCOUNT_FORM.repaid}
              options={REPAID_OPTIONS}
              value={values.repaymentType}
              onChange={(v) => form.set("repaymentType", v)}
              editable={editable}
              testID="account-form-repaid"
            />
          </FormField>
          <FormField label={ACCOUNT_FORM.yearsLeft} error={errors.termYears}>
            <WholeNumberInput
              value={values.termYears === "" ? null : Number(values.termYears)}
              onValueChange={(v, text) => form.setFigure("termYears", v, text)}
              accessibilityLabel={ACCOUNT_FORM.yearsLeft}
              editable={editable}
              testID="account-form-years"
            />
          </FormField>
          <FormField label={ACCOUNT_FORM.months} error={errors.termExtraMonths}>
            <WholeNumberInput
              value={values.termExtraMonths === "" ? null : Number(values.termExtraMonths)}
              onValueChange={(v, text) => form.setFigure("termExtraMonths", v, text)}
              accessibilityLabel={ACCOUNT_FORM.months}
              editable={editable}
              testID="account-form-months"
            />
          </FormField>
          <FormField label={ACCOUNT_FORM.fixedRateEnds} error={errors.fixedRateEndDate}>
            <DateField
              label={ACCOUNT_FORM.fixedRateEnds}
              value={values.fixedRateEndDate}
              onValueChange={(next) => form.setDate("fixedRateEndDate", next)}
              clearable
              editable={editable}
              testID="account-form-fixed-rate"
            />
          </FormField>
        </View>
      ) : null}
      {headingOf("property") ? (
        <View style={styles.section}>
          <SectionHeader
            title={headingOf("property") ?? ""}
            testID="account-form-section-property"
          />
          {links.showLinkSelect ? (
            <FormField label={ACCOUNT_FORM.whichProperty}>
              <SelectField
                label={ACCOUNT_FORM.whichProperty}
                options={[
                  { value: "", label: ACCOUNT_FORM.notLinked },
                  ...links.linkable.map((p) => ({
                    value: p.id,
                    label: p.name || ACCOUNT_FORM.propertyFallback,
                  })),
                ]}
                value={links.linkedAccountId}
                onChange={form.chooseProperty}
                editable={editable}
                testID="account-form-property"
              />
            </FormField>
          ) : null}
          {links.showHomeValue ? (
            <FormField
              label={links.propertyIsRental ? ACCOUNT_FORM.propertyValue : ACCOUNT_FORM.homeValue}
              hint={
                links.propertyIsRental ? ACCOUNT_FORM.propertyValueHint : ACCOUNT_FORM.homeValueHint
              }
              error={errors.homeValue}
            >
              <CurrencyInput
                value={form.homeValue}
                onValueChange={form.setHome}
                accessibilityLabel={
                  links.propertyIsRental ? ACCOUNT_FORM.propertyValue : ACCOUNT_FORM.homeValue
                }
                editable={editable}
                testID="account-form-home-value"
              />
            </FormField>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const KIND_OPTIONS: ReadonlyArray<{ value: HomeKind; label: string }> = PROPERTY_SUBTYPE_OPTIONS;

/**
 * The combined home form (owner, 10 December 2026: "Two rows, one form"), as web's: a home and
 * its mortgage stay two saved rows, and either opens this one form. Save writes both together;
 * Delete asks first and names what goes; a saved mortgage is removed only by its own confirmed
 * "Delete the mortgage", never by a switch.
 */
function HomeAccountForm({
  homeMode,
  accounts,
  partnerMode,
  offersBuyToLet: landlordOn = false,
  onSaved,
  onDeleted,
  onCancel,
  offline = false,
  header = () => null,
  onChooseType,
}: AccountFormProps & {
  homeMode: HomeFormMode;
  onChooseType?: (type: string, left: { name: string; blocks: string | null }) => void;
}) {
  const form = useHomeForm({
    mode: homeMode,
    accounts,
    partnerMode,
    onSaved: () => onSaved(),
    onDeleted,
  });
  const [confirming, setConfirming] = useState<"pair" | "mortgage" | null>(null);
  const screenRef = useRef<ScreenHandle>(null);
  useEffect(() => {
    if (form.alertCount > 0) {
      screenRef.current?.scrollToTop();
    }
  }, [form.alertCount]);
  const plan = form.deletePlan;
  const question =
    confirming === "mortgage"
      ? {
          title: form.deleteMortgageTitle ?? "",
          message: HOME_FORM_COPY.deleteMortgageBody,
          confirm: HOME_FORM_COPY.deleteMortgageConfirm,
        }
      : { title: plan?.title ?? "", message: plan?.body ?? "", confirm: plan?.confirmLabel ?? "" };
  return (
    <>
      {header(form.editing ? ACCOUNT_FORM.editTitle : ACCOUNT_FORM.addTitle)}
      <Screen edges={EDGES} keyboardAware ref={screenRef} testID="account-form">
        {offline ? (
          <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID="account-form-offline" />
        ) : null}
        {form.alert ? (
          <InlineAlert
            message={form.alert}
            announce={false}
            haptic={form.alert !== FIX_FIELDS}
            testID="account-form-alert"
          />
        ) : null}
        <HomeFields
          form={form}
          landlordOn={landlordOn}
          onChooseType={form.editing ? undefined : onChooseType}
          onDeleteMortgage={
            form.editing && form.savedMortgage ? () => setConfirming("mortgage") : undefined
          }
        />
        <Button
          label={form.editing ? ACCOUNT_FORM.save : ACCOUNT_FORM.addTitle}
          pending={form.busy === "saving"}
          disabled={offline}
          testID="account-form-save"
          onPress={() => {
            if (!offline) {
              void form.save();
            }
          }}
        />
        <Button
          label={ACCOUNT_FORM.cancel}
          variant="ghost"
          testID="account-form-cancel"
          onPress={onCancel}
        />
        {form.editing && plan ? (
          <Button
            label={ACCOUNT_FORM.delete}
            variant="dangerSubtle"
            pending={form.busy === "deleting"}
            disabled={offline}
            testID="account-form-delete"
            onPress={() => setConfirming("pair")}
          />
        ) : null}
      </Screen>
      <ConfirmDialog
        visible={confirming !== null}
        title={question.title}
        message={question.message}
        confirmLabel={question.confirm}
        cancelLabel={ACCOUNT_FORM.cancel}
        tone="destructive"
        onConfirm={() => {
          const which = confirming;
          setConfirming(null);
          if (offline) {
            return;
          }
          void (which === "mortgage" ? form.removeMortgage() : form.remove());
        }}
        onCancel={() => setConfirming(null)}
      />
    </>
  );
}

const numberOrNull = (text: string): number | null => (text === "" ? null : Number(text));

function HomeFields({
  form,
  landlordOn,
  onChooseType,
  onDeleteMortgage,
}: {
  form: HomeForm;
  landlordOn: boolean;
  onChooseType?: (type: string, left: { name: string; blocks: string | null }) => void;
  onDeleteMortgage?: () => void;
}) {
  const { form: values, errors, choices } = form;
  const editable = form.busy === null;
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const C = HOME_FORM_COPY;
  const sections = homeFormSections({ showsOwnership: form.showsOwnership });
  const headingOf = (id: HomeFormSectionId): string =>
    sections.find((section) => section.id === id)?.heading ?? "";
  const mortgageOwnership: AccountOwnership = values.splitOwnership
    ? values.mortgageOwnership
    : values.ownership;
  const mortgageShare = values.splitOwnership ? values.mortgageSharePercent : values.sharePercent;
  const liabilityNotice = describeJointLiabilityNotice({
    type: "Mortgage",
    ownership: mortgageOwnership,
  });
  const linkSelect = (side: "property" | "mortgage") =>
    choices?.side === side && choices.options.length > 0 ? (
      <FormField label={side === "property" ? C.whichProperty : C.whichMortgage}>
        <SelectField
          label={side === "property" ? C.whichProperty : C.whichMortgage}
          options={[
            { value: "", label: C.notLinked },
            ...choices.options.map((o) => ({
              value: o.id,
              label: o.name || ACCOUNT_FORM.propertyFallback,
            })),
          ]}
          value={form.chosenId}
          onChange={form.choose}
          editable={editable}
          testID={`home-form-which-${side}`}
        />
      </FormField>
    ) : null;
  const ownershipFields = (
    side: "property" | "mortgage",
    ownership: AccountOwnership,
    share: number | null,
  ) => (
    <>
      <FormField label={ACCOUNT_FORM.ownership}>
        <SelectField
          label={ACCOUNT_FORM.ownership}
          options={OWNERSHIP_OPTIONS}
          value={ownership}
          onChange={(v) =>
            form.patch(
              side === "property"
                ? { ownership: v === "joint" ? "joint" : "sole" }
                : { mortgageOwnership: v === "joint" ? "joint" : "sole" },
            )
          }
          editable={editable}
          testID={`home-form-ownership-${side}`}
        />
      </FormField>
      {ownership === "joint" ? (
        <FormField
          label={ACCOUNT_FORM.yourShare}
          error={errors[side === "property" ? "sharePercent" : "mortgageSharePercent"]}
        >
          <PercentInput
            value={share}
            decimals={0}
            onValueChange={(v, text) =>
              form.setShare(side === "property" ? "sharePercent" : "mortgageSharePercent", v, text)
            }
            accessibilityLabel={ACCOUNT_FORM.yourShare}
            editable={editable}
            testID={`home-form-share-${side}`}
          />
        </FormField>
      ) : null}
    </>
  );
  return (
    <View style={styles.sections}>
      <View style={styles.section}>
        <SectionHeader title={headingOf("about")} testID="home-form-section-about" />
        <FormField label={C.name} error={errors.name}>
          <TextField
            value={values.name}
            onChangeText={(text) => form.patch({ name: text })}
            accessibilityLabel={C.name}
            editable={editable}
            testID="home-form-name"
          />
        </FormField>
        {onChooseType ? (
          <FormField label={ACCOUNT_FORM.accountType}>
            <SelectField
              label={ACCOUNT_FORM.accountType}
              options={form.typeOptions.map(addTypeOption)}
              value={HOME_FORM_TYPE}
              onChange={(type) => {
                if (type !== HOME_FORM_TYPE) {
                  onChooseType(type, { name: values.name, blocks: form.blocks });
                }
              }}
              editable={editable}
              testID="home-form-type"
            />
          </FormField>
        ) : null}
        <FormField label={C.kind}>
          <SelectField
            label={C.kind}
            options={
              values.kind === ""
                ? [
                    { value: "", label: ACCOUNT_FORM.notSet },
                    ...kindOptionsFor(KIND_OPTIONS, landlordOn, values.kind),
                  ]
                : kindOptionsFor(KIND_OPTIONS, landlordOn, values.kind)
            }
            value={values.kind}
            onChange={(v) => form.patch({ kind: v })}
            editable={editable}
            testID="home-form-kind"
          />
        </FormField>
      </View>
      <View style={styles.section}>
        <SectionHeader title={headingOf("worth")} testID="home-form-section-worth" />
        {linkSelect("property")}
        <FormField
          label={C.value}
          hint={[
            C.valueHint,
            describeJointWholeValue(
              {
                type: "Property",
                ownership: values.ownership,
                sharePercent: values.ownership === "joint" ? values.sharePercent : null,
              },
              "value",
            ),
          ]
            .filter(Boolean)
            .join(" ")}
          error={errors.value}
        >
          <CurrencyInput
            value={numberOrNull(values.value)}
            onValueChange={(v, text) => form.setFigure("value", v, text)}
            accessibilityLabel={C.value}
            editable={editable}
            testID="home-form-value"
          />
        </FormField>
        {/* With no value there is no property row to ask about. */}
        {form.savedProperty || values.value !== "" || !values.splitHeldBefore ? (
          <HeldBeforeSwitch
            type="Property"
            editing={form.savedProperty}
            value={values.heldBefore}
            onChange={(heldBefore) => form.patch({ heldBefore })}
            editable={editable}
            testID="home-form-held-before"
          />
        ) : null}
        {values.hasMortgage && values.kind !== "rental" ? (
          <HomeEquityLine
            homeValue={numberOrNull(values.value)}
            mortgageBalance={homeEquityOwed(values.owed)}
            testID="home-form-equity"
          />
        ) : null}
      </View>
      {form.showsOwnership ? (
        <View style={styles.section}>
          <SectionHeader title={headingOf("ownership")} testID="home-form-section-ownership" />
          {values.splitOwnership ? (
            <>
              <Note testID="home-form-shares-differ">{C.sharesDiffer}</Note>
              <Text textStyle="label.md">{C.propertyShare}</Text>
              {ownershipFields("property", values.ownership, values.sharePercent)}
              <Text textStyle="label.md">{C.mortgageShare}</Text>
              {ownershipFields("mortgage", values.mortgageOwnership, values.mortgageSharePercent)}
            </>
          ) : (
            ownershipFields("property", values.ownership, values.sharePercent)
          )}
          {values.hasMortgage && liabilityNotice ? (
            <Note testID="home-form-joint-notice">{liabilityNotice}</Note>
          ) : null}
        </View>
      ) : null}
      <View style={styles.section}>
        <SectionHeader title={headingOf("mortgage")} testID="home-form-section-mortgage" />
        {linkSelect("mortgage")}
        {form.otherMortgagesNote ? (
          <Note testID="home-form-other-mortgages">{form.otherMortgagesNote}</Note>
        ) : null}
        {form.savedMortgage ? null : (
          <Switch
            label={C.hasMortgage}
            value={values.hasMortgage}
            onValueChange={(next) => form.patch({ hasMortgage: next })}
            busy={!editable}
            testID="home-form-has-mortgage"
          />
        )}
        {values.hasMortgage ? (
          <>
            <FormField label={C.mortgageName} error={errors.mortgageName}>
              <TextField
                value={values.mortgageName}
                onChangeText={(text) => form.patch({ mortgageName: text })}
                accessibilityLabel={C.mortgageName}
                editable={editable}
                testID="home-form-mortgage-name"
              />
            </FormField>
            <FormField
              label={C.owed}
              hint={
                describeJointWholeValue(
                  {
                    type: "Mortgage",
                    ownership: mortgageOwnership,
                    sharePercent: mortgageOwnership === "joint" ? mortgageShare : null,
                  },
                  "amount owed",
                ) ?? undefined
              }
              error={errors.owed}
            >
              <CurrencyInput
                value={numberOrNull(values.owed)}
                onValueChange={(v, text) => form.setFigure("owed", v, text)}
                accessibilityLabel={C.owed}
                editable={editable}
                testID="home-form-owed"
              />
            </FormField>
            {values.splitHeldBefore ? (
              <HeldBeforeSwitch
                type="Mortgage"
                editing={form.savedMortgage}
                value={values.mortgageHeldBefore}
                onChange={(mortgageHeldBefore) => form.patch({ mortgageHeldBefore })}
                editable={editable}
                testID="home-form-mortgage-held-before"
              />
            ) : null}
            {!form.savedMortgage && numberOrNull(values.value) === null ? (
              <Note testID="home-form-no-value-note">{C.noValueNote}</Note>
            ) : null}
            <FormField label={C.rate} error={errors.interestRate}>
              <PercentInput
                value={numberOrNull(values.interestRate)}
                onValueChange={(v, text) => form.setFigure("interestRate", v, text)}
                accessibilityLabel={C.rate}
                editable={editable}
                testID="home-form-rate"
              />
            </FormField>
            <FormField label={C.monthly} error={errors.monthlyPayment}>
              <CurrencyInput
                value={numberOrNull(values.monthlyPayment)}
                onValueChange={(v, text) => form.setFigure("monthlyPayment", v, text)}
                accessibilityLabel={C.monthly}
                editable={editable}
                testID="home-form-monthly"
              />
            </FormField>
            <FormField label={C.repaid}>
              <SelectField
                label={C.repaid}
                options={REPAID_OPTIONS}
                value={values.repaymentType}
                onChange={(v) => form.patch({ repaymentType: v })}
                editable={editable}
                testID="home-form-repaid"
              />
            </FormField>
            <FormField label={C.yearsLeft} error={errors.termYears}>
              <WholeNumberInput
                value={numberOrNull(values.termYears)}
                onValueChange={(v, text) => form.setFigure("termYears", v, text)}
                accessibilityLabel={C.yearsLeft}
                editable={editable}
                testID="home-form-years"
              />
            </FormField>
            <FormField label={C.months} error={errors.termExtraMonths}>
              <WholeNumberInput
                value={numberOrNull(values.termExtraMonths)}
                onValueChange={(v, text) => form.setFigure("termExtraMonths", v, text)}
                accessibilityLabel={C.months}
                editable={editable}
                testID="home-form-months"
              />
            </FormField>
            <FormField label={C.fixedRateEnds} error={errors.fixedRateEndDate}>
              <DateField
                label={C.fixedRateEnds}
                value={values.fixedRateEndDate}
                onValueChange={form.setDate}
                clearable
                editable={editable}
                testID="home-form-fixed-rate"
              />
            </FormField>
          </>
        ) : null}
        {onDeleteMortgage ? (
          <Button
            label={C.deleteMortgage}
            variant="dangerSubtle"
            disabled={!editable}
            testID="home-form-delete-mortgage"
            onPress={onDeleteMortgage}
          />
        ) : null}
      </View>
    </View>
  );
}
