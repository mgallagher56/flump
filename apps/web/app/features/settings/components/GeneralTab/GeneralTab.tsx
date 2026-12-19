import { netWorthBasisFromProfile } from "@flump/finance-engine";
import type { NetWorthChoicesAvailable } from "@flump/finance-engine";
import type { FC } from "react";
import { CheckInDaySetting } from "~/features/settings/components/CheckInDaySetting/CheckInDaySetting";
import { MotionSetting } from "~/features/settings/components/MotionSetting/MotionSetting";
import { NetWorthChoices } from "~/features/settings/components/NetWorthChoices/NetWorthChoices";
import { PhoneTabsSetting } from "~/features/settings/components/PhoneTabsSetting/PhoneTabsSetting";
import { QuickActionsSetting } from "~/features/settings/components/QuickActionsSetting/QuickActionsSetting";
import { SectionsYouUse } from "~/features/settings/components/SectionsYouUse/SectionsYouUse";
import { tabGrid } from "~/features/settings/settings.styles";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUserProfile } from "~/hooks/useUserProfile";
import type { UserProfile } from "~/hooks/useUserProfile";
import { isFeatureOn, openSectionSwitches } from "~/utils/rollout";
import { generalStack } from "./GeneralTab.styles";

export interface GeneralTabProps {
  /** The current profile (the loader copy until the shared atom is seeded). */
  profile: UserProfile;
  /**
   * Which net worth choices apply to the user's accounts. Undefined or null when the accounts
   * could not be read: both choices are then offered, as unknown is not "no".
   */
  netWorthChoices?: NetWorthChoicesAvailable | null;
}

/**
 * Settings' General tab: how the app behaves for you. Phone tabs, quick actions, sections you use,
 * what counts in your net worth, the monthly check-in day and Motion. Every change saves straight
 * away.
 */
export const GeneralTab: FC<GeneralTabProps> = ({ profile, netWorthChoices }) => {
  const { updateProfile } = useUserProfile();
  const features = useRolloutFeatures();
  const sectionSwitches = openSectionSwitches(features);
  const basis = netWorthBasisFromProfile(profile);

  return (
    <div className={generalStack()} id="settings-general-tab" data-testid="settings-general-tab">
      {/* PHONE TABS: which pages the phone bar shows between Home and More, first in General. */}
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
          />
        )}
      </div>
      <MotionSetting />
    </div>
  );
};
