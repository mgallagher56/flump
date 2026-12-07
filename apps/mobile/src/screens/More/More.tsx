import { useMemo } from "react";
import { View } from "react-native";
import { Card } from "../../components/Card";
import { IconTile } from "../../components/IconTile";
import { ListRow } from "../../components/ListRow";
import { Pressable } from "../../components/Pressable";
import { Screen } from "../../components/Screen";
import { Text } from "../../components/Text";
import { SIGN_OUT } from "../../copy/auth";
import { MORE_SETTINGS_HEADING } from "../../copy/navigation";
import { MORE_FOOTER } from "../../navigation/navItems";
import { moreEntries } from "../../navigation/pageSwitches";
import { useTheme } from "../../theme/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { DevLinks } from "../DevLinks";
import { createStyles, FOOTER_TILE_MIN } from "./More.styles";

export interface MoreProps {
  /** Opens a page from the list, by its key (`flump://page/<key>`). */
  onOpenPage: (key: string) => void;
  /** Asks first (SessionGate's confirmation). */
  onSignOut: () => void;
  /**
   * The pages the person has switched on (the profile's `enabledPages`). Missing until the profile
   * has been read, or when it cannot be: the default set, Self Assessment off.
   */
  enabledPages?: ReadonlyArray<string> | null;
}

/** Web's drawer rows and tiles carry a 24 point stamp in the teal ink; Sign out's is neutral. */
const ROW_STAMP = { tone: "teal", size: 24 } as const;

/**
 * The More tab (E12 S4, plan 9.7) in the slide-out menu's grouping (app redesign A8, web's
 * `MobileNavDrawer` at 390): the pages the person has switched on (`pageSwitches.ts`, E12 S9) as
 * labelled sections on one card, in web's groups and order; Settings, Connect AI and Calculators as
 * a compact set of tiles, two columns while two fit; Sign out apart at the foot. Every row icon is
 * a stamp. In a development build the device check, gallery and sign-in check links sit at the foot
 * (moved from Home in S5); `DevLinks` is stripped from a production export.
 */
export function More({ onOpenPage, onSignOut, enabledPages }: MoreProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const tileBasis = FOOTER_TILE_MIN * Math.max(useTextScale(), 1);
  return (
    <Screen edges={["right", "left"]}>
      <View style={styles.page}>
        <Card variant="glass" padding="sm" testID="more-groups">
          <View style={styles.sections}>
            {moreEntries(enabledPages).map((entry) =>
              entry.kind === "group" ? (
                <View key={entry.key} style={styles.section}>
                  <Text
                    accessibilityRole="header"
                    textStyle="label.sm"
                    color="muted"
                    style={styles.heading}
                  >
                    {entry.label}
                  </Text>
                  {entry.pages.map((page) => (
                    <ListRow
                      key={page.key}
                      label={page.label}
                      tile={{ name: page.icon, ...ROW_STAMP }}
                      testID={`more-row-${page.key}`}
                      onPress={() => onOpenPage(page.key)}
                    />
                  ))}
                </View>
              ) : (
                // A group left with one page is a row of its own, as in web's drawer.
                <ListRow
                  key={entry.key}
                  label={entry.label}
                  tile={{ name: entry.icon, ...ROW_STAMP }}
                  testID={`more-row-${entry.pageKey}`}
                  onPress={() => onOpenPage(entry.pageKey)}
                />
              ),
            )}
          </View>
        </Card>
        <View style={styles.footer}>
          <Text
            accessibilityRole="header"
            textStyle="label.sm"
            color="muted"
            style={styles.footerHeading}
          >
            {MORE_SETTINGS_HEADING}
          </Text>
          <View style={styles.grid} testID="more-footer-grid">
            {MORE_FOOTER.map((page) => (
              <Pressable
                key={page.key}
                accessibilityRole="link"
                testID={`more-row-${page.key}`}
                style={({ pressed }) => [
                  styles.tile,
                  { flexBasis: tileBasis },
                  pressed ? styles.tilePressed : null,
                ]}
                onPress={() => onOpenPage(page.key)}
              >
                <IconTile name={page.icon} {...ROW_STAMP} testID={`more-row-${page.key}-tile`} />
                <Text textStyle="label.md" wholeWords style={styles.tileLabel}>
                  {page.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.signOut}>
            <ListRow
              label={SIGN_OUT}
              tile={{ name: "log-out", tone: "neutral", size: 24 }}
              accessibilityRole="button"
              testID="more-sign-out"
              onPress={onSignOut}
            />
          </View>
        </View>
        <DevLinks />
      </View>
    </Screen>
  );
}
