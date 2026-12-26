import type { BusinessDateDto, SaveBusinessDateRequest } from "@flump/api-contract";
import { FIX_FIELDS } from "@flump/copy/accountForms";
import { BUSINESS_COST_FORM as COST_COPY } from "@flump/copy/business";
import { BUSINESS_DATE_FORM as COPY, BUSINESS_REPEATS } from "@flump/copy/businessMoney";
import type { BusinessDateStarter } from "@flump/copy/businessMoney";
import { keptDoneOn } from "@flump/finance-engine/business-money";
import { useMemo, useState } from "react";
import { Linking, View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { DateField } from "../DateField/DateField";
import type { DateFieldChange } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { SelectField } from "../SelectField/SelectField";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./BusinessDateForm.styles";

export interface BusinessDateFormProps {
  date: BusinessDateDto | null;
  starter?: BusinessDateStarter;
  onSave: (date: SaveBusinessDateRequest) => void;
  onDelete: () => void;
  /** The connection dropped with the form open: it stays, and saves once Flump answers. */
  offline?: boolean;
  saving?: boolean;
  error?: string | null;
  onInvalid?: () => void;
  onCancel: () => void;
  testID?: string;
}

const REPEATS = (["never", "monthly", "quarterly", "yearly"] as const).map((value) => ({
  value,
  label: BUSINESS_REPEATS[value],
}));

export function BusinessDateForm({
  date,
  starter,
  onDelete,
  offline = false,
  saving = false,
  error = null,
  onSave,
  onInvalid,
  onCancel,
  testID = "business-date-form",
}: BusinessDateFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [name, setName] = useState(date?.name ?? starter?.name ?? "");
  const [firstDue] = useState(date?.dueOn ?? "");
  const [dueOn, setDueOn] = useState<string | null>(firstDue || null);
  const [repeats, setRepeats] = useState(date?.repeats ?? starter?.repeats ?? "never");
  const savedDone = date?.doneOn ?? null;
  const [typed, setTyped] = useState<{ over: string | null; done: DateFieldChange } | null>(null);
  const typedDone = typed?.over === savedDone ? typed.done : null;
  const [notes, setNotes] = useState(date?.notes ?? "");
  const [tried, setTried] = useState(false);

  const asksDone = date?.doneOn && date.repeats === "never" && repeats === "never";
  const nameLine = name.trim() ? undefined : COPY.nameMissing;
  const dueLine = dueOn ? undefined : COPY.dueOnMissing;
  const doneLine =
    asksDone && typedDone && !typedDone.blank && !typedDone.iso ? COST_COPY.dateWrong : undefined;
  const ready = !nameLine && !dueLine && !doneLine;
  const shown = (line: string | undefined) => (tried ? line : undefined);

  const submit = () => {
    if (saving || offline) {
      return;
    }
    setTried(true);
    if (!ready || dueOn === null) {
      onInvalid?.();
      return;
    }
    const doneOn = typedDone ? typedDone.iso : savedDone;
    onSave({
      name: name.trim(),
      dueOn,
      repeats,
      doneOn: keptDoneOn(date, repeats, doneOn),
      notes: notes.trim() || null,
    });
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {date ? COPY.editTitle : COPY.addTitle}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {tried && !ready ? <InlineAlert message={FIX_FIELDS} testID={`${testID}-fix`} /> : null}
      {starter ? (
        <View style={styles.actions}>
          <Text color="secondary">{starter.about}</Text>
          {starter.link ? (
            <Button
              label={starter.link.label}
              variant="link"
              size="sm"
              accessibilityRole="link"
              testID={`${testID}-link`}
              onPress={() => void Linking.openURL(starter.link?.url ?? "")}
            />
          ) : null}
        </View>
      ) : null}
      <FormField label={COPY.name} error={shown(nameLine)}>
        <TextField
          value={name}
          onChangeText={setName}
          accessibilityLabel={COPY.name}
          autoComplete="off"
          maxLength={120}
          testID={`${testID}-name`}
        />
      </FormField>
      <FormField label={COPY.dueOn} error={shown(dueLine)}>
        <DateField
          label={COPY.dueOn}
          value={firstDue}
          onValueChange={({ iso }) => setDueOn(iso)}
          testID={`${testID}-due`}
        />
      </FormField>
      <FormField label={COPY.repeats}>
        <SelectField
          label={COPY.repeats}
          options={REPEATS}
          value={repeats}
          onChange={setRepeats}
          testID={`${testID}-repeats`}
        />
      </FormField>
      {asksDone ? (
        <FormField label={COPY.doneOn} hint={COPY.doneOnHint} error={shown(doneLine)}>
          <DateField
            clearable
            label={COPY.doneOn}
            value={date.doneOn ?? ""}
            onValueChange={(done) => setTyped({ over: savedDone, done })}
            testID={`${testID}-done`}
          />
        </FormField>
      ) : null}
      <FormField label={COST_COPY.notes}>
        <TextField
          value={notes}
          onChangeText={setNotes}
          accessibilityLabel={COST_COPY.notes}
          autoComplete="off"
          maxLength={2000}
          testID={`${testID}-notes`}
        />
      </FormField>
      <View style={styles.actions}>
        <Button
          label={COST_COPY.save}
          pending={saving}
          disabled={offline}
          testID={`${testID}-submit`}
          onPress={submit}
        />
        {date ? (
          <Button
            label={COPY.delete}
            variant="dangerSubtle"
            disabled={saving || offline}
            testID={`${testID}-delete`}
            onPress={onDelete}
          />
        ) : null}
        <Button
          label={COST_COPY.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}
