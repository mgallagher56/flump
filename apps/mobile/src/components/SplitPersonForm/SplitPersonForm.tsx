import type { SplitPersonDto } from "@flump/api-contract";
import { SPLIT_NAME_MAX } from "@flump/api-contract";
import { SPLIT_PERSON_FORM as COPY } from "@flump/copy/splitCosts";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./SplitPersonForm.styles";

export interface SplitPersonFormProps {
  /** The person to change, or null for a new one. */
  person: SplitPersonDto | null;
  /** The reader's own row: they leave with "Leave group", not from here. */
  isYou?: boolean;
  /** Not in any cost or payment, so they can be taken out again. */
  canRemove?: boolean;
  /** The connection dropped with the form open: it stays, and saves once Flump answers. */
  offline?: boolean;
  saving?: boolean;
  error?: string | null;
  /** `hasLeft` is there only where the form offers it. */
  onSave: (change: { name: string; hasLeft?: boolean }) => void;
  onRemove: () => void;
  onCancel: () => void;
  /** Defaults to "split-person-form". */
  testID?: string;
}

/** Adds somebody to a group by name, or changes one: their name, and whether they have left. */
export function SplitPersonForm({
  person,
  isYou = false,
  canRemove = false,
  offline = false,
  saving = false,
  error = null,
  onSave,
  onRemove,
  onCancel,
  testID = "split-person-form",
}: SplitPersonFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [name, setName] = useState(person?.name ?? "");
  const [hasLeft, setHasLeft] = useState(person?.hasLeft ?? false);
  const [tried, setTried] = useState(false);
  const missing = name.trim() === "";
  const offersLeft = person !== null && !isYou;

  const submit = () => {
    if (saving || offline) {
      return;
    }
    setTried(true);
    if (!missing) {
      onSave(offersLeft ? { name: name.trim(), hasLeft } : { name: name.trim() });
    }
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {person ? COPY.editTitle : COPY.addTitle}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      <FormField
        label={COPY.name}
        hint={COPY.nameHint}
        error={tried && missing ? COPY.nameMissing : undefined}
      >
        <TextField
          value={name}
          onChangeText={setName}
          accessibilityLabel={COPY.name}
          autoComplete="off"
          maxLength={SPLIT_NAME_MAX}
          testID={`${testID}-name`}
        />
      </FormField>
      {offersLeft ? (
        <Switch
          label={COPY.hasLeft}
          hint={COPY.hasLeftHint}
          value={hasLeft}
          onValueChange={setHasLeft}
          testID={`${testID}-left`}
        />
      ) : null}
      <View style={styles.actions}>
        <Button
          label={COPY.save}
          pending={saving}
          disabled={offline}
          testID={`${testID}-submit`}
          onPress={submit}
        />
        {person && canRemove ? (
          <Button
            label={COPY.remove}
            variant="dangerSubtle"
            disabled={saving || offline}
            testID={`${testID}-remove`}
            onPress={onRemove}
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
