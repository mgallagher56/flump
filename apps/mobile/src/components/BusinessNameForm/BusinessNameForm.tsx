import { BUSINESS_NAME_FORM as COPY } from "@flump/copy/business";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./BusinessNameForm.styles";

export interface BusinessNameFormProps {
  /** Null before the business has one. */
  name: string | null;
  /** The connection dropped with the form open: it stays, and saves once Flump answers. */
  offline?: boolean;
  saving?: boolean;
  error?: string | null;
  onSave: (name: string) => void;
  onCancel: () => void;
  /** Defaults to "business-name-form". */
  testID?: string;
}

/** Names the business, or renames it, in a native sheet, as web's dialog. */
export function BusinessNameForm({
  name: savedName,
  offline = false,
  saving = false,
  error = null,
  onSave,
  onCancel,
  testID = "business-name-form",
}: BusinessNameFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [name, setName] = useState(savedName ?? "");
  const [tried, setTried] = useState(false);
  const typed = name.trim();

  const submit = () => {
    if (saving || offline) {
      return;
    }
    setTried(true);
    if (typed) {
      onSave(typed);
    }
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {savedName === null ? COPY.addTitle : COPY.editTitle}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      <FormField
        label={COPY.name}
        hint={COPY.nameHint}
        error={tried && !typed ? COPY.nameMissing : undefined}
      >
        <TextField
          value={name}
          onChangeText={setName}
          accessibilityLabel={COPY.name}
          autoComplete="organization"
          maxLength={120}
          testID={`${testID}-name`}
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
