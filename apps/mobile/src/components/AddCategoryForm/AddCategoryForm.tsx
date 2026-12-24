import { categoryLabel, EDITOR } from "@flump/copy/budget";
import { ADD_CATEGORY } from "@flump/copy/budgetEdit";
import { MAX_BUDGET_NAME_LENGTH } from "@flump/finance-engine/budget-dates";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { useMarkSheetEdited } from "../SheetModal/sheetEdit";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./AddCategoryForm.styles";

export interface AddCategoryFormProps {
  /** The budget's categories now: none is added twice. */
  existing: ReadonlyArray<string>;
  /** Saves a new category, its name trimmed and in lower case as web stores it. */
  onAdd: (category: string) => void;
  onCancel: () => void;
  saving?: boolean;
  /** What went wrong with the last save, in web's words. */
  error?: string | null;
  /** The connection dropped: what was typed stays, and Save waits. */
  offline?: boolean;
  /** Offline, and the change is kept on the phone to send later. */
  savesLater?: boolean;
  /** Defaults to "add-category". */
  testID?: string;
}

/** Web's `AddCategoryModal`: a category of the person's own, typed or picked from the examples. */
export function AddCategoryForm({
  existing,
  onAdd,
  onCancel,
  saving = false,
  error = null,
  offline = false,
  savesLater = false,
  testID = "add-category",
}: AddCategoryFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const markEdited = useMarkSheetEdited();
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  // Matched on what a person reads as well, so "Bills" typed again is not a second Bills.
  const taken = new Set(existing.flatMap((c) => [c.toLowerCase(), categoryLabel(c).toLowerCase()]));
  const typed = name.trim().toLowerCase();
  const choose = (next: string) => {
    setName(next);
    setProblem(null);
  };
  const submit = () => {
    if (offline || saving) {
      return;
    }
    const found =
      typed === "" ? ADD_CATEGORY.missing : taken.has(typed) ? ADD_CATEGORY.exists : null;
    setProblem(found);
    if (found === null) {
      onAdd(typed);
    }
  };
  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {ADD_CATEGORY.title}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : savesLater ? (
        <InlineAlert tone="info" message={OFFLINE_EDITS.formNote} testID={`${testID}-later`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      <FormField label={ADD_CATEGORY.name} hint={ADD_CATEGORY.example} error={problem}>
        <TextField
          editable={!saving}
          maxLength={MAX_BUDGET_NAME_LENGTH}
          value={name}
          onChangeText={choose}
          onSubmitEditing={submit}
          accessibilityLabel={ADD_CATEGORY.name}
          testID={`${testID}-name`}
        />
      </FormField>
      <View style={styles.group}>
        <Text textStyle="label.md">{ADD_CATEGORY.suggestedHeading}</Text>
        <View style={styles.suggestions}>
          {ADD_CATEGORY.suggested
            .filter((suggestion) => !taken.has(suggestion.toLowerCase()))
            .map((suggestion) => (
              <Button
                key={suggestion}
                label={suggestion}
                variant="outline"
                size="sm"
                disabled={saving}
                accessibilityState={{ selected: name === suggestion }}
                testID={`${testID}-suggested-${suggestion}`}
                onPress={() => {
                  markEdited();
                  choose(suggestion);
                }}
              />
            ))}
        </View>
      </View>
      <View style={styles.actions}>
        <Button
          label={ADD_CATEGORY.add}
          pending={saving}
          disabled={offline}
          testID={`${testID}-save`}
          onPress={submit}
        />
        <Button
          label={EDITOR.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}
