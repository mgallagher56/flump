import { LEGAL_PAGES } from "@flump/business-details";
import { useMemo } from "react";
import { Linking, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { DATA_PAGE } from "../../copy/accountData";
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
}

/**
 * Settings, Data (E12 S9, plan 9.10): web's Data tab less its browser storage switch. Download your
 * data, Delete your account, and the four legal pages from `LEGAL_PAGES`, opened in the system
 * browser as on the sign-in screen. Its sections sit a section apart, as web's Data tab at 390 (A9).
 */
export function DataSettings({
  offline = false,
  marketingOrigin,
  onOpenDelete,
  onOpenReset,
}: DataSettingsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Screen edges={["right", "left", "bottom"]} testID="data-settings">
      {offline ? <InlineAlert tone="info" message={DATA_PAGE.offline} /> : null}
      <View style={styles.page}>
        <AccountDataActions
          offline={offline}
          onOpenDelete={onOpenDelete}
          onOpenReset={onOpenReset}
        />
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
              onPress={() => void Linking.openURL(`${marketingOrigin}${page.path}`)}
            />
          ))}
        </View>
      </View>
    </Screen>
  );
}
