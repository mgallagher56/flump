import { useMemo } from "react";
import { View } from "react-native";
import { Card } from "../../components/Card/Card";
import { ListRow } from "../../components/ListRow/ListRow";
import { Screen } from "../../components/Screen/Screen";
import { Switch } from "../../components/Switch/Switch";
import { Text } from "../../components/Text/Text";
import { MOTION, SETTINGS } from "../../copy/settings";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./Settings.styles";

/** The four Settings pages, in web's order (Profile, Security, Data) with This phone after Profile. */
const SETTINGS_PAGES = [
  { key: "profile", label: SETTINGS.profile },
  { key: "phone", label: SETTINGS.phone },
  { key: "security", label: SETTINGS.security },
  { key: "data", label: SETTINGS.data },
] as const;

type SettingsPageKey = (typeof SETTINGS_PAGES)[number]["key"];

export interface SettingsProps {
  /** Opens a Settings page (`/settings/<key>`). */
  onOpen: (key: SettingsPageKey) => void;
}

/**
 * Settings' lasting Reduce motion choice (app redesign A9; web's `MotionSetting`): a compact card,
 * the Motion heading over the switch on a phone. Kept on this phone, as the colour theme is, and
 * written alike by the header's Pause motion. While the phone already asks for reduced motion the
 * hint says so: the phone's setting wins whatever the switch says.
 */
function MotionCard() {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { system, chosen, setChosen } = useMotionPreference();
  return (
    <Card padding="sm" style={styles.motion} testID="settings-motion">
      <Text accessibilityRole="header" textStyle="label.md">
        {MOTION.title}
      </Text>
      <Switch
        label={MOTION.reduce}
        hint={system ? MOTION.systemHint : MOTION.hint}
        value={chosen}
        testID="settings-reduce-motion"
        onValueChange={setChosen}
      />
    </Card>
  );
}

/**
 * Settings (E12 S9, plan 9.10): web's settings tabs as a list on a card, each row a pushed page,
 * since the app has no tabs component, then the Motion card, as web shows it under its tabs. This
 * phone is the app's own group: the colour theme and app lock.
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
              testID={`settings-row-${page.key}`}
              onPress={() => onOpen(page.key)}
            />
          ))}
        </Card>
        <MotionCard />
      </View>
    </Screen>
  );
}
