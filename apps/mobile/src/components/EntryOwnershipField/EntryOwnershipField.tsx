import { ACCOUNT_FORM, FIELD_ERRORS } from "@flump/copy/accountForms";
import { OWNERSHIP_OPTIONS } from "@flump/finance-engine/account-form";
import { DEFAULT_JOINT_SHARE_PERCENT } from "@flump/finance-engine/budget";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { FormField } from "../FormField/FormField";
import { OptionList } from "../OptionList/OptionList";
import { PercentInput } from "../PercentInput/PercentInput";
import { createStyles } from "./EntryOwnershipField.styles";

/** Whose an entry is. `sharePercent` is null for a sole one, and while no share can be read. */
export interface EntryOwnership {
  ownership: "sole" | "joint";
  sharePercent: number | null;
}

export interface EntryOwnershipFieldProps {
  value: EntryOwnership;
  onChange: (next: EntryOwnership) => void;
  /** Save was pressed: a share that is not from 1 to 99 says so. */
  tried?: boolean;
  /** Locked while the entry saves. */
  disabled?: boolean;
  /** Defaults to "entry-ownership". */
  testID?: string;
}

/** A saved row's ownership: a joint one with no share of its own counts at half, as on web. */
export const savedOwnership = (row: {
  ownership?: string | null;
  sharePercent?: number | null;
}): EntryOwnership =>
  row.ownership === "joint"
    ? { ownership: "joint", sharePercent: row.sharePercent ?? DEFAULT_JOINT_SHARE_PERCENT }
    : { ownership: "sole", sharePercent: null };

/** Whether a joint entry's share is one the backend takes: 100% is sole, and 0% none of it. */
export const isShareValid = ({ ownership, sharePercent }: EntryOwnership): boolean =>
  ownership === "sole" || (sharePercent !== null && sharePercent >= 1 && sharePercent <= 99);

/**
 * Sole or joint for one budget entry, and the person's share when joint, with the account form's
 * words and web's `EntryOwnershipField` rules. A joint entry counts at the share in the figures.
 */
export function EntryOwnershipField({
  value,
  onChange,
  tried = false,
  disabled = false,
  testID = "entry-ownership",
}: EntryOwnershipFieldProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID={testID}>
      <OptionList
        label={ACCOUNT_FORM.ownership}
        disabled={disabled}
        options={OWNERSHIP_OPTIONS}
        value={value.ownership}
        onChange={(ownership) => onChange(savedOwnership({ ownership }))}
        testID={`${testID}-choice`}
      />
      {value.ownership === "joint" ? (
        <FormField
          label={ACCOUNT_FORM.yourShare}
          error={tried && !isShareValid(value) ? FIELD_ERRORS.share : null}
        >
          <PercentInput
            value={value.sharePercent}
            decimals={0}
            editable={!disabled}
            onValueChange={(sharePercent) => onChange({ ownership: "joint", sharePercent })}
            accessibilityLabel={ACCOUNT_FORM.yourShare}
            testID={`${testID}-share`}
          />
        </FormField>
      ) : null}
    </View>
  );
}
