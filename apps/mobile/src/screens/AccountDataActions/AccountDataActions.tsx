import { useMemo } from "react";
import { View } from "react-native";
import { Button } from "../../components/Button";
import { ExportDataSection } from "../../components/ExportDataSection";
import { Text } from "../../components/Text";
import { WEB_DELETE } from "../../copy/accountData";
import { useExportData } from "../../features/account-data/useAccountData";
import { useTheme } from "../../theme/ThemeProvider";
import { createStyles } from "./AccountDataActions.styles";

export interface AccountDataActionsProps {
  /** Restored offline: both actions are disabled (the screen says why, once). */
  offline?: boolean;
  /** Opens "Delete your account". */
  onOpenDelete: () => void;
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
  layout = "page",
}: AccountDataActionsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const exportData = useExportData();
  const disabled = offline || !exportData.available;
  const quiet = layout === "quiet";
  return (
    <View style={quiet ? styles.quiet : styles.page} testID="account-data-actions">
      <ExportDataSection
        state={exportData.state}
        disabled={disabled}
        quiet={quiet}
        onDownload={exportData.download}
      />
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
