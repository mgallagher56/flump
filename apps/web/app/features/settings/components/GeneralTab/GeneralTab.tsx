import { openSettingsSwitches } from "@flump/api-contract";
import type { CheckInRemindersResponse } from "@flump/api-contract";
import { netWorthBasisFromProfile } from "@flump/finance-engine";
import type { NetWorthChoicesAvailable } from "@flump/finance-engine";
import type { FC } from "react";
import { useFetcher } from "react-router";
import { CHECK_IN_REMINDERS_INTENT } from "~/features/settings/checkInReminders";
import type { CheckInRemindersActionData } from "~/features/settings/checkInReminders";
import { CheckInDaySetting } from "~/features/settings/components/CheckInDaySetting/CheckInDaySetting";
import { CheckInReminderSetting } from "~/features/settings/components/CheckInReminderSetting/CheckInReminderSetting";
import { MotionSetting } from "~/features/settings/components/MotionSetting/MotionSetting";
import { NetWorthChoices } from "~/features/settings/components/NetWorthChoices/NetWorthChoices";
import { PhoneTabsSetting } from "~/features/settings/components/PhoneTabsSetting/PhoneTabsSetting";
import { QuickActionsSetting } from "~/features/settings/components/QuickActionsSetting/QuickActionsSetting";
import { SectionsYouUse } from "~/features/settings/components/SectionsYouUse/SectionsYouUse";
import { tabGrid } from "~/features/settings/settings.styles";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUserProfile } from "~/hooks/useUserProfile";
import type { UserProfile } from "~/hooks/useUserProfile";
import { isFeatureOn } from "~/utils/rollout";
import { generalStack } from "./GeneralTab.styles";

export interface GeneralTabProps {
  /** The current profile (the loader copy until the shared atom is seeded). */
  profile: UserProfile;
  /**
   * Which net worth choices apply to the user's accounts. Undefined or null when the accounts
   * could not be read: every choice is then offered, as unknown is not "no".
   */
  netWorthChoices?: NetWorthChoicesAvailable | null;
  /**
   * The reminder email switch's state from the server. The switch shows only when `available`;
   * null or undefined (unread, or an older backend) shows none.
   */
  checkInReminders?: CheckInRemindersResponse | null;
}

/**
 * Settings' General tab: how the app behaves for you. Sections you use, what counts in your net
 * worth, the monthly check-in day, Motion, then the two that matter only on a phone: phone tabs and
 * quick actions. Every change saves straight away.
 */
export const GeneralTab: FC<GeneralTabProps> = ({ profile, netWorthChoices, checkInReminders }) => {
  const { updateProfile } = useUserProfile();
  const features = useRolloutFeatures();
  const sectionSwitches = openSettingsSwitches(features, profile.country);
  const basis = netWorthBasisFromProfile(profile);

  return (
    <div className={generalStack()} id="settings-general-tab" data-testid="settings-general-tab">
      <div className={tabGrid()}>
        {/* Each switch shows while its area is open (rollout flags); none open, no section. */}
        {sectionSwitches.length > 0 && (
          <SectionsYouUse
            profile={profile}
            switches={sectionSwitches}
            onSave={(update) => updateProfile(update)}
          />
        )}

        <NetWorthChoices
          countProperty={basis.countProperty}
          countStudentLoan={basis.countStudentLoan}
          countPension={basis.countPension}
          showProperty={netWorthChoices?.property ?? true}
          showStudentLoan={netWorthChoices?.studentLoan ?? true}
          showPension={netWorthChoices?.pension ?? true}
          onSave={(update) => updateProfile(update)}
        />

        {isFeatureOn(features, "checkIn") && (
          <CheckInDaySetting
            checkInDay={profile.checkInDay ?? null}
            onSave={(update) => updateProfile(update)}
            reminder={
              checkInReminders?.available ? (
                <CheckInReminderControl optedIn={checkInReminders.optedIn} />
              ) : null
            }
          />
        )}
        <MotionSetting />
      </div>
      {/* PHONE TABS: which pages the phone bar shows between Home and More, last: they matter only on a phone. */}
      <PhoneTabsSetting
        enabledPages={profile.enabledPages || []}
        phoneTabs={profile.phoneTabs ?? null}
        onSave={(update) => updateProfile(update)}
      />
      {/* QUICK ACTIONS: what the phone plus button's menu offers, beside Phone tabs. */}
      <QuickActionsSetting
        enabledPages={profile.enabledPages || []}
        quickActions={profile.quickActions ?? null}
        onSave={(update) => updateProfile(update)}
      />
    </div>
  );
};

/**
 * The reminder switch wired to the settings route action. Shows the change at once while it saves;
 * when the save fails it shows the saved state again (the loader's) with the error.
 */
const CheckInReminderControl: FC<{ optedIn: boolean }> = ({ optedIn }) => {
  const fetcher = useFetcher<CheckInRemindersActionData>();
  const pendingValue = fetcher.formData?.get("optedIn");
  const shown = typeof pendingValue === "string" ? pendingValue === "true" : optedIn;
  return (
    <CheckInReminderSetting
      optedIn={shown}
      pending={fetcher.state !== "idle"}
      failed={fetcher.state === "idle" && fetcher.data !== undefined && !fetcher.data.ok}
      onToggle={(next) => {
        void fetcher.submit(
          { intent: CHECK_IN_REMINDERS_INTENT, optedIn: String(next) },
          { method: "post" },
        );
      }}
    />
  );
};
