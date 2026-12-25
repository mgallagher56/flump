import type { BusinessDateDto, SaveBusinessDateRequest } from "@flump/api-contract";
import { FIX_FIELDS } from "@flump/copy/accountForms";
import { BUSINESS_COST_FORM as COST_COPY } from "@flump/copy/business";
import { BUSINESS_DONE_FORM as COPY, businessNextTooSoon } from "@flump/copy/businessMoney";
import { suggestedNextBusinessDate } from "@flump/finance-engine/business-money";
import { formatDate } from "@flump/format";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Text } from "../Text/Text";
import { createStyles } from "./BusinessDoneForm.styles";

export interface BusinessDoneFormProps {
  date: BusinessDateDto;
  today: string;
  onSave: (date: SaveBusinessDateRequest) => void;
  offline?: boolean;
  saving?: boolean;
  error?: string | null;
  onInvalid?: () => void;
  onCancel: () => void;
  testID?: string;
}

const nextWrong = (next: string | null, dueOn: string): string | undefined => {
  if (next === null) {
    return COPY.nextMissing;
  }
  return next > dueOn ? undefined : businessNextTooSoon(formatDate(dueOn));
};

export function BusinessDoneForm({
  date,
  today,
  offline = false,
  saving = false,
  error = null,
  onSave,
  onInvalid,
  onCancel,
  testID = "business-done-form",
}: BusinessDoneFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { name, dueOn, repeats, notes } = date;
  const [firstDone] = useState(today);
  const [doneOn, setDoneOn] = useState<string | null>(today);
  const suggested = suggestedNextBusinessDate(date);
  const [typed, setTyped] = useState<{ over: string; next: string | null } | null>(null);
  const [tried, setTried] = useState(false);

  const next = typed?.over === suggested ? typed.next : suggested;
  const doneLine =
    doneOn === null ? COPY.doneOnMissing : doneOn > today ? COPY.doneOnAhead : undefined;
  const nextLine = suggested === null ? undefined : nextWrong(next, dueOn);
  const ready = !doneLine && !nextLine;
  const shown = (line: string | undefined) => (tried ? line : undefined);

  const submit = () => {
    if (saving || offline) {
      return;
    }
    setTried(true);
    if (!ready) {
      onInvalid?.();
      return;
    }
    onSave({ name, dueOn: next ?? dueOn, repeats, doneOn, notes });
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {COPY.title}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {tried && !ready ? <InlineAlert message={FIX_FIELDS} testID={`${testID}-fix`} /> : null}
      <Text>{name}</Text>
      <FormField label={COPY.doneOn} error={shown(doneLine)}>
        <DateField
          label={COPY.doneOn}
          value={firstDone}
          onValueChange={({ iso }) => setDoneOn(iso)}
          testID={`${testID}-date`}
        />
      </FormField>
      {suggested === null ? null : (
        <FormField label={COPY.next} hint={COPY.nextHint} error={shown(nextLine)}>
          <DateField
            label={COPY.next}
            value={suggested}
            onValueChange={({ iso }) => setTyped({ over: suggested, next: iso })}
            testID={`${testID}-next`}
          />
        </FormField>
      )}
      <View style={styles.actions}>
        <Button
          label={COPY.save}
          pending={saving}
          disabled={offline}
          testID={`${testID}-submit`}
          onPress={submit}
        />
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
