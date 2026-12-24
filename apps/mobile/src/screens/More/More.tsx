import type { FeatureKey } from "@flump/api-contract";
import { WAITING_IMPORTS } from "@flump/copy/importsWaiting";
import { SETTINGS } from "@flump/copy/settings";
import { useMemo } from "react";
import { View } from "react-native";
import { Card } from "../../components/Card/Card";
import { IconTile } from "../../components/IconTile/IconTile";
import { ListRow } from "../../components/ListRow/ListRow";
import { Pressable } from "../../components/Pressable/Pressable";
import { isShownPicture, ProfilePicture } from "../../components/ProfilePicture/ProfilePicture";
import { Screen } from "../../components/Screen/Screen";
import { StatusBadge } from "../../components/StatusBadge/StatusBadge";
import { Text } from "../../components/Text/Text";
import { ThemeSwitch } from "../../components/ThemeSwitch/ThemeSwitch";
import { SIGN_OUT } from "../../copy/auth";
import { appVersionLine, MORE_SETTINGS_HEADING, SEND_FEEDBACK } from "../../copy/navigation";
import { appVersion } from "../../device/appVersion";
import { moreEntries, moreFooterEntries } from "../../navigation/pageSwitches";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { DevLinks } from "../DevLinks/DevLinks";
import { createStyles, FOOTER_TILE_MIN } from "./More.styles";

export interface MoreProps {
  /** Opens a page from the list, by its key (`flump://page/<key>`). */
  onOpenPage: (key: string) => void;
  /** Opens the Profile page from the row at the top of More. */
  onOpenProfile: () => void;
  /** Asks first (SessionGate's confirmation). */
  onSignOut: () => void;
  /** Opens the Send feedback form (`/feedback`). */
  onSendFeedback: () => void;
  /** The person's own picture, shown on the Profile row in place of its icon. */
  profilePicture?: string | null;
  /** The person's full name for the Profile row, or null/empty to show "Profile". */
  profileName?: string | null;
  /**
   * The pages the person has switched on (the profile's `enabledPages`). Missing until the profile
   * has been read, or when it cannot be: the default set, Self Assessment off.
   */
  enabledPages?: ReadonlyArray<string> | null;
  /** The pages currently shown on the bottom tab bar (dropped from More, as in web's drawer). */
  barPageKeys?: ReadonlySet<string>;
  /** The profile's `employmentType`, gating self-employed items such as Work log and invoicing. */
  employmentType?: string | null;
  /** The rollout flags: the areas open to this person, or null while not known (all open). */
  features?: ReadonlyArray<FeatureKey> | null;
  /** How many imports wait for review, shown on the Imports row. */
  waitingImports?: number;
  /** The profile's country: pages it does not have are left out. */
  country?: string | null;
}

/** Web's drawer rows and tiles carry a 24 point stamp in the teal ink; Sign out's is neutral. */
const ROW_STAMP = { tone: "teal", size: 24 } as const;

/**
 * The More tab (E12 S4, plan 9.7) in the slide-out menu's grouping (app redesign A8, web's
 * `MobileNavDrawer` at 390): the person's Profile row at the top, the pages the person has switched
 * on (`pageSwitches.ts`, E12 S9) as labelled sections on one card, in web's groups and order (with
 * a single-page group shown as its own row with no heading); Accounts, Calculators, the guides and Settings as
 * a compact set of tiles, two columns while two fit, then the colour theme switch; Send feedback
 * (web's avatar menu and footer have it; it opens the in-app form) and Sign out apart at the foot,
 * then the build's version.
 * Every row icon is a stamp. In a development build the device check, gallery and sign-in check
 * links sit at the foot (moved from Home in S5); `DevLinks` is stripped from a production export.
 */
export function More({
  onOpenPage,
  onOpenProfile,
  onSignOut,
  onSendFeedback,
  profileName,
  profilePicture,
  enabledPages,
  barPageKeys,
  employmentType,
  features = null,
  country,
  waitingImports = 0,
}: MoreProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const tileBasis = FOOTER_TILE_MIN * Math.max(useTextScale(), 1);
  const version = appVersion();
  const trimmedName = profileName?.trim();
  const facts = { selfEmployed: employmentType === "self-employed", features, country };
  const entries = moreEntries(enabledPages, barPageKeys, facts);
  return (
    <Screen edges={["right", "left"]}>
      <View style={styles.page}>
        <Card variant="glass" padding="sm" testID="more-profile">
          <ListRow
            label={trimmedName || SETTINGS.profile}
            // Read as "Profile, Sam Taylor", so a name alone never hides where the row goes.
            accessibilityLabel={trimmedName ? `${SETTINGS.profile}, ${trimmedName}` : undefined}
            tile={{ name: "user-round", ...ROW_STAMP }}
            picture={
              isShownPicture(profilePicture) ? (
                <ProfilePicture
                  picture={profilePicture}
                  firstName={trimmedName ?? null}
                  lastName={null}
                  size={ROW_STAMP.size}
                  testID="more-profile-picture"
                />
              ) : undefined
            }
            testID="more-row-profile"
            onPress={onOpenProfile}
          />
        </Card>
        {entries.length > 0 ? (
          <Card variant="glass" padding="sm" testID="more-groups">
            <View style={styles.sections}>
              {entries.map((entry) => {
                if (entry.kind === "group" && entry.pages.length === 1 && entry.pages[0]) {
                  const only = entry.pages[0];
                  // When Self Assessment is the only row in Pay, show it as its own row with no heading.
                  return (
                    <ListRow
                      key={only.key}
                      label={only.label}
                      tile={{ name: only.icon, ...ROW_STAMP }}
                      testID={`more-row-${only.key}`}
                      onPress={() => onOpenPage(only.key)}
                    />
                  );
                }
                return entry.kind === "group" ? (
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
                );
              })}
            </View>
          </Card>
        ) : null}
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
            {moreFooterEntries(barPageKeys, facts).map((page) => (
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
                <View style={styles.tileText}>
                  <Text textStyle="label.md" wholeWords style={styles.tileLabel}>
                    {page.label}
                  </Text>
                  {page.key === "imports" && waitingImports > 0 ? (
                    <StatusBadge
                      label={WAITING_IMPORTS.badge(waitingImports)}
                      tone="info"
                      testID={`more-row-${page.key}-badge`}
                    />
                  ) : null}
                </View>
              </Pressable>
            ))}
          </View>
          {/* The colour theme, here in the menu rather than in a strip over the page. */}
          <View style={styles.theme}>
            <ThemeSwitch testID="more-theme" />
          </View>
          <View style={styles.signOut}>
            <ListRow
              label={SEND_FEEDBACK}
              tile={{ name: "inbox", ...ROW_STAMP }}
              accessibilityRole="link"
              testID="more-send-feedback"
              onPress={onSendFeedback}
            />
            <ListRow
              label={SIGN_OUT}
              tile={{ name: "log-out", tone: "neutral", size: 24 }}
              accessibilityRole="button"
              testID="more-sign-out"
              onPress={onSignOut}
            />
          </View>
          <Text textStyle="label.sm" color="muted" style={styles.version} testID="more-version">
            {appVersionLine(version)}
          </Text>
        </View>
        <DevLinks />
      </View>
    </Screen>
  );
}
