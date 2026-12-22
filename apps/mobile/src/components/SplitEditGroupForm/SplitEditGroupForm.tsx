import { SPLIT_NAME_MAX } from "@flump/api-contract";
import { SPLIT_GROUP_FORM as COPY, splitCurrencyOptions } from "@flump/copy/splitCosts";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { SelectField } from "../SelectField/SelectField";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./SplitEditGroupForm.styles";

export interface SplitEditGroupFormProps {
  name: string;
  currency: string;
  /** False once there is a cost or a payment: their amounts are in the currency they were typed in. */
  canChangeCurrency: boolean;
  saving?: boolean;
  error?: string | null;
  /** `currency` is there only where the form offers it. */
  onSave: (change: { name: string; currency?: string }) => void;
  onCancel: () => void;
  /** Defaults to "split-edit-group-form". */
  testID?: string;
}

/** Changes a group's name, and its currency while nothing has been typed in it. */
export function SplitEditGroupForm({
  name: savedName,
  currency: savedCurrency,
  canChangeCurrency,
  saving = false,
  error = null,
  onSave,
  onCancel,
  testID = "split-edit-group-form",
}: SplitEditGroupFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [name, setName] = useState(savedName);
  const [currency, setCurrency] = useState(savedCurrency);
  const [tried, setTried] = useState(false);
  const missing = name.trim() === "";

  const submit = () => {
    if (saving) {
      return;
    }
    setTried(true);
    if (!missing) {
      onSave(canChangeCurrency ? { name: name.trim(), currency } : { name: name.trim() });
    }
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {COPY.editTitle}
      </Text>
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      <FormField label={COPY.name} error={tried && missing ? COPY.nameMissing : undefined}>
        <TextField
          value={name}
          onChangeText={setName}
          accessibilityLabel={COPY.name}
          autoComplete="off"
          maxLength={SPLIT_NAME_MAX}
          testID={`${testID}-name`}
        />
      </FormField>
      {canChangeCurrency ? (
        <FormField label={COPY.currency} hint={COPY.currencyHint}>
          <SelectField
            label={COPY.currency}
            options={splitCurrencyOptions(savedCurrency)}
            value={currency}
            onChange={setCurrency}
            testID={`${testID}-currency`}
          />
        </FormField>
      ) : null}
      <View style={styles.actions}>
        <Button label={COPY.save} pending={saving} testID={`${testID}-submit`} onPress={submit} />
        <Button
          label={COPY.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}
