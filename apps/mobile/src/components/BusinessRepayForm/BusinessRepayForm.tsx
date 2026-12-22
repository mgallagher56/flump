import { FIX_FIELDS } from "@flump/copy/accountForms";
import { BUSINESS_COST_FORM, BUSINESS_REPAY_FORM as COPY } from "@flump/copy/business";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Text } from "../Text/Text";
import { createStyles } from "./BusinessRepayForm.styles";

export interface BusinessRepayFormProps {
  /** What is about to be marked: "£46.20 for 3 payments". */
  owed: string;
  /** "YYYY-MM-DD": the date it starts on. */
  today: string;
  /** The connection dropped with the form open: it stays, and saves once Flump answers. */
  offline?: boolean;
  saving?: boolean;
  error?: string | null;
  onSave: (repaidOn: string) => void;
  /** Something is missing: the parent brings the line that says so into view. */
  onInvalid?: () => void;
  onCancel: () => void;
  /** Defaults to "business-repay-form". */
  testID?: string;
}

/** Marks everything the business owes its owner as paid back on one day, as web's dialog. */
export function BusinessRepayForm({
  owed,
  today,
  offline = false,
  saving = false,
  error = null,
  onSave,
  onInvalid,
  onCancel,
  testID = "business-repay-form",
}: BusinessRepayFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [firstDate] = useState(today);
  const [date, setDate] = useState<string | null>(today);
  const [tried, setTried] = useState(false);

  const submit = () => {
    if (saving || offline) {
      return;
    }
    setTried(true);
    if (date === null) {
      onInvalid?.();
      return;
    }
    onSave(date);
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {COPY.title}
      </Text>
      <Text color="secondary">{COPY.part}</Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {tried && date === null ? (
        <InlineAlert message={FIX_FIELDS} testID={`${testID}-fix`} />
      ) : null}
      <Text textStyle="heading.md" tabular testID={`${testID}-owed`}>
        {owed}
      </Text>
      <FormField label={COPY.date} error={tried && date === null ? COPY.dateMissing : undefined}>
        <DateField
          label={COPY.date}
          value={firstDate}
          onValueChange={({ iso }) => setDate(iso)}
          testID={`${testID}-date`}
        />
      </FormField>
      <View style={styles.actions}>
        <Button
          label={COPY.save}
          pending={saving}
          disabled={offline}
          testID={`${testID}-submit`}
          onPress={submit}
        />
        <Button
          label={BUSINESS_COST_FORM.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}
