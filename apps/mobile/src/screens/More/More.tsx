import type { FeatureKey } from "@flump/api-contract";
import { APP_SEARCH } from "@flump/copy/help/appSearch";
import { WAITING_IMPORTS } from "@flump/copy/importsWaiting";
import { EXAMPLE_LEAVE } from "@flump/copy/menuWords";
import { PLAN } from "@flump/copy/plan";
import { PLUS_TAG } from "@flump/copy/plusTag";
import { useMemo } from "react";
import { useWindowDimensions, View } from "react-native";
import { IconTile } from "../../components/IconTile/IconTile";
import { ListRow } from "../../components/ListRow/ListRow";
import { PlusTag } from "../../components/PlusTag/PlusTag";
import { Pressable } from "../../components/Pressable/Pressable";
import { isShownPicture, ProfilePicture } from "../../components/ProfilePicture/ProfilePicture";
import { Screen } from "../../components/Screen/Screen";
import { SearchLink } from "../../components/SearchLink/SearchLink";
import { StatusBadge } from "../../components/StatusBadge/StatusBadge";
import { Text } from "../../components/Text/Text";
import { ThemeSwitch } from "../../components/ThemeSwitch/ThemeSwitch";
import { SIGN_OUT } from "../../copy/auth";
import { appVersionLine, SEND_FEEDBACK } from "../../copy/navigation";
import { appVersion } from "../../device/appVersion";
import { exampleMenuPages, isPlusTagged, useExample } from "../../navigation/exampleMode";
import { featureGroups } from "../../navigation/pageSwitches";
import type { FeatureGroup } from "../../navigation/pageSwitches";
import { useWindowPageSides } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { DevLinks } from "../DevLinks/DevLinks";
import { createStyles, tileColumns } from "./More.styles";

export interface MoreProps {
  /** Opens a page from the grid, by its key (`flump://page/<key>`, `home` or `profile`). */
  onOpenPage: (key: string) => void;
  /** Asks first (SessionGate's confirmation). */
  onSignOut: () => void;
  /** Opens the Send feedback form (`/feedback`). */
  onSendFeedback: () => void;
  onSearch?: () => void;
  /** The person's own picture, shown on the Profile tile in place of its icon. */
  profilePicture?: string | null;
  /** The person's full name, for the initials shown when their picture cannot be drawn. */
  profileName?: string | null;
  /** Whether the person has Flump Plus: the tag under Profile. */
  hasPlusLook?: boolean;
  /**
   * The pages the person has switched on (the profile's `enabledPages`). Missing until the profile
   * has been read, or when it cannot be: the default set, Self Assessment off.
   */
  enabledPages?: ReadonlyArray<string> | null;
  /** The rollout flags: the areas open to this person, or null while not known (all open). */
  features?: ReadonlyArray<FeatureKey> | null;
  /** How many imports wait for review, shown on the Imports tile. */
  waitingImports?: number;
  /** The profile's country: pages it does not have are left out. */
  country?: string | null;
  /** The person has set up a business, which has its own menu. */
  hasBusiness?: boolean;
  /** In place of the person's own pages: a business's More (`BUSINESS_MORE`). */
  groups?: ReadonlyArray<FeatureGroup>;
}

/** Each tile's stamp, in points. */
const TILE_STAMP = 40;

/**
 * The More tab: every page the person can open, as tiles in their areas (owner, 23 December 2026),
 * as web's All features grid shows them, the pages on the tab bar included, and Profile
 * and Settings, which web leaves to its profile menu. Profile's tile shows the
 * person's own picture once they have one, and Imports says how many wait for review. Under it the colour
 * theme switch, Send feedback (web's grid and footer have it; it opens the in-app form),
 * Sign out and the build's version. In a development build the device check, gallery and sign-in
 * check links sit at the foot; `DevLinks` is stripped from a production export.
 */
