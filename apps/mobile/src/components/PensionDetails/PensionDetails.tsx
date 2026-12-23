import { FIELD_ERRORS } from "@flump/copy/accountForms";
import { DETAILS, DETAILS_FORM, NOT_SET, salaryYearly } from "@flump/copy/pension";
import { SAVE } from "@flump/copy/settings";
import {
  contributionMonthlyFromPercent,
  contributionMonthlyHint,
  contributionRateText,
} from "@flump/finance-engine/pension";
import type { PensionDetailsSaveValues } from "@flump/finance-engine/pension";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { OFFLINE_EDITS } from "../../copy/offline";
import { factGridStyles } from "../../theme/factGrid";
import { usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { FormField } from "../FormField/FormField";
import { IconTile } from "../IconTile/IconTile";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { formatWholePounds } from "../Money/Money";
import { PercentInput } from "../PercentInput/PercentInput";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { Toast } from "../Toast/Toast";
import { createStyles } from "./PensionDetails.styles";

/** What a save came to: the profile save's own answer (`useSaveProfile`). */
type PensionDetailsSaveResult = "saved" | "kept" | "failed" | "conflict";

export interface PensionDetailsProps {
  hasSalary: boolean;
  /** The saved salary, or 0 where none is saved (the engine's `annualSalary`). */
  annualSalary: number;
  /** The saved rate, or null when it has not been set (owner decision 3): it reads "Not set". */
  employeePercent: number | null;
  employerPercent: number | null;
  isSalarySacrifice: boolean;
  isSalarySacrificeEmployerNi: boolean;
  /** False until a contribution method is saved: it then reads "Not set". */
  methodSet: boolean;
  /** The form replaces the facts while editing; the screen holds it, so a prompt can open it. */
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  /**
   * Saves through the profile save (`If-Match`). Left out offline when the phone cannot keep
   * edits, where nothing can be changed: then there is no Edit.
   */
  onSave?: (values: PensionDetailsSaveValues) => Promise<PensionDetailsSaveResult>;
  /** Offline with edits kept on the phone: the form says a save is kept and sent on reconnect. */
  savesLater?: boolean;
  /** What is wrong with a typed salary, or null: the account forms' money check. */
  checkSalary?: (value: number | null, text: string) => string | null;
  /** Shown first inside the card: the pots (`PotList`). */
  children?: ReactNode;
  /** Defaults to "pension-details". */
  testID?: string;
}

/** One fact, read as label and value together. */
function Fact({
  label,
  value,
  unset,
  testID,
}: {
  label: string;
  value: string;
  unset: boolean;
  testID: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} style={styles.fact} testID={testID}>
      <Text textStyle="label.md" color="secondary">
        {label}
      </Text>
      <Text tabular color={unset ? "secondary" : "primary"}>
        {value}
      </Text>
    </View>
  );
}

/** A typed rate the profile cannot take: text that is not a figure, or above 100. */
const rateError = (value: number | null, text: string): string | null =>
  (value === null && text.trim() !== "") || (value !== null && value > 100)
    ? FIELD_ERRORS.rate
    : null;

type FormProps = Pick<
  PensionDetailsProps,
  | "annualSalary"
  | "employeePercent"
  | "employerPercent"
  | "isSalarySacrifice"
  | "isSalarySacrificeEmployerNi"
  | "onEditingChange"
  | "checkSalary"
  | "savesLater"
  | "testID"
> & { onSave: NonNullable<PensionDetailsProps["onSave"]> };

