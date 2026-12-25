import { LEGAL_PAGES } from "@flump/business-details/legal-pages";
import { DATA_PAGE } from "@flump/copy/accountData";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { Linking, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { sitePage } from "../../navigation/sitePage";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { AccountDataActions } from "../AccountDataActions/AccountDataActions";
import { createStyles } from "./DataSettings.styles";

export interface DataSettingsProps {
  /** Restored offline: the two actions are disabled, with one line saying why. */
  offline?: boolean;
  /** The marketing site, where the legal pages live. */
  marketingOrigin: string;
  onOpenDelete: () => void;
  /** Opens "Delete your financial data" (E12 S15). */
  onOpenReset: () => void;
  /** Who can look at the person's finances, first as on web. A slot, as the switches are. */
  viewAccess?: ReactNode;
  /**
   * The AI answers switch (web's privacy choices), between the actions and the legal pages. A slot
   * so this page reads no flags itself; it draws nothing while AI questions are closed.
   */
  aiAnswers?: ReactNode;
  /** The "Receipt reading" switch, after the AI answers switch as on web. A slot, as that one is. */
  receiptReading?: ReactNode;
  /**
   * The "Count my visits" switch (web's privacy choices, privacy notice 0.11), before the AI
   * answers switch as on web. A slot, so this page reads no stored choice itself.
   */
  visitCount?: ReactNode;
}

/**
 * Settings, Data (E12 S9, plan 9.10): web's Data tab less its browser storage switch. Who has
 * view-only access comes first, while there is any to show. Download your
 * data, Delete your account, and the four legal pages from `LEGAL_PAGES`, opened in the system
 * browser as on the sign-in screen. The Count my visits, AI answers and Receipt reading switches
 * sit before the legal pages, as on web. Its sections sit a section apart, as web's Data tab at 390 (A9).
 */
export function DataSettings({
  offline = false,
  marketingOrigin,
  onOpenDelete,
  onOpenReset,
  viewAccess = null,
  aiAnswers = null,
  receiptReading = null,
  visitCount = null,
}: DataSettingsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Screen edges={["right", "left", "bottom"]} testID="data-settings">
      {offline ? <InlineAlert tone="info" message={DATA_PAGE.offline} /> : null}
      <View style={styles.page}>
        {viewAccess}
        <AccountDataActions
          offline={offline}
          onOpenDelete={onOpenDelete}
          onOpenReset={onOpenReset}
        />
        {visitCount}
        {aiAnswers}
        {receiptReading}
        <View style={styles.legal} testID="data-settings-legal">
          <Text accessibilityRole="header" textStyle="heading.sm">
            {DATA_PAGE.legalHeading}
          </Text>
          {LEGAL_PAGES.map((page) => (
            <Button
              key={page.key}
              variant="link"
              accessibilityRole="link"
              accessibilityLabel={page.title}
              label={page.title}
              onPress={() => void Linking.openURL(sitePage(marketingOrigin, page.path))}
            />
          ))}
        </View>
      </View>
    </Screen>
  );
}
