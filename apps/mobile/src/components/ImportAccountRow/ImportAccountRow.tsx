import { accountCountsLine, IMPORT_ACCOUNTS, REVIEW_TABLE } from "@flump/copy/importReview";
import { listedInFile, newAccountDetailsLine } from "@flump/copy/imports";
import {
  accountTickState,
  importPlan,
  takenAccountIds,
  toggleAccount,
  typedName,
} from "@flump/finance-engine/imports";
import type {
  AccountMap,
  AccountRows,
  ExistingAccount,
  ImportChoices,
} from "@flump/finance-engine/imports";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { formatMonth, NEW_ACCOUNT_OPTION } from "../../copy/imports";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { FormField } from "../FormField/FormField";
import { formatPounds } from "../Money/Money";
import { SelectField } from "../SelectField/SelectField";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { TickBox } from "../TickBox/TickBox";
import { createStyles } from "./ImportAccountRow.styles";

/** The option for "Create a new account": no existing account's id is this. */
const NEW = "__new__";
const MAX_ACCOUNT_NAME = 100;

export interface ImportAccountRowProps {
  entry: AccountRows;
  propertyName?: string;
  existing: ReadonlyArray<ExistingAccount>;
  map: AccountMap;
  /** An existing account's id, or null for a new account. */
  onMatch: (accountId: string | null) => void;
  choices: ImportChoices;
  onChoices: (choices: ImportChoices) => void;
  /** Its months are listed under it. */
  open: boolean;
  onToggleOpen: () => void;
  disabled?: boolean;
  /** Defaults to `import-account-<ref>`. */
  testID?: string;
}

/**
 * One account of an import: what it is, the months and figures it brings and where it goes. The
 * account to match to is shown at once when the person already has one of the same type, since a new
 * one would then count twice.
 */
export function ImportAccountRow({
  entry,
  propertyName,
  existing,
  map,
  onMatch,
  choices,
  onChoices,
  open,
  onToggleOpen,
  disabled = false,
  testID,
}: ImportAccountRowProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [editing, setEditing] = useState(false);
  const { account, rows, first, last } = entry;
  const { ref } = account;
  const id = testID ?? `import-account-${ref}`;
  const matchedId = map[ref] ?? null;
  const isNew = matchedId === null;
  const name = (isNew ? typedName(choices, ref) : "") || account.name;
  const state = accountTickState(rows, account, isNew, choices);
  const isLeft = choices.leftAccounts.has(ref);
  const taken = takenAccountIds(map, ref);
  const options = existing.filter((e) => !taken.has(e.id));
  const needsMatch = !isNew || options.some((e) => e.type === account.type);
  const details = isNew ? newAccountDetailsLine(account.type, account.details, propertyName) : null;
  const isSuggested = matchedId !== null && matchedId === account.suggestedAccountId;
  const notes = [listedInFile(account.type), isSuggested ? IMPORT_ACCOUNTS.matched : null, details]
    .filter((text) => text !== null)
    .join("\n");
  const counts = accountCountsLine(importPlan({ accounts: [account], rows }, map, choices));
  const show = open ? REVIEW_TABLE.hide(rows.length) : REVIEW_TABLE.show(rows.length);
  const edit = editing
    ? IMPORT_ACCOUNTS.done
    : needsMatch || options.length === 0
      ? IMPORT_ACCOUNTS.rename
      : IMPORT_ACCOUNTS.change;
  const months =
    first && last
      ? first.month === last.month
        ? formatMonth(first.month)
        : `${formatMonth(first.month)} to ${formatMonth(last.month)}`
      : IMPORT_ACCOUNTS.noMonths;
  const figures =
    first && last
      ? rows.length === 1
        ? formatPounds(last.value)
        : `${formatPounds(first.value)} to ${formatPounds(last.value)}`
      : null;
  return (
    <View style={styles.base} testID={id}>
      {state === "nothing" ? (
        <View style={styles.plain}>
          <Text>{name}</Text>
          <Text textStyle="body.sm" color="secondary">
            {notes}
          </Text>
        </View>
      ) : (
        <TickBox
          label={name}
          hint={notes}
          checked={state === "all"}
          mixed={state === "some"}
          disabled={disabled}
          onChange={() => onChoices(toggleAccount(rows, choices, ref, state !== "all"))}
          testID={`import-tick-account-${ref}`}
        />
      )}
      <View style={styles.under}>
        <View style={styles.figures}>
          <Text tabular>{months}</Text>
          {figures ? (
            <Text tabular testID={`${id}-balances`}>
              {figures}
            </Text>
          ) : null}
        </View>
        <View style={styles.figures}>
          <StatusBadge
            label={
              isLeft
                ? REVIEW_TABLE.skipped
                : isNew
                  ? IMPORT_ACCOUNTS.newAccount
                  : IMPORT_ACCOUNTS.existingAccount
            }
            tone={isLeft ? "neutral" : "info"}
            testID={`${id}-outcome`}
          />
          {counts && !isLeft ? (
            <Text textStyle="body.sm" color="secondary" tabular testID={`${id}-counts`}>
              {counts}
            </Text>
          ) : null}
        </View>
        {editing && isNew && !isLeft ? (
          <FormField label={IMPORT_ACCOUNTS.name} testID={`import-name-${ref}-field`}>
            <TextField
              accessibilityLabel={IMPORT_ACCOUNTS.name}
              value={Object.hasOwn(choices.names, ref) ? (choices.names[ref] ?? "") : account.name}
              onChangeText={(text) =>
                onChoices({ ...choices, names: { ...choices.names, [ref]: text } })
              }
              maxLength={MAX_ACCOUNT_NAME}
              editable={!disabled}
              testID={`import-name-${ref}`}
            />
          </FormField>
        ) : null}
        {needsMatch || (editing && !isLeft) ? (
          <FormField label={IMPORT_ACCOUNTS.destination(name)} testID={`import-map-${ref}-field`}>
            <SelectField
              label={IMPORT_ACCOUNTS.destination(name)}
              options={[
                { value: NEW, label: NEW_ACCOUNT_OPTION },
                ...options.map((e) => ({ value: e.id, label: `${e.name} (${e.type})` })),
              ]}
              value={matchedId ?? NEW}
              editable={!disabled}
              onChange={(value) => onMatch(value === NEW ? null : value)}
              testID={`import-map-${ref}`}
            />
          </FormField>
        ) : null}
        <View style={styles.buttons}>
          {rows.length > 0 ? (
            <Button
              label={show}
              accessibilityLabel={`${show} in ${name}`}
              accessibilityState={{ expanded: open }}
              variant="link"
              size="sm"
              testID={`import-show-${ref}`}
              onPress={onToggleOpen}
            />
          ) : null}
          {isNew && !isLeft ? (
            <Button
              label={edit}
              accessibilityLabel={`${edit} ${name}`}
              accessibilityState={{ expanded: editing }}
              variant="link"
              size="sm"
              testID={`import-edit-${ref}`}
              onPress={() => setEditing(!editing)}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}