/** Web's `DetailsForm`. Mounted only while editing, so the fields start from the saved values. */
function DetailsForm({
  annualSalary,
  employeePercent,
  employerPercent,
  isSalarySacrifice,
  isSalarySacrificeEmployerNi,
  onEditingChange,
  onSave,
  checkSalary,
  savesLater = false,
  testID,
}: FormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // On a wide page the three fields sit three across, 12 apart both ways, as web's `editGrid` from
  // `sm`, and the two switches run the row under them; anywhere else one under another, 16 apart,
  // as before. The switches keep 16 apart on every width, where web's `checkStack` puts them 4
  // apart on a wide page: touch targets need the room. Only the styles change, so a typed figure
  // and its focus stay as the tablet turns.
  const { wide } = usePageLayout();
  const grid = useMemo(() => factGridStyles(theme, 3, "3", "3"), [theme]);
  const cell = wide ? grid.cell : undefined;
  // Held as numbers or null, so clearing a field never snaps back to 0 while typing.
  const [salary, setSalary] = useState<number | null>(annualSalary > 0 ? annualSalary : null);
  const [salaryText, setSalaryText] = useState(annualSalary > 0 ? String(annualSalary) : "");
  const [employee, setEmployee] = useState<number | null>(employeePercent);
  const [employeeText, setEmployeeText] = useState("");
  const [employer, setEmployer] = useState<number | null>(employerPercent);
  const [employerText, setEmployerText] = useState("");
  const [sacrifice, setSacrifice] = useState(isSalarySacrifice);
  const [employerNi, setEmployerNi] = useState(isSalarySacrificeEmployerNi);
  const [methodChanged, setMethodChanged] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  // The pounds beside each rate, from the salary in the form; not known without one.
  const monthlyFor = (percent: number | null) =>
    contributionMonthlyFromPercent(percent, { annualSalary: salary });
  const errors = {
    salary: checkSalary ? checkSalary(salary, salaryText) : null,
    employee: rateError(employee, employeeText),
    employer: rateError(employer, employerText),
  };
  const shown = (error: string | null) => (tried ? error : null);

  const submit = async () => {
    setTried(true);
    if (errors.salary || errors.employee || errors.employer || saving) {
      return;
    }
    setSaving(true);
    setAlert(null);
    const result = await onSave({
      annualSalary: salary,
      employeePercent: employee,
      employerPercent: employer,
      isSalarySacrifice: sacrifice,
      isSalarySacrificeEmployerNi: sacrifice && employerNi,
      methodChanged,
    });
    setSaving(false);
    if (result === "saved" || result === "kept") {
      onEditingChange(false);
      return;
    }
    // Nothing is lost: the form stays with what was typed, and says what happened.
    setAlert(result === "conflict" ? SAVE.conflict : SAVE.failed);
  };

  return (
    <View accessibilityLabel={DETAILS_FORM.title} style={styles.form} testID={`${testID}-form`}>
      {savesLater ? (
        <InlineAlert tone="info" message={OFFLINE_EDITS.formNote} testID={`${testID}-form-later`} />
      ) : null}
      {alert ? <InlineAlert message={alert} testID={`${testID}-form-alert`} /> : null}
      <View style={wide ? grid.grid : styles.fields} testID={`${testID}-form-fields`}>
        <View style={cell} testID={`${testID}-form-salary-cell`}>
          <FormField label={DETAILS_FORM.salary} error={shown(errors.salary)}>
            <CurrencyInput
              value={salary}
              onValueChange={(value, text) => {
                setSalary(value);
                setSalaryText(text);
              }}
              accessibilityLabel={DETAILS_FORM.salary}
              editable={!saving}
              testID={`${testID}-form-salary`}
            />
          </FormField>
        </View>
        <View style={cell} testID={`${testID}-form-employee-cell`}>
          <FormField
            label={DETAILS_FORM.employee}
            hint={contributionMonthlyHint(monthlyFor(employee), formatWholePounds)}
            error={shown(errors.employee)}
          >
            <PercentInput
              value={employee}
              onValueChange={(value, text) => {
                setEmployee(value);
                setEmployeeText(text);
              }}
              decimals={4}
              accessibilityLabel={DETAILS_FORM.employee}
              editable={!saving}
              testID={`${testID}-form-employee`}
            />
          </FormField>
        </View>
        <View style={cell} testID={`${testID}-form-employer-cell`}>
          <FormField
            label={DETAILS_FORM.employer}
            hint={contributionMonthlyHint(monthlyFor(employer), formatWholePounds)}
            error={shown(errors.employer)}
          >
            <PercentInput
              value={employer}
              onValueChange={(value, text) => {
                setEmployer(value);
                setEmployerText(text);
              }}
              decimals={4}
              accessibilityLabel={DETAILS_FORM.employer}
              editable={!saving}
              testID={`${testID}-form-employer`}
            />
          </FormField>
        </View>
        {/* The switches stay 16 apart on a wide page too (web's `checkStack` is 4): touch targets. */}
        <View
          style={wide ? [grid.full, styles.fields] : styles.fields}
          testID={`${testID}-form-method`}
        >
          <Switch
            label={DETAILS_FORM.sacrifice}
            hint={DETAILS_FORM.sacrificeHint}
            value={sacrifice}
            busy={saving}
            onValueChange={(next) => {
              setMethodChanged(true);
              setSacrifice(next);
              if (!next) {
                setEmployerNi(false);
              }
            }}
            testID={`${testID}-form-sacrifice`}
          />
          <Switch
            label={DETAILS_FORM.employerNi}
            hint={sacrifice ? DETAILS_FORM.employerNiHint : DETAILS_FORM.employerNiOff}
            value={sacrifice && employerNi}
            disabled={!sacrifice}
            busy={saving}
            onValueChange={(next) => {
              setMethodChanged(true);
              setEmployerNi(next);
            }}
            testID={`${testID}-form-employer-ni`}
          />
        </View>
      </View>
      <View style={styles.buttons}>
        <Button
          label={DETAILS_FORM.cancel}
          variant="ghost"
          size="sm"
          disabled={saving}
          testID={`${testID}-form-cancel`}
          onPress={() => onEditingChange(false)}
        />
        <Button
          label={DETAILS_FORM.save}
          size="sm"
          pending={saving}
          testID={`${testID}-form-save`}
          onPress={() => void submit()}
        />
      </View>
    </View>
  );
}

