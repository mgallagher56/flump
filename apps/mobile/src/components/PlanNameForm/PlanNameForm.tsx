import { PLAN_A_CHANGE, PLAN_FORM, PLAN_FORM_PROBLEM } from "@flump/copy/planAChange";
import { MAX_PLAN_NAME_LENGTH } from "@flump/finance-engine/plans";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./PlanNameForm.styles";

export interface PlanNameFormProps {
  title: string;
  initialName: string;
  saving?: boolean;
  offline?: boolean;
  atLimit?: string | null;
  error?: string | null;
  onSave: (name: string) => void;
  onCancel: () => void;
  testID?: string;
}

export function PlanNameForm({
  title,
  initialName,
  saving = false,
  offline = false,
  atLimit = null,
  error = null,
  onSave,
  onCancel,
  testID = "plan-name-form",
}: PlanNameFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [name, setName] = useState(initialName);
  const [tried, setTried] = useState(false);
  const typed = name.trim();
  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {title}
      </Text>
      <FormField
        label={PLAN_A_CHANGE.name}
        error={tried && typed === "" ? PLAN_FORM_PROBLEM.name : null}
      >
        <TextField
          value={name}
          onChangeText={setName}
          editable={!saving}
          accessibilityLabel={PLAN_A_CHANGE.name}
          autoComplete="off"
          maxLength={MAX_PLAN_NAME_LENGTH}
          testID={`${testID}-name`}
        />
      </FormField>
      <View style={styles.actions}>
        {offline ? (
          <InlineAlert
            tone="info"
            haptic={false}
            message={PLAN_A_CHANGE.offline}
            testID={`${testID}-offline`}
          />
        ) : null}
        {atLimit ? (
          <InlineAlert tone="info" haptic={false} message={atLimit} testID={`${testID}-at-limit`} />
        ) : null}
        {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
        <Button
          label={PLAN_A_CHANGE.save}
          pending={saving}
          disabled={offline}
          testID={`${testID}-save`}
          onPress={() => {
            setTried(true);
            if (typed !== "") {
              onSave(typed);
            }
          }}
        />
        <Button
          label={PLAN_FORM.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}
