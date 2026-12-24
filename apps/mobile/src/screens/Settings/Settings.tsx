import { SETTINGS } from "@flump/copy/settings";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import { Card } from "../../components/Card/Card";
import { ListDetailLayout } from "../../components/ListDetailLayout/ListDetailLayout";
import { ListRow } from "../../components/ListRow/ListRow";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import type { TextRef } from "../../components/Text/Text";
import { focusScreenReader } from "../../device/focusScreenReader";
import { useScreenFocused } from "../../navigation/screenFocus";
import { usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./Settings.styles";

/** Settings pages: how Flump behaves, this phone, Connect AI, security, the plan and data. */
const SETTINGS_PAGES = [
  // First, so someone looking under Settings for their name finds it; Profile links back here.
  { key: "profile", label: SETTINGS.profile, testID: "settings-row-profile" },
  { key: "preferences", label: SETTINGS.preferences, testID: "settings-row-preferences" },
  { key: "whatYouUse", label: SETTINGS.whatYouUse, testID: "settings-row-what-you-use" },
  // Named for the device ("This iPad" on an iPad), read as the list draws: the device's noun is set
  // as the app starts, after this file loads.
  {
    key: "phone",
    get label(): string {
      return SETTINGS.phone;
    },
    testID: "settings-row-phone",
  },
  // Only while its area is open to the person (`connectAiOpen`), as More's own row.
  { key: "connectAi", label: SETTINGS.connectAi, testID: "settings-row-connect-ai" },
  { key: "security", label: SETTINGS.security, testID: "settings-row-security" },
  { key: "plan", label: SETTINGS.plan, testID: "settings-row-plan" },
  // Only for someone in a household (`household`), as web's tab.
  { key: "household", label: SETTINGS.household, testID: "settings-row-household" },
  { key: "data", label: SETTINGS.data, testID: "settings-row-data" },
] as const;

export type SettingsPageKey = (typeof SETTINGS_PAGES)[number]["key"];

/** The pages shown beside the list on a wide page. Connect AI opens on its own page there too. */
export type SettingsPaneKey = Exclude<SettingsPageKey, "connectAi">;

const isPaneKey = (key: SettingsPageKey): key is SettingsPaneKey => key !== "connectAi";

export interface SettingsProps {
  /**
   * Opens a Settings page (`/settings/<key>`, or Profile, What you use or Connect AI): a row on a phone, and the
   * picked page when the page narrows under 840, so the person stays on it.
   */
  onOpen: (key: SettingsPageKey) => void;
  /**
   * The page a row shows beside the list on a wide page (840 and more). Left out, every row opens
   * its own page, as on a phone.
   */
  pane?: (key: SettingsPaneKey) => ReactNode;
  /** Whether Connect AI is open to the person (rollout flags): a page not open yet is not listed. */
  connectAiOpen: boolean;
  /** Whether the person is in a household, so the list has its page. Defaults to false. */
  household?: boolean;
  plan?: boolean;
}

/**
 * Settings (E12 S9, plan 9.10): Profile (who you are), how Flump behaves (Preferences), which
 * features show (What you use), choices kept
 * on this phone (This phone), Connect AI, Security, Plan (while the `plus` area is open) and Data. Motion lives in This phone.
 */
export function Settings({
  onOpen,
  pane,
  connectAiOpen,
  household = false,
  plan = false,
}: SettingsProps) {
  // Held here, outside the page: crossing 840 draws the page's content afresh (it stops or starts
  // scrolling), and the page picked has to outlive that.
  const [picked, setPicked] = useState<SettingsPaneKey | null>(null);
  const wasSplit = useRef<boolean | null>(null);
  // Whether the window changed size while another page covered this one. A covered page does not
  // draw again until it is back in front, so it learns of a turn only then, and that late news
  // must not push a page: the person had already left Settings (iPad device pass, 20 December
  // 2026: Delete account opened from the Data pane, the iPad turned upright, and Back landed on a
  // Data page pushed on return, a second Back from the list). The window's own size reaches this
  // page at once, covered or not, so it tells the two apart.
  const focused = useScreenFocused();
  const { width: windowWidth } = useWindowDimensions();
  const lastWindowWidth = useRef(windowWidth);
  const turnedWhileCovered = useRef(false);
  useEffect(() => {
    if (windowWidth !== lastWindowWidth.current) {
      lastWindowWidth.current = windowWidth;
      turnedWhileCovered.current = !focused;
    }
  }, [windowWidth, focused]);
  const onSplit = useCallback(
    (split: boolean) => {
      // Household after leaving is only the line that says so: the list, not a page with nothing on it.
      const gone = (picked === "household" && !household) || (picked === "plan" && !plan);
      if (
        wasSplit.current === true &&
        !split &&
        picked !== null &&
        !gone &&
        !turnedWhileCovered.current
      ) {
        onOpen(picked);
      }
      turnedWhileCovered.current = false;
      wasSplit.current = split;
    },
    [picked, onOpen, household, plan],
  );
  return (
    <Screen
      edges={["right", "bottom", "left"]}
      column="wide"
      fillWhenWide={pane !== undefined}
      testID="settings"
    >
      <SettingsBody
        onOpen={onOpen}
        pane={pane}
        connectAiOpen={connectAiOpen}
        household={household}
        plan={plan}
        picked={picked}
        onPick={setPicked}
        onSplit={onSplit}
      />
    </Screen>
  );
}

interface SettingsBodyProps extends SettingsProps {
  picked: SettingsPaneKey | null;
  onPick: (key: SettingsPaneKey) => void;
  /** Told whether the list sits beside a page, each time that may have changed. */
  onSplit: (split: boolean) => void;
}

/**
 * The list on a phone or a narrow page. On a wide page (tablet plan, piece 3, as web's settings
 * tabs) the list sits beside the picked page: Profile until a row is picked, then the last one
 * picked. A row picks its page in place; Connect AI still opens on its own page.
 *
 * Narrowing under 840 with a picked page opens it on its own page, so the person stays on it.
 * That page is drawn afresh: a value typed in the pane and not yet saved is not carried over.
 * Likewise, picking another row drops unsaved edits in the pane left. Narrowing while a page opened
 * from a pane is on top leaves that page on top, and Back goes to the list (also when the page
 * only learns of the narrowing as Back brings it forward).
 */
function SettingsBody({
  onOpen,
  pane,
  connectAiOpen,
  household = false,
  plan = false,
  picked,
  onPick,
  onSplit,
}: SettingsBodyProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { wide } = usePageLayout();
  const split = wide && pane !== undefined;
  const shown: SettingsPaneKey =
    picked === null || (picked === "plan" && !plan) ? "profile" : picked;
  // Kept while it is the page picked, so leaving from the pane still shows that it is done.
  const pages = SETTINGS_PAGES.filter(
    (page) =>
      (page.key !== "connectAi" || connectAiOpen) &&
      (page.key !== "household" || household || (split && shown === "household")) &&
      (page.key !== "plan" || plan),
  );
  useEffect(() => onSplit(split), [split, onSplit]);
  // A picked row changes the page beside the list: move screen-reader focus to the new page's
  // heading so the change is announced. Not on first draw, and not when the page only widens.
  const heading = useRef<TextRef>(null);
  useEffect(() => {
    if (picked !== null) {
      focusScreenReader(heading.current);
    }
  }, [picked]);
  const list = (
    <Card variant="glass" padding="sm" testID="settings-pages">
      {pages.map((page) => {
        const inPane = split && isPaneKey(page.key);
        return (
          <ListRow
            key={page.key}
            label={page.label}
            testID={page.testID}
            accessibilityRole={inPane ? "button" : "link"}
            selected={inPane ? page.key === shown : undefined}
            onPress={() => (isPaneKey(page.key) && split ? onPick(page.key) : onOpen(page.key))}
          />
        );
      })}
    </Card>
  );
  if (!split) {
    return <View style={styles.page}>{list}</View>;
  }
  const label = SETTINGS_PAGES.find((page) => page.key === shown)?.label ?? "";
  return (
    <ListDetailLayout
      list={list}
      detail={
        <View key={shown} style={styles.pane} testID={`settings-pane-${shown}`}>
          <Text
            ref={heading}
            accessibilityRole="header"
            textStyle="heading.md"
            style={styles.paneTitle}
          >
            {label}
          </Text>
          {pane?.(shown)}
        </View>
      }
      testID="settings-list-detail"
    />
  );
}
