import { WEB_DELETE, WEB_RESET } from "@flump/copy/accountData";
import { useMemo } from "react";
import { View } from "react-native";
import { Button } from "../../components/Button/Button";
import { ExportDataSection } from "../../components/ExportDataSection/ExportDataSection";
import { Text } from "../../components/Text/Text";
import { useUkRules } from "../../country/ukRules";
import { useExportData } from "../../features/account-data/useAccountData";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./AccountDataActions.styles";

export interface AccountDataActionsProps {
  /** Restored offline: both actions are disabled (the screen says why, once). */
  offline?: boolean;
  /** Opens "Delete your account". */
  onOpenDelete: () => void;
  /**
   * Opens "Delete your financial data" (E12 S15). Only the Data page offers it, between the
   * download and the account deletion, as web's Data tab.
   */
  onOpenReset?: () => void;
  /**
   * `page` (the default): the Data page's sections, the delete action on its own below a divider
   * (A9). `quiet`: compact rows under another card, on the Not invited and Terms screens (A6).
   */
  layout?: "page" | "quiet";
}

/**
 * "Download your data" and "Delete your account" (E12 S9): on the Data page, and on the Not
 * invited and Terms screens, since data rights do not depend on the beta or on agreeing to new
 * terms (the backend allows both routes there).
 */
export function AccountDataActions({
  offline = false,
  onOpenDelete,
  onOpenReset,
  layout = "page",
}: AccountDataActionsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const ukRules = useUkRules();
  const exportData = useExportData();
  const disabled = offline || !exportData.available;
  const quiet = layout === "quiet";
  return (
    <View style={quiet ? styles.quiet : styles.page} testID="account-data-actions">
      <ExportDataSection
        state={exportData.state}
        format={exportData.format}
        disabled={disabled}
        quiet={quiet}
        onDownload={exportData.download}
      />
      {onOpenReset ? (
        <View style={styles.delete} testID="account-data-reset">
          <Text accessibilityRole="header" textStyle="heading.sm">
            {WEB_RESET.heading}
          </Text>
          <Text color="secondary">{WEB_RESET.description(ukRules)}</Text>
          <View style={styles.fit}>
            <Button
              label={WEB_RESET.trigger}
              variant="dangerSubtle"
              disabled={offline}
              testID="reset-financial-data-open"
              onPress={onOpenReset}
            />
          </View>
        </View>
      ) : null}
      <View style={quiet ? styles.quietDelete : styles.delete} testID="account-data-delete">
        <Text accessibilityRole="header" textStyle={quiet ? "label.md" : "heading.sm"}>
          {WEB_DELETE.heading}
        </Text>
        <Text color="secondary">{WEB_DELETE.description}</Text>
        <View style={styles.fit}>
          <Button
            label={WEB_DELETE.trigger}
            variant="dangerSubtle"
            size={quiet ? "sm" : undefined}
            disabled={disabled}
            testID="delete-account-open"
            onPress={onOpenDelete}
          />
        </View>
      </View>
    </View>
  );
}