export function More({
  onOpenPage,
  onSignOut,
  onSendFeedback,
  onSearch,
  profilePicture,
  profileName,
  hasPlusLook = false,
  enabledPages,
  features = null,
  country,
  waitingImports = 0,
  hasBusiness,
  groups = featureGroups(enabledPages, { features, country, hasBusiness }),
}: MoreProps) {
  const example = useExample();
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { width } = useWindowDimensions();
  const { left, right } = useWindowPageSides(theme);
  const columns = tileColumns(width - left - right, useTextScale());
  return (
    <Screen edges={["right", "left"]}>
      <View style={styles.page}>
        {onSearch ? (
          <SearchLink label={APP_SEARCH.label} testID="more-search" onPress={onSearch} />
        ) : null}
        {groups.map((group) => (
          <View key={group.key} style={styles.group} testID={`more-group-${group.key}`}>
            <Text
              accessibilityRole="header"
              textStyle="label.md"
              color="secondary"
              style={styles.heading}
            >
              {group.label}
            </Text>
            <View style={styles.tiles}>
              {(group.key === "yourAccount"
                ? [...group.pages, ...exampleMenuPages(example, features)]
                : group.pages
              ).map((page) => (
                <Pressable
                  key={page.key}
                  accessibilityRole="link"
                  // Named here, or the picture's own name would be read out as part of it.
                  accessibilityLabel={
                    page.key === "profile"
                      ? [page.label, ...(hasPlusLook ? [PLUS_TAG] : [])].join(", ")
                      : undefined
                  }
                  testID={`more-row-${page.key}`}
                  style={({ pressed }) => [
                    styles.tile,
                    { width: `${100 / columns}%` },
                    pressed ? styles.tilePressed : null,
                  ]}
                  onPress={() => onOpenPage(page.key)}
                >
                  {page.key === "profile" && isShownPicture(profilePicture) ? (
                    <View
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                    >
                      <ProfilePicture
                        picture={profilePicture}
                        firstName={profileName ?? null}
                        lastName={null}
                        size={TILE_STAMP}
                        testID="more-profile-picture"
                      />
                    </View>
                  ) : (
                    <IconTile
                      name={page.icon}
                      size={TILE_STAMP}
                      testID={`more-row-${page.key}-tile`}
                      tone="teal"
                    />
                  )}
                  <Text textStyle="label.md" wholeWords style={styles.tileLabel}>
                    {page.label}
                  </Text>
                  {page.key === "connectAi" && isPlusTagged(example, features) ? (
                    <View style={styles.tileBadge}>
                      <StatusBadge
                        label={PLAN.plusName}
                        tone="info"
                        testID={`more-row-${page.key}-plus`}
                      />
                    </View>
                  ) : null}
                  {page.key === "profile" && hasPlusLook ? (
                    <PlusTag testID="more-plus-tag" />
                  ) : null}
                  {page.key === "imports" && waitingImports > 0 ? (
                    <View style={styles.tileBadge}>
                      <StatusBadge
                        label={WAITING_IMPORTS.badge(waitingImports)}
                        tone="info"
                        testID={`more-row-${page.key}-badge`}
                      />
                    </View>
                  ) : null}
                </Pressable>
              ))}
            </View>
          </View>
        ))}
        <View style={styles.footer}>
          {/* The colour theme, here in the menu rather than in a strip over the page. */}
          <View style={styles.theme}>
            <ThemeSwitch testID="more-theme" />
          </View>
          {/* Feedback is sent from an account. */}
          {example ? null : (
            <ListRow
              label={SEND_FEEDBACK}
              tile={{ name: "inbox", tone: "teal", size: 24 }}
              accessibilityRole="link"
              testID="more-send-feedback"
              onPress={onSendFeedback}
            />
          )}
          <ListRow
            label={example ? EXAMPLE_LEAVE : SIGN_OUT}
            tile={{ name: "log-out", tone: "neutral", size: 24 }}
            accessibilityRole="button"
            testID="more-sign-out"
            onPress={onSignOut}
          />
          <Text textStyle="label.sm" color="muted" style={styles.version} testID="more-version">
            {appVersionLine(appVersion())}
          </Text>
        </View>
        <DevLinks />
      </View>
    </Screen>
  );
}
