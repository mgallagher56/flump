import { BusinessPersonRole } from "@flump/api-contract";
import type { BusinessPersonDto, SaveBusinessPersonRequest } from "@flump/api-contract";
import {
  BUSINESS_PEOPLE,
  BUSINESS_PERSON_FORM as COPY,
  BUSINESS_ROLE,
  BUSINESS_ROLE_HINT,
} from "@flump/copy/businessPeople";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { OptionList } from "../OptionList/OptionList";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./BusinessPersonForm.styles";

export interface BusinessPersonFormProps {
  person: BusinessPersonDto | null;
  offline?: boolean;
  saving?: boolean;
  error?: string | null;
  onSave: (person: SaveBusinessPersonRequest) => void;
  onDelete: () => void;
  onInvalid?: () => void;
  onCancel: () => void;
  testID?: string;
}

const ROLES = BusinessPersonRole.options.map((value) => ({ value, label: BUSINESS_ROLE[value] }));

export function BusinessPersonForm({
  person,
  offline = false,
  saving = false,
  error = null,
  onSave,
  onDelete,
  onInvalid,
  onCancel,
  testID = "business-person-form",
}: BusinessPersonFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [name, setName] = useState(person?.name ?? "");
  const [role, setRole] = useState<BusinessPersonRole>(person?.role ?? "director");
  const [tried, setTried] = useState(false);
  const typed = name.trim();

  const submit = () => {
    if (saving || offline) {
      return;
    }
    setTried(true);
    if (typed) {
      onSave({ name: typed, role });
    } else {
      onInvalid?.();
    }
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {person ? BUSINESS_PEOPLE.editTitle : BUSINESS_PEOPLE.addTitle}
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
          autoComplete="off"
          maxLength={120}
          testID={`${testID}-name`}
        />
      </FormField>
      <OptionList
        label={COPY.role}
        options={ROLES}
        value={role}
        onChange={setRole}
        variant="segmented"
        testID={`${testID}-role`}
      />
      <Text textStyle="body.sm" color="secondary" testID={`${testID}-role-hint`}>
        {BUSINESS_ROLE_HINT[role]}
      </Text>
      <View style={styles.actions}>
        <Button
          label={COPY.save}
          pending={saving}
          disabled={offline}
          testID={`${testID}-submit`}
          onPress={submit}
        />
        {person && !person.left ? (
          <Button
            label={COPY.remove}
            variant="dangerSubtle"
            disabled={saving || offline}
            testID={`${testID}-delete`}
            onPress={onDelete}
          />
        ) : null}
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
