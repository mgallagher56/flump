import { paidDateTaxYearLine, validatePaidDate } from "@flump/finance-engine/invoicing";
import { formatDate } from "@flump/format";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { MARK_PAID_FORM, markPaidTitle } from "../../copy/invoicing";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { Text } from "../Text/Text";
import { createStyles } from "./MarkPaidForm.styles";

export interface MarkPaidFormProps {
  invoiceNumber: string;
  /** The invoice's issue date, "YYYY-MM-DD": the earliest paid date. */
  issueDate: string;
  /** Today in Europe/London, "YYYY-MM-DD": the default and latest paid date. */
  todayIso: string;
  saving?: boolean;
  onConfirm: (paidDate: string) => void;
  onCancel: () => void;
  /** Defaults to "mark-paid-form". */
  testID?: string;
}

const formatIssueDate = (iso: string) => formatDate(iso, { placeholder: iso });

/**
 * Asks for the paid date before an issued invoice is marked as paid, in a native sheet (S23
 * follow-ups, rulings 1 and 2). Web's dialog word for word; the engine's validatePaidDate gives
 * the field line, and the backend applies the same check.
 */
export function MarkPaidForm({
  invoiceNumber,
  issueDate,
  todayIso,
  saving = false,
  onConfirm,
  onCancel,
  testID = "mark-paid-form",
}: MarkPaidFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // "" while the three boxes do not make a real date.
  const [paidDate, setPaidDate] = useState(todayIso);
  const [tried, setTried] = useState(false);
  const fieldLine = validatePaidDate(paidDate, issueDate, todayIso, formatIssueDate);
  const taxYear = fieldLine ? null : paidDateTaxYearLine(paidDate);

  const submit = () => {
    if (saving) {
      return;
    }
    setTried(true);
    if (fieldLine) {
      return;
    }
    onConfirm(paidDate);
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
        error={tried && fieldLine ? fieldLine : undefined}
      >
        <DateField
          label={MARK_PAID_FORM.paidDateLabel}
          value={todayIso}
          clearable={false}
          onValueChange={({ iso }) => setPaidDate(iso ?? "")}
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
      <View style={styles.actions}>
        <Button
          label={MARK_PAID_FORM.confirm}
          pending={saving}
          testID={`${testID}-submit`}
          onPress={submit}
        />
        <Button
          label={MARK_PAID_FORM.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}
