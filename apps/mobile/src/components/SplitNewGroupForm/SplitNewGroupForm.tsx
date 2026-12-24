import type { CreateSplitGroupRequest } from "@flump/api-contract";
import { SPLIT_COSTS_LIMITS, SPLIT_NAME_MAX } from "@flump/api-contract";
import { FIX_FIELDS } from "@flump/copy/accountForms";
import {
  personFieldLabel,
  SPLIT_GROUP_FORM as COPY,
  splitCurrencyOptions,
} from "@flump/copy/splitCosts";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { SelectField } from "../SelectField/SelectField";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./SplitNewGroupForm.styles";

export interface SplitNewGroupFormProps {
  /** The person's own currency: what the group starts in. */
  currency: string;
  /** The first name on their profile, or "". */
  yourName: string;
  /** Makes the ids. Each is made once, so a second press after a lost answer adds nothing twice. */
  makeId: () => string;
  /** The connection dropped with the form open: it stays, and saves once Flump answers. */
  offline?: boolean;
  saving?: boolean;
  error?: string | null;
  onCreate: (group: CreateSplitGroupRequest) => void;
  /** Something is missing: the parent brings the line that says so into view. */
  onInvalid?: () => void;
  onCancel: () => void;
  /** Defaults to "split-new-group-form". */
  testID?: string;
}

/**
 * A name and who is in it. Nothing else has to be decided before the first cost. A box left empty
 * is left out, so none has to be removed.
 */
export function SplitNewGroupForm({
  currency: ownCurrency,
  yourName,
  makeId,
  offline = false,
  saving = false,
  error = null,
  onCreate,
  onInvalid,
  onCancel,
  testID = "split-new-group-form",
}: SplitNewGroupFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [ids] = useState(() => ({ group: makeId(), me: makeId() }));
  const [name, setName] = useState("");
  const [me, setMe] = useState(yourName);
  const [people, setPeople] = useState(() => [0, 1].map(() => ({ id: makeId(), name: "" })));
  const [currency, setCurrency] = useState(ownCurrency);
  const [tried, setTried] = useState(false);
  const nameLine = name.trim() ? undefined : COPY.nameMissing;
  const meLine = me.trim() ? undefined : COPY.yourNameMissing;
  const wrong = nameLine ?? meLine;

  const submit = () => {
    if (saving || offline) {
      return;
    }
    setTried(true);
    if (wrong) {
      onInvalid?.();
      return;
    }
    onCreate({
      id: ids.group,
      name: name.trim(),
      currency,
      me: { id: ids.me, name: me.trim() },
      people: people.flatMap((p) => (p.name.trim() ? [{ id: p.id, name: p.name.trim() }] : [])),
    });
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
      {tried && wrong ? <InlineAlert message={FIX_FIELDS} testID={`${testID}-fix`} /> : null}
      <FormField label={COPY.name} hint={COPY.nameHint} error={tried ? nameLine : undefined}>
        <TextField
          value={name}
          onChangeText={setName}
          accessibilityLabel={COPY.name}
          autoComplete="off"
          maxLength={SPLIT_NAME_MAX}
          testID={`${testID}-name`}
        />
      </FormField>
      <FormField label={COPY.yourName} hint={COPY.yourNameHint} error={tried ? meLine : undefined}>
        <TextField
          value={me}
          onChangeText={setMe}
          accessibilityLabel={COPY.yourName}
          autoComplete="off"
          maxLength={SPLIT_NAME_MAX}
          testID={`${testID}-you`}
        />
      </FormField>
      <View style={styles.people}>
        <Text textStyle="label.md">{COPY.people}</Text>
        <Text textStyle="body.sm" color="secondary">
          {COPY.peopleHint}
        </Text>
        {people.map((person, i) => (
          <FormField key={person.id} label={personFieldLabel(i + 2)}>
            <TextField
              value={person.name}
              onChangeText={(text) =>
                setPeople((now) => now.map((p) => (p.id === person.id ? { ...p, name: text } : p)))
              }
              accessibilityLabel={personFieldLabel(i + 2)}
              autoComplete="off"
              maxLength={SPLIT_NAME_MAX}
              testID={`${testID}-person-${i + 2}`}
            />
          </FormField>
        ))}
        {people.length < SPLIT_COSTS_LIMITS.people - 1 ? (
          <Button
            label={COPY.addPerson}
            icon="plus"
            variant="outline"
            testID={`${testID}-add-person`}
            onPress={() => {
              const next = { id: makeId(), name: "" };
              setPeople((now) => [...now, next]);
            }}
          />
        ) : null}
      </View>
      <FormField label={COPY.currency} hint={COPY.currencyHint}>
        <SelectField
          label={COPY.currency}
          options={splitCurrencyOptions(ownCurrency)}
          value={currency}
          onChange={setCurrency}
          testID={`${testID}-currency`}
        />
      </FormField>
      <View style={styles.actions}>
        <Button
          label={COPY.create}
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
