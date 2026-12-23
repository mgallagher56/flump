import {
  isPageEnabled,
  NEW_SWITCH_KEYS,
  openSwitchGroups,
  sectionSwitchUpdate,
} from "@flump/api-contract";
import type { FeatureSwitchKey } from "@flump/api-contract";
import { nowOffNote, SAVE, WHAT_YOU_USE } from "@flump/copy/settings";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { Card } from "../../components/Card/Card";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { Screen } from "../../components/Screen/Screen";
import { SectionSwitchList } from "../../components/SectionSwitchList/SectionSwitchList";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useFeatures } from "../../data/features";
import type { AppProfile } from "../../data/profile";
import { useAnnounceOnIos } from "../../device/announceOnIos";
import { useProfileSaves } from "../../features/settings/useProfileSaves";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { ProfileGate } from "../ProfileGate/ProfileGate";
import { createStyles } from "./WhatYouUse.styles";

const EDGES = ["right", "bottom", "left"] as const;

export interface WhatYouUseProps {
  /** Restored without reaching Flump: the page says so and sends nothing. */
  offline: boolean;
  onRetry: () => void;
  onSignOut: () => void;
  /** The website, for the terms screen. */
  marketingOrigin: string;
}

/** What you use: every feature a person can switch on and off (web's Settings tab of that name). */
export function WhatYouUse(props: WhatYouUseProps) {
  return (
    <ProfileGate {...props} testID="what-you-use">
      {(profile) => <Switches profile={profile} offline={props.offline} />}
    </ProfileGate>
  );
}

/**
 * The switches in their three groups. Each saves straight away; a failed save says so in its group,
 * and one just turned off says what happens to what the person has added. Switching one never turns
 * another off (`sectionSwitchUpdate`).
 */
function Switches({ profile, offline }: { profile: AppProfile; offline: boolean }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const saves = useProfileSaves();
  const features = useFeatures({ enabled: !offline });
  const [latest, setLatest] = useState<{ key: FeatureSwitchKey; off: boolean } | null>(null);
  const busy = saves.busy.has("sections");
  const pages = saves.pending.enabledPages ?? profile.enabledPages;
  const partner = saves.pending.partnerMode ?? profile.partnerMode;
  const isOn = (key: FeatureSwitchKey) =>
    key === "partner" ? partner === true : isPageEnabled(pages, key);
  const remindersOn = features?.includes("dateReminders") ? "phone" : null;

  const toggle = (key: FeatureSwitchKey, next: boolean) => {
    // One switch at a time, as web's list waits while a change saves.
    if (busy) {
      return;
    }
    setLatest({ key, off: !next });
    void saves.save(
      "sections",
      key === "partner" ? { partnerMode: next } : sectionSwitchUpdate(profile, { [key]: next }),
      SAVE.sectionFailed[key],
    );
  };

  const note =
    !busy && latest?.off && !isOn(latest.key) ? nowOffNote(latest.key, remindersOn) : undefined;
  // Android reads both from their live regions.
  useAnnounceOnIos(saves.errors.sections ?? note ?? null);

  return (
    <Screen
      edges={EDGES}
      testID="what-you-use"
      overlay={
        saves.toast ? (
          <Toast
            key={saves.toast.count}
            message={saves.toast.message}
            placement="overlay"
            testID="settings-saved"
          />
        ) : null
      }
    >
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID="what-you-use-offline" />
      ) : null}
      <Text color="secondary">{WHAT_YOU_USE.lead}</Text>
      {openSwitchGroups(features, profile.country).map(({ key: group, switches }) => (
        <View key={group} style={styles.group}>
          <Text accessibilityRole="header" textStyle="heading.sm">
            {WHAT_YOU_USE.groups[group]}
          </Text>
          <Card testID={`what-you-use-${group}`}>
            <SectionSwitchList
              switches={switches}
              isOn={isOn}
              isNew={(key) => NEW_SWITCH_KEYS.has(key)}
              noteFor={(key) => (latest?.key === key ? note : undefined)}
              onChange={toggle}
              busyKey={busy ? latest?.key : null}
              disabled={offline}
              testID="settings-section"
            />
            {saves.errors.sections && latest && switches.includes(latest.key) ? (
              <Text
                textStyle="body.sm"
                color="danger"
                accessibilityLiveRegion="polite"
                testID="what-you-use-error"
              >
                {saves.errors.sections}
              </Text>
            ) : null}
          </Card>
        </View>
      ))}
      <Text textStyle="body.sm" color="secondary">
        {WHAT_YOU_USE.always}
      </Text>
    </Screen>
  );
}
