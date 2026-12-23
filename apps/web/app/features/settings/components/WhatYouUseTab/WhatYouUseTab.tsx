import {
  isPageEnabled,
  NEW_SWITCH_KEYS,
  openSwitchGroups,
  sectionSwitchUpdate,
} from "@flump/api-contract";
import type { FeatureSwitchKey } from "@flump/api-contract";
import { nowOffNote, SAVE, WHAT_YOU_USE } from "@flump/copy/settings";
import { Card, useOptionalToast } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { sectionLead, statusText } from "~/components/structure/sectionLayout.styles";
import { SectionSwitchList } from "~/features/intro/components/SectionSwitchList/SectionSwitchList";
import type { UserProfile, UserProfileUpdate } from "~/hooks/useUserProfile";
import type { RolloutFeatures } from "~/utils/rollout";
import { alwaysLine, groupGrid, groupTitle, tabRoot } from "./WhatYouUseTab.styles";

export interface WhatYouUseTabProps {
  /** The saved profile: its page and dashboard lists and Partner mode decide which switches are on. */
  profile: Pick<UserProfile, "enabledPages" | "dashboardWidgets" | "partnerMode" | "country">;
  /** The areas open to the person: a switch whose area is not open is left out. */
  features: RolloutFeatures;
  /** Saves a profile change (`useUserProfile().updateProfile`). */
  onSave: (update: UserProfileUpdate) => Promise<void>;
}

/**
 * What you use (Settings): every feature a person can switch on and off, in three groups (Marc, 22
 * Dec 2026). Each saves straight away, like every other setting, with a short "Saved" toast; a
 * failed save says so on the switch's card. One just turned off says what happens to what the
 * person has added. Switching one never turns another off: nothing stored stands for the default set.
 */
export const WhatYouUseTab: FC<WhatYouUseTabProps> = ({ profile, features, onSave }) => {
  const toast = useOptionalToast()?.toast;
  const [pending, setPending] = useState<{ key: FeatureSwitchKey; on: boolean } | null>(null);
  const [failed, setFailed] = useState<FeatureSwitchKey | null>(null);
  const [turnedOff, setTurnedOff] = useState<FeatureSwitchKey | null>(null);

  // The switch being saved shows its new value at once; a failed save puts the saved one back.
  const isOn = (key: FeatureSwitchKey) => {
    if (pending?.key === key) {
      return pending.on;
    }
    return key === "partner"
      ? profile.partnerMode === true
      : isPageEnabled(profile.enabledPages, key);
  };

  const handleToggle = async (key: FeatureSwitchKey, on: boolean) => {
    setPending({ key, on });
    setFailed(null);
    setTurnedOff(null);
    try {
      await onSave(
        key === "partner" ? { partnerMode: on } : sectionSwitchUpdate(profile, { [key]: on }),
      );
      toast?.({ title: SAVE.saved, tone: "positive" });
      setTurnedOff(on ? null : key);
    } catch {
      setFailed(key);
    } finally {
      setPending(null);
    }
  };

  const noteFor = (key: FeatureSwitchKey) =>
    key === turnedOff && !isOn(key)
      ? nowOffNote(key, features?.includes("dateReminders") ? "web" : null)
      : undefined;

  return (
    <div className={tabRoot()} data-testid="settings-what-you-use-tab" id="settings-what-you-use">
      <p className={sectionLead()}>{WHAT_YOU_USE.lead}</p>
      <div className={groupGrid()}>
        {openSwitchGroups(features, profile.country).map(({ key: group, switches }) => (
          <section aria-labelledby={`what-you-use-${group}`} key={group}>
            <h2 className={groupTitle()} id={`what-you-use-${group}`}>
              {WHAT_YOU_USE.groups[group]}
            </h2>
            <Card grain="standard">
              <SectionSwitchList
                disabled={pending !== null}
                idPrefix="section-switch"
                isNew={(key) => NEW_SWITCH_KEYS.has(key)}
                isOn={isOn}
                noteFor={noteFor}
                switches={switches}
                onChange={(key, on) => void handleToggle(key, on)}
              />
              {failed !== null && switches.includes(failed) ? (
                <p
                  className={statusText({ tone: "danger" })}
                  data-testid="what-you-use-error"
                  id="what-you-use-error"
                  role="alert"
                >
                  {SAVE.sectionFailed[failed]}
                </p>
              ) : null}
            </Card>
          </section>
        ))}
      </div>
      <p className={alwaysLine()}>{WHAT_YOU_USE.always}</p>
    </div>
  );
};
