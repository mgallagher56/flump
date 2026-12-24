import {
  CHANGE_PAID_DATE_FORM,
  changePaidDateTitle,
  MARK_PAID_FORM,
  markPaidTitle,
  movedInSelfAssessment,
  NOT_ADDED_TO_SELF_ASSESSMENT,
  otherSelfEmployedIncomeLine,
} from "@flump/copy/invoicing";
import {
  getUkTaxYearForDate,
  paidDateTaxYearLine,
  validatePaidDate,
} from "@flump/finance-engine/invoicing";
import { formatDate } from "@flump/format";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { createStyles } from "./MarkPaidForm.styles";

export interface MarkPaidFormProps {
  invoiceNumber: string;
  /** The invoice's issue date, "YYYY-MM-DD": the earliest paid date. */
  issueDate: string;
  /** Set for an invoice that is already paid: the form changes its paid date instead. */
  payment?: {
    paidDate: string;
    /** The date of the income it added to Self Assessment, or null when it added none. */
    recordDate: string | null;
  } | null;
  /**
   * Tax years where Self Assessment has self-employed income that no invoice added; null when it
   * could not be read, undefined while it loads (the switch then waits, off).
   */
  otherIncomeTaxYears: ReadonlyArray<string> | null | undefined;
  /** Today in Europe/London, "YYYY-MM-DD", read as the sheet opened: the default and latest date. */
  todayIso: string;
  /** False outside the UK: no tax year line. */
  ukRules?: boolean;
  /** False while Self Assessment is closed to the person: nothing is added to it. */
  selfAssessmentOn?: boolean;
  /**
   * The paid date, and whether to add it to Self Assessment in the same save. On by default, unless
   * that tax year already has (or may have) other self-employed income.
   */
  onConfirm: (paidDate: string, addToSelfAssessment: boolean) => void;
  onCancel: () => void;
  /** Defaults to "mark-paid-form". */
  testID?: string;
}

const formatIssueDate = (iso: string) => formatDate(iso, { placeholder: iso });

/**
 * Asks for the paid date before an issued invoice is marked as paid, in a native sheet (S23
 * follow-ups, rulings 1 and 2), or for the new date of one already paid. Web's dialog word for word;
 * the engine's validatePaidDate gives the field line, and the backend applies the same check. As the void and delete confirmations,
 * Mark as paid closes the sheet at once and a refusal shows as the action line above the sections,
 * so the sheet has no saving state of its own.
 */
export function MarkPaidForm({
  invoiceNumber,
  issueDate,
  payment = null,
  otherIncomeTaxYears,
  todayIso,
  ukRules = true,
  selfAssessmentOn = true,
  onConfirm,
  onCancel,
  testID = "mark-paid-form",
}: MarkPaidFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // "" while the three boxes do not make a real date.
  const [paidDate, setPaidDate] = useState(payment?.paidDate ?? todayIso);
  // Null until the person switches it: until then it follows the paid date's tax year.
  const [pickedAdd, setPickedAdd] = useState<boolean | null>(null);
  // As the other invoicing sheets' fields: the line shows on a submit and clears on the next edit.
  const [shownLine, setShownLine] = useState<string | null>(null);
  const dateLine = validatePaidDate(paidDate, issueDate, todayIso, formatIssueDate);
  const fieldLine =
    dateLine ?? (paidDate === payment?.paidDate ? CHANGE_PAID_DATE_FORM.sameDate : null);
  const taxYear = dateLine ? null : getUkTaxYearForDate(paidDate);
  const recordTaxYear = payment?.recordDate ? getUkTaxYearForDate(payment.recordDate) : null;
  const canAdd = selfAssessmentOn && payment === null;
  const goesIntoYear = canAdd || (ukRules && recordTaxYear !== null && recordTaxYear !== taxYear);
  const otherIncomeLine =
    taxYear && goesIntoYear && otherIncomeTaxYears !== undefined
      ? otherSelfEmployedIncomeLine(taxYear, otherIncomeTaxYears)
      : null;
  const followsYear = otherIncomeTaxYears !== undefined && otherIncomeLine === null;
  const addToSelfAssessment = canAdd && (pickedAdd ?? followsYear);

  const submit = () => {
    if (fieldLine) {
      setShownLine(fieldLine);
      return;
    }
    onConfirm(paidDate, addToSelfAssessment);
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {payment ? changePaidDateTitle(invoiceNumber) : markPaidTitle(invoiceNumber)}
      </Text>
      <Text color="secondary">
        {payment ? CHANGE_PAID_DATE_FORM.message : MARK_PAID_FORM.message}
      </Text>
      <FormField
        label={MARK_PAID_FORM.paidDateLabel}
        hint={MARK_PAID_FORM.paidDateHint}
        error={shownLine ?? undefined}
      >
        <DateField
          label={MARK_PAID_FORM.paidDateLabel}
          value={payment?.paidDate ?? todayIso}
          clearable={false}
          onValueChange={({ iso }) => {
            setPaidDate(iso ?? "");
            setShownLine(null);
          }}
          testID={`${testID}-date`}
        />
      </FormField>
      {ukRules && taxYear ? (
        <Text
          color="secondary"
          tabular
          accessibilityLiveRegion="polite"
          testID={`${testID}-tax-year`}
        >
          {paidDateTaxYearLine(paidDate)}
          {recordTaxYear ? ` ${movedInSelfAssessment(recordTaxYear, taxYear)}` : null}
        </Text>
      ) : null}
      {otherIncomeLine ? (
        <InlineAlert
          tone="info"
          message={
            canAdd && !addToSelfAssessment
              ? `${otherIncomeLine} ${NOT_ADDED_TO_SELF_ASSESSMENT}`
              : otherIncomeLine
          }
          testID={`${testID}-other-income`}
        />
      ) : null}
      {canAdd ? (
        <Switch
          label={MARK_PAID_FORM.addToSelfAssessmentLabel}
          hint={MARK_PAID_FORM.addToSelfAssessmentHint}
          value={addToSelfAssessment}
          onValueChange={setPickedAdd}
          testID={`${testID}-add-to-tax`}
        />
      ) : null}
      <View style={styles.actions}>
        <Button
          label={payment ? CHANGE_PAID_DATE_FORM.confirm : MARK_PAID_FORM.confirm}
          testID={`${testID}-submit`}
          onPress={submit}
        />
        <Button
          label={MARK_PAID_FORM.cancel}
          variant="ghost"
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}
