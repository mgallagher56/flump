import { WEB_DELETE, WEB_EXPORT } from "@flump/copy/accountData";
import { TERMS_WAY_OUT_SECTION } from "@flump/copy/terms";
import type { TermsAsk } from "@flump/copy/terms";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { Card } from "../../components/Card/Card";
import { DownloadDataSheet } from "../../components/DownloadDataSheet/DownloadDataSheet";
import { ListRow } from "../../components/ListRow/ListRow";
import type { ListRowProps } from "../../components/ListRow/ListRow";
import { Text } from "../../components/Text/Text";
import { SIGN_OUT } from "../../copy/auth";
import { useExportData } from "../../features/account-data/useAccountData";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./TermsRequired.styles";

export interface TermsWayOutProps {
  /** Null when the versions could not be read: the rows show without the words, which need them. */
  ask: TermsAsk | null;
  /**
   * The versions are being read: no rows, or the form would push them down under a finger. The read
   * ends in the form or a failure (the client's timeout), and both have the rows. A download already
   * started, and its sheet, carry on.
   */
  waiting: boolean;
  onSignOut?: () => void;
  onDeleteAccount?: () => void;
}

/**
 * For a person who does not agree: download their data, delete their account or sign out, as the
 * rows of one card. Data rights do not depend on agreeing to new terms (the backend allows both
 * routes here).
 */
export function TermsWayOut({ ask, waiting, onSignOut, onDeleteAccount }: TermsWayOutProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const exportData = useExportData();
  const [downloading, setDownloading] = useState(false);
  const words = ask && TERMS_WAY_OUT_SECTION[ask];
  const line = words && (onDeleteAccount ? words.body : words.alone);
  const rows: Array<ListRowProps> = [];
  if (onDeleteAccount) {
    rows.push(
      {
        label: WEB_EXPORT.heading,
        icon: "download",
        end: "chevron-right",
        disabled: !exportData.available,
        testID: "terms-download",
        onPress: () => setDownloading(true),
      },
      {
        label: WEB_DELETE.heading,
        icon: "trash-2",
        tone: "danger",
        end: "chevron-right",
        disabled: !exportData.available,
        testID: "delete-account-open",
        onPress: onDeleteAccount,
      },
    );
  }
  if (onSignOut) {
    rows.push({ label: SIGN_OUT, icon: "log-out", testID: "terms-sign-out", onPress: onSignOut });
  }
  return (
    <View style={styles.group} testID="terms-way-out">
      {words && line && !waiting ? (
        <View>
          <Text accessibilityRole="header" textStyle="label.md">
            {words.heading}
          </Text>
          <Text textStyle="body.sm" color="secondary">
            {line}
          </Text>
        </View>
      ) : null}
      {rows.length > 0 && !waiting ? (
        <Card surface="subtle" padding="none" elevation="none">
          {rows.map((row, i) => (
            <View key={row.label} style={i > 0 ? styles.ruled : null}>
              <ListRow {...row} accessibilityRole="button" />
            </View>
          ))}
        </Card>
      ) : null}
      <DownloadDataSheet
        visible={downloading}
        state={exportData.state}
        format={exportData.format}
        disabled={!exportData.available}
        onDownload={exportData.download}
        onClose={() => setDownloading(false)}
      />
    </View>
  );
}
