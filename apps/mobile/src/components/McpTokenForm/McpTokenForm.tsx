import { TOKEN_EXPIRY_OPTIONS, TOKEN_FORM } from "@flump/copy/connectAi";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { FormField } from "../FormField/FormField";
import { SelectField } from "../SelectField/SelectField";
import { Switch } from "../Switch/Switch";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./McpTokenForm.styles";

export type McpExpiryOptionValue = (typeof TOKEN_EXPIRY_OPTIONS)[number]["value"];

export interface McpTokenFormProps {
  name: string;
  onChangeName: (name: string) => void;
  expiryDays: McpExpiryOptionValue;
  onChangeExpiryDays: (days: McpExpiryOptionValue) => void;
  allowStaging: boolean;
  onChangeAllowStaging: (allow: boolean) => void;
  creating: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  testID?: string;
}

/**
 * Form to mint an expiring AI connection token (E12 S16, plan 9.10j).
 * Mirrors web's `McpConnectionCard` form: connection name, expiry dropdown and opt-in staging
 * switch (off by default).
 */
export function McpTokenForm({
  name,
  onChangeName,
  expiryDays,
  onChangeExpiryDays,
  allowStaging,
  onChangeAllowStaging,
  creating,
  onSubmit,
  onCancel,
  testID = "token-generate-form",
}: McpTokenFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const canSubmit = name.trim().length > 0 && !creating;

  return (
    <View style={styles.stack} testID={testID}>
      <FormField label={TOKEN_FORM.nameLabel} hint={TOKEN_FORM.nameHint}>
        <TextField
          value={name}
          onChangeText={onChangeName}
          accessibilityLabel={TOKEN_FORM.nameLabel}
          editable={!creating}
          testID="mcp-token-name"
        />
      </FormField>

      <FormField label={TOKEN_FORM.expiryLabel}>
        <SelectField
          label={TOKEN_FORM.expiryLabel}
          options={TOKEN_EXPIRY_OPTIONS}
          value={expiryDays}
          onChange={onChangeExpiryDays}
          editable={!creating}
          testID="mcp-token-expiry"
        />
      </FormField>

      <Switch
        label={TOKEN_FORM.stagingLabel}
        hint={TOKEN_FORM.stagingHint}
        value={allowStaging}
        onValueChange={onChangeAllowStaging}
        disabled={creating}
        testID="mcp-token-allow-staging"
      />

      <View style={styles.actions}>
        <Button
          label={TOKEN_FORM.cancel}
          variant="ghost"
          size="sm"
          disabled={creating}
          testID="cancel-generate-token"
          onPress={onCancel}
        />
        <Button
          label={TOKEN_FORM.submit}
          variant="primary"
          size="sm"
          disabled={!canSubmit}
          pending={creating}
          testID="confirm-generate-token"
          onPress={onSubmit}
        />
      </View>
    </View>
  );
}
