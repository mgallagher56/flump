import { NEWS_EMAIL_CONSENT } from "@flump/api-contract";
import type {
  AdvertReportResponse,
  CheckInRemindersResponse,
  NewsEmailsResponse,
} from "@flump/api-contract";
import { netWorthBasisFromProfile } from "@flump/finance-engine";
import type { NetWorthChoicesAvailable } from "@flump/finance-engine";
import type { FC } from "react";
import { useFetcher } from "react-router";
import { appColoursOpen, shownAppColour } from "~/features/app-colours/appColour";
import { CHECK_IN_REMINDERS_INTENT } from "~/features/settings/checkInReminders";
import type { CheckInRemindersActionData } from "~/features/settings/checkInReminders";
import { AdminSections } from "~/features/settings/components/AdminSections/AdminSections";
import { AppColourSetting } from "~/features/settings/components/AppColourSetting/AppColourSetting";
import { CheckInDaySetting } from "~/features/settings/components/CheckInDaySetting/CheckInDaySetting";
import { CheckInReminderSetting } from "~/features/settings/components/CheckInReminderSetting/CheckInReminderSetting";
import { MotionSetting } from "~/features/settings/components/MotionSetting/MotionSetting";
import { NetWorthChoices } from "~/features/settings/components/NetWorthChoices/NetWorthChoices";
import { NewsEmailSetting } from "~/features/settings/components/NewsEmailSetting/NewsEmailSetting";
import { PhoneTabsSetting } from "~/features/settings/components/PhoneTabsSetting/PhoneTabsSetting";
import { QuickActionsSetting } from "~/features/settings/components/QuickActionsSetting/QuickActionsSetting";
import { ViewSetting } from "~/features/settings/components/ViewSetting/ViewSetting";
import { NEWS_EMAILS_INTENT } from "~/features/settings/newsEmails";
import type { NewsEmailsActionData } from "~/features/settings/newsEmails";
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
  /**
   * News and offers by email from the server. The switch shows when the person can join, or already
   * gets them; null or undefined (unread, or an older backend) shows none.
   */
  newsEmails?: NewsEmailsResponse | null;
  /** Whether Settings may speak of Flump Plus: not when the phone app opens it. */
  plusShown?: boolean;
  /** True for a beta admin: the tab ends with the sections only an admin sees. */
  isBetaAdmin?: boolean;
  advertReport?: AdvertReportResponse["adverts"] | null;
}

/**
 * Settings' General tab: how the app behaves for you. What counts in your net worth, the monthly
 * check-in day, news by email, Motion, then the two that matter only on a phone: phone tabs and
 * quick actions, and for a beta admin what only they see. Every change saves straight away.
 */
export const GeneralTab: FC<GeneralTabProps> = ({
  profile,
  netWorthChoices,
  checkInReminders,
  newsEmails,
  plusShown = false,
  isBetaAdmin = false,
  advertReport,
}) => {
  const { updateProfile } = useUserProfile();
  const features = useRolloutFeatures();
  const basis = netWorthBasisFromProfile(profile);

  return (
    <div className={generalStack()} id="settings-general-tab" data-testid="settings-general-tab">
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
      {newsEmails && (newsEmails.available || newsEmails.subscribed) ? (
        <NewsEmailControl subscribed={newsEmails.subscribed} />
      ) : null}
      {features?.includes("clearView") ? (
        <ViewSetting
          clearView={profile.clearView === true}
          onSave={(update) => updateProfile(update)}
        />
      ) : null}
      {plusShown && appColoursOpen(features) ? (
        <AppColourSetting
          colour={shownAppColour(profile)}
          hasPlus={profile.plusLook === true}
          onSave={(update) => updateProfile(update)}
        />
      ) : null}
      <MotionSetting />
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
      {isBetaAdmin ? <AdminSections {...(advertReport !== undefined && { advertReport })} /> : null}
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

/** The news switch wired to the settings route action, as CheckInReminderControl. */
const NewsEmailControl: FC<{ subscribed: boolean }> = ({ subscribed }) => {
  const fetcher = useFetcher<NewsEmailsActionData>();
  const pendingValue = fetcher.formData?.get("subscribed");
  const shown = typeof pendingValue === "string" ? pendingValue === "true" : subscribed;
  const answer = fetcher.state === "idle" ? fetcher.data : undefined;
  return (
    <NewsEmailSetting
      subscribed={shown}
      pending={fetcher.state !== "idle"}
      failure={answer?.ok === false ? answer.reason : null}
      onToggle={(next) => {
        void fetcher.submit(
          {
            intent: NEWS_EMAILS_INTENT,
            subscribed: String(next),
            consentVersion: NEWS_EMAIL_CONSENT.version,
          },
          { method: "post" },
        );
      }}
    />
  );
};