/**
 * "Your pots", as web's `PensionDetails` (E12 S12): the sky tile and heading, the pots, then the
 * saved salary and contributions behind a quiet drawer with the one Edit button, which the form
 * replaces while editing. A rate never answered reads "Not set", never 0 or a stand-in. Reads saved
 * data only; the what-if never writes here. Offline there is no Edit. Only the Pension screen uses
 * it: Retirement (S21) has its own read-only "Your plan details".
 */
export function PensionDetails({
  hasSalary,
  annualSalary,
  employeePercent,
  employerPercent,
  isSalarySacrifice,
  isSalarySacrificeEmployerNi,
  methodSet,
  editing,
  onEditingChange,
  onSave,
  savesLater = false,
  checkSalary,
  children,
  testID = "pension-details",
}: PensionDetailsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // At large text the stamp keeps its size, so the words have the width (as `ListRow`).
  const largeText = useLargeText();
  // After an edit (saved or cancelled) the drawer comes back open, where the person left it.
  const [reopen, setReopen] = useState(false);
  // The last save was kept on this phone (offline, or Flump could not be reached): said under the
  // facts once the form closes, whatever the network.
  const [keptHere, setKeptHere] = useState(false);
  const save = onSave
    ? async (values: PensionDetailsSaveValues) => {
        const result = await onSave(values);
        setKeptHere(result === "kept");
        return result;
      }
    : undefined;
  // The saved rates apply to the whole salary; without one the pounds are not known.
  const basis = { annualSalary: hasSalary ? annualSalary : null };
  const rateText = (percent: number | null): string =>
    percent === null
      ? NOT_SET
      : contributionRateText(
          percent,
          contributionMonthlyFromPercent(percent, basis),
          formatWholePounds,
        );
  const ratesNotSet = employeePercent === null || employerPercent === null;
  const method = !methodSet
    ? NOT_SET
    : isSalarySacrifice
      ? isSalarySacrificeEmployerNi
        ? DETAILS.methodSacrificeNi
        : DETAILS.methodSacrifice
      : DETAILS.methodNone;
  const isEditing = editing && save !== undefined;

  return (
    <View style={styles.base} testID={testID}>
      <View style={styles.header}>
        <IconTile
          name="clipboard-list"
          tone="sky"
          growWithText={!largeText}
          testID={`${testID}-tile`}
        />
        <View style={styles.headerText}>
          <Text accessibilityRole="header" textStyle="heading.sm">
            {DETAILS.title}
          </Text>
          <Text textStyle="body.sm" color="secondary">
            {DETAILS.description}
          </Text>
        </View>
      </View>
      <Toast
        message={keptHere && !isEditing ? OFFLINE_EDITS.kept : null}
        testID={`${testID}-kept`}
      />
      <Card variant="glass">
        {children}
        {isEditing && save ? (
          <DetailsForm
            annualSalary={annualSalary}
            employeePercent={employeePercent}
            employerPercent={employerPercent}
            isSalarySacrifice={isSalarySacrifice}
            isSalarySacrificeEmployerNi={isSalarySacrificeEmployerNi}
            onEditingChange={onEditingChange}
            onSave={save}
            checkSalary={checkSalary}
            savesLater={savesLater}
            testID={testID}
          />
        ) : (
          <CollapsibleDrawer
            // Keyed so a return from the form opens it where the person left it.
            key={reopen ? "reopened" : "first"}
            label={DETAILS.facts}
            openLabel={DETAILS.facts}
            initiallyOpen={reopen}
            testID={`${testID}-facts`}
          >
            <View style={styles.facts}>
              <Fact
                label={DETAILS.salary}
                value={hasSalary ? salaryYearly(annualSalary) : NOT_SET}
                unset={!hasSalary}
                testID={`${testID}-salary`}
              />
              <Fact
                label={DETAILS.youPay}
                value={rateText(employeePercent)}
                unset={employeePercent === null}
                testID={`${testID}-you-pay`}
              />
              <Fact
                label={DETAILS.employerPays}
                value={rateText(employerPercent)}
                unset={employerPercent === null}
                testID={`${testID}-employer-pays`}
              />
              <Fact
                label={DETAILS.method}
                value={method}
                unset={!methodSet}
                testID={`${testID}-method`}
              />
              {ratesNotSet ? (
                <Text textStyle="body.sm" color="secondary" testID={`${testID}-rates-note`}>
                  {DETAILS.ratesNotSetNote}
                </Text>
              ) : null}
              {onSave ? (
                <Button
                  label={DETAILS.edit}
                  accessibilityLabel={DETAILS.editFacts}
                  variant="secondary"
                  size="sm"
                  style={styles.edit}
                  testID={`${testID}-edit`}
                  onPress={() => {
                    setReopen(true);
                    setKeptHere(false);
                    onEditingChange(true);
                  }}
                />
              ) : null}
            </View>
          </CollapsibleDrawer>
        )}
      </Card>
    </View>
  );
}
