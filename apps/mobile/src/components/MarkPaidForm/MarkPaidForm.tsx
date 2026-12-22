import { MARK_PAID_FORM, markPaidTitle } from "@flump/copy/invoicing";
import { paidDateTaxYearLine, validatePaidDate } from "@flump/finance-engine/invoicing";
import { formatDate } from "@flump/format";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { createStyles } from "./MarkPaidForm.styles";

export interface MarkPaidFormProps {
  invoiceNumber: string;
  /** The invoice's issue date, "YYYY-MM-DD": the earliest paid date. */
  issueDate: string;
  /** Today in Europe/London, "YYYY-MM-DD", read as the sheet opened: the default and latest date. */
  todayIso: string;
  /** False outside the UK: no tax year line. */
  ukRules?: boolean;
  /** False while Self Assessment is closed to the person: nothing is added to it. */
  selfAssessmentOn?: boolean;
  /** The paid date, and whether to add it to Self Assessment in the same save (on by default). */
  onConfirm: (paidDate: string, addToSelfAssessment: boolean) => void;
  onCancel: () => void;
  /** Defaults to "mark-paid-form". */
  testID?: string;
}

const formatIssueDate = (iso: string) => formatDate(iso, { placeholder: iso });

/**
 * Asks for the paid date before an issued invoice is marked as paid, in a native sheet (S23
 * follow-ups, rulings 1 and 2). Web's dialog word for word; the engine's validatePaidDate gives
 * the field line, and the backend applies the same check. As the void and delete confirmations,
 * Mark as paid closes the sheet at once and a refusal shows as the action line above the sections,
 * so the sheet has no saving state of its own.
 */
export function MarkPaidForm({
  invoiceNumber,
  issueDate,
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
  const [paidDate, setPaidDate] = useState(todayIso);
  const [addToSelfAssessment, setAddToSelfAssessment] = useState(true);
  // As the other invoicing sheets' fields: the line shows on a submit and clears on the next edit.
  const [shownLine, setShownLine] = useState<string | null>(null);
  const fieldLine = validatePaidDate(paidDate, issueDate, todayIso, formatIssueDate);
  const taxYear = fieldLine || !ukRules ? null : paidDateTaxYearLine(paidDate);

  const submit = () => {
    if (fieldLine) {
      setShownLine(fieldLine);
      return;
    }
    onConfirm(paidDate, selfAssessmentOn && addToSelfAssessment);
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {markPaidTitle(invoiceNumber)}
      </Text>
      <Text color="secondary">{MARK_PAID_FORM.message}</Text>
      <FormField
        label={MARK_PAID_FORM.paidDateLabel}
        hint={MARK_PAID_FORM.paidDateHint}
        error={shownLine ?? undefined}
      >
        <DateField
          label={MARK_PAID_FORM.paidDateLabel}
          value={todayIso}
          clearable={false}
          onValueChange={({ iso }) => {
            setPaidDate(iso ?? "");
            setShownLine(null);
          }}
          testID={`${testID}-date`}
        />
      </FormField>
      {taxYear ? (
        <Text
          color="secondary"
          tabular
          accessibilityLiveRegion="polite"
          testID={`${testID}-tax-year`}
        >
          {taxYear}
        </Text>
      ) : null}
      {selfAssessmentOn ? (
        <Switch
          label={MARK_PAID_FORM.addToSelfAssessmentLabel}
          hint={MARK_PAID_FORM.addToSelfAssessmentHint}
          value={addToSelfAssessment}
          onValueChange={setAddToSelfAssessment}
          testID={`${testID}-add-to-tax`}
        />
      ) : null}
      <View style={styles.actions}>
        <Button label={MARK_PAID_FORM.confirm} testID={`${testID}-submit`} onPress={submit} />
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
