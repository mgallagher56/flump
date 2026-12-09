import { useMemo } from "react";
import { View } from "react-native";
import { Card } from "../../components/Card/Card";
import { ListRow } from "../../components/ListRow/ListRow";
import { Screen } from "../../components/Screen/Screen";
import { SETTINGS } from "../../copy/settings";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./Settings.styles";

/** Settings pages: how Flump behaves, this phone, Connect AI, security and data. */
const SETTINGS_PAGES = [
  // First, so someone looking under Settings for their name finds it; Profile links back here.
  { key: "profile", label: SETTINGS.profile, testID: "settings-row-profile" },
  { key: "preferences", label: SETTINGS.preferences, testID: "settings-row-preferences" },
  { key: "phone", label: SETTINGS.phone, testID: "settings-row-phone" },
  { key: "connectAi", label: SETTINGS.connectAi, testID: "settings-row-connect-ai" },
  { key: "security", label: SETTINGS.security, testID: "settings-row-security" },
  { key: "data", label: SETTINGS.data, testID: "settings-row-data" },
] as const;

export type SettingsPageKey = (typeof SETTINGS_PAGES)[number]["key"];

export interface SettingsProps {
  /** Opens a Settings page (`/settings/<key>`, or Profile or Connect AI). */
  onOpen: (key: SettingsPageKey) => void;
}

/**
 * Settings (E12 S9, plan 9.10): Profile (who you are), how Flump behaves (Preferences), choices kept on this phone
 * (This phone), Connect AI, Security and Data. Motion lives in This phone.
 */
export function Settings({ onOpen }: SettingsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Screen edges={["right", "bottom", "left"]} testID="settings">
      <View style={styles.page}>
        <Card variant="glass" padding="sm" testID="settings-pages">
          {SETTINGS_PAGES.map((page) => (
            <ListRow
              key={page.key}
              label={page.label}
              testID={page.testID}
              onPress={() => onOpen(page.key)}
            />
          ))}
        </Card>
      </View>
    </Screen>
  );
}
