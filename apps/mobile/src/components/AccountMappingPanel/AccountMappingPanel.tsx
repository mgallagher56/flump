import { listedInFile, newAccountDetailsLine } from "@flump/copy/imports";
import { takenAccountIds } from "@flump/finance-engine/imports";
import type { AccountMap, ExistingAccount, PreviewAccount } from "@flump/finance-engine/imports";
import { useMemo } from "react";
import { View } from "react-native";
import { MAPPING, MAPPING_HELP, NEW_ACCOUNT_OPTION } from "../../copy/imports";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Card } from "../Card/Card";
import { FormField } from "../FormField/FormField";
import { SelectField } from "../SelectField/SelectField";
import { Text } from "../Text/Text";
import { createStyles } from "./AccountMappingPanel.styles";

/** The option for "Create a new account": no existing account's id is this. */
const NEW = "__new__";

export interface AccountMappingPanelProps {
  accounts: ReadonlyArray<PreviewAccount>;
  existing: ReadonlyArray<ExistingAccount>;
  map: AccountMap;
  onChange: (ref: string, accountId: string | null) => void;
  /** Saving or checking: the choices are shown as they are and take no press. */
  disabled?: boolean;
  /** Defaults to "account-mapping". */
  testID?: string;
}

/**
 * Step one of the review, as web's `AccountMappingPanel`: each account in the import goes to a new
 * account or to one existing account, chosen from the app's select sheet. An existing account
 * already chosen for another row is not offered again (`takenAccountIds`).
 */
export function AccountMappingPanel({
  accounts,
  existing,
  map,
  onChange,
  disabled = false,
  testID = "account-mapping",
}: AccountMappingPanelProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Card variant="glass" testID={testID}>
      <View style={styles.base}>
        <Text accessibilityRole="header" textStyle="heading.sm">
          {MAPPING.heading}
        </Text>
        <Text textStyle="body.sm" color="secondary">
          {MAPPING_HELP}
        </Text>
        {accounts.map((account) => {
          const taken = takenAccountIds(map, account.ref);
          const details = map[account.ref]
            ? null
            : newAccountDetailsLine(account.type, account.details);
          const options = [
            { value: NEW, label: NEW_ACCOUNT_OPTION },
            ...existing
              .filter((e) => !taken.has(e.id))
              .map((e) => ({ value: e.id, label: `${e.name} (${e.type})` })),
          ];
          const matched =
            account.suggestedAccountId !== null &&
            account.suggestedAccountId !== undefined &&
            map[account.ref] === account.suggestedAccountId;
          return (
            <View key={account.ref} style={styles.account}>
              <FormField
                label={account.name}
                hint={listedInFile(account.type)}
                testID={`${testID}-${account.ref}-field`}
              >
                <SelectField
                  label={account.name}
                  options={options}
                  value={map[account.ref] ?? NEW}
                  editable={!disabled}
                  onChange={(value) => onChange(account.ref, value === NEW ? null : value)}
                  testID={`${testID}-${account.ref}`}
                />
              </FormField>
              {details ? (
                <Text
                  textStyle="body.sm"
                  color="secondary"
                  tabular
                  testID={`${testID}-${account.ref}-details`}
                >
                  {details}
                </Text>
              ) : null}
              {matched ? (
                <Text textStyle="body.sm" color="secondary">
                  {MAPPING.matched}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>
    </Card>
  );
}
