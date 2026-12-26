import { NEWS_EMAIL_CONSENT, resolveAppColour } from "@flump/api-contract";
import { APP_COLOUR } from "@flump/copy/appColours";
import { VIEW_CHOICE } from "@flump/copy/clearView";
import { DATE_REMINDERS } from "@flump/copy/dateReminders";
import {
  CHECK_IN_REMINDER,
  checkInDayLabel,
  NEWS_EMAILS,
  PHONE_TABS,
  PROFILE,
  QUICK_ACTIONS,
  SAVE,
} from "@flump/copy/settings";
import { CHECK_IN_DAYS, getUkCalendarDate } from "@flump/finance-engine/check-in";
import { DATE_REMINDER_DEFAULT_LEAD } from "@flump/finance-engine/date-reminders";
import type {
  DateReminderKind,
  DateReminderLead,
  ReminderAccount,
} from "@flump/finance-engine/date-reminders";
import { netWorthChoicesAvailable } from "@flump/finance-engine/net-worth";
import type { NetWorthChoicesAvailable } from "@flump/finance-engine/net-worth";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { Linking } from "react-native";
import type { ScrollViewInstance } from "react-native";
import { useCheckInReminder, useDateReminders } from "../../auth/SessionProvider";
import { AppColourSetting } from "../../components/AppColourSetting/AppColourSetting";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { CheckInEmailReminder } from "../../components/CheckInEmailReminder/CheckInEmailReminder";
import { DateReminderRow } from "../../components/DateReminderRow/DateReminderRow";
import { FormField } from "../../components/FormField/FormField";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import {
  NetWorthSwitches,
  netWorthChoicesOffered,
} from "../../components/NetWorthSwitches/NetWorthSwitches";
import { OptionList } from "../../components/OptionList/OptionList";
import { PhoneTabsSetting } from "../../components/PhoneTabsSetting/PhoneTabsSetting";
import { QuickActionsSetting } from "../../components/QuickActionsSetting/QuickActionsSetting";
import { SaveFailure } from "../../components/SaveFailure/SaveFailure";
import { Screen } from "../../components/Screen/Screen";
import { SelectField } from "../../components/SelectField/SelectField";
import { Switch } from "../../components/Switch/Switch";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useBusiness } from "../../data/business";
import { useAccounts } from "../../data/checkIn";
import { useCheckInReminders, useSetCheckInReminders } from "../../data/checkInReminders";
import { isFeatureOn, useFeatures } from "../../data/features";
import type { RolloutFeatures } from "../../data/features";
import { useNewsEmails, useSetNewsEmails } from "../../data/newsEmails";
import { isEmailUnverified } from "../../data/problems";
import { profileEmploymentType } from "../../data/profile";
import type { AppProfile } from "../../data/profile";
import type { CheckInReminder, CheckInReminderState } from "../../device/checkInReminder";
import type { DateReminders } from "../../device/dateReminders";
import { useToday } from "../../device/useToday";
import { readsBusiness, reminderKinds } from "../../features/reminders/reminderDates";
import { useDateRemindersState } from "../../features/reminders/useDateReminderSync";
import { useProfileSaves } from "../../features/settings/useProfileSaves";
import type { ProfileSaves } from "../../features/settings/useProfileSaves";
import { ProfileGate } from "../ProfileGate/ProfileGate";

const EDGES = ["right", "bottom", "left"] as const;

/** A group the page can open at. */
type PreferencesFocus = "netWorth" | "quickActions";

export interface SettingsPreferencesProps {
  /** Restored without reaching Flump: the page says so and sends nothing. */
  offline: boolean;
  onRetry: () => void;
  onSignOut: () => void;
  /** The website, for the terms screen. */
  marketingOrigin: string;
  /**
   * Opens at the net worth choices (Home's and Accounts' "Change what counts") or at the quick
   * actions picker (the plus menu's "Choose quick actions").
   */
  focus?: PreferencesFocus;
  /** Opens "Your plan", for somebody without Flump Plus. */
  onOpenPlus: () => void;
  /** Device check-in reminder controller; defaults to the session's reminder. */
  reminder?: CheckInReminder;
  /** Date reminders controller; defaults to the session's. */
  dateReminders?: DateReminders;
  now?: () => Date;
}

const systemNow = () => new Date();

const noReminderSubscribe = () => () => undefined;
const INITIAL_REMINDER_STATE: CheckInReminderState = {
  ready: false,
  enabled: false,
  permissionDenied: false,
};
const defaultReminderState = () => INITIAL_REMINDER_STATE;

const DAY_OPTIONS = CHECK_IN_DAYS.map((day) => ({
  value: String(day),
  label: checkInDayLabel(day),
}));

/**
 * Settings, Preferences: how Flump behaves (what counts in your net worth and check-in day,
 * saved to your account; the check-in reminder, kept on this phone only). Moved from Profile so Profile holds who you are and
 * Settings holds how Flump behaves.
 */
export function SettingsPreferences({
  offline,
  onRetry,
  onSignOut,
  marketingOrigin,
  focus,
  onOpenPlus,
  reminder,
  dateReminders,
  now = systemNow,
}: SettingsPreferencesProps) {
  const accounts = useAccounts({ enabled: !offline });
  // Unknown is not "no": with the accounts unread, both choices are offered (web's rule).
  const choices = accounts.data ? netWorthChoicesAvailable(accounts.data) : null;
  return (
    <ProfileGate
      offline={offline}
      onRetry={onRetry}
      onSignOut={onSignOut}
      marketingOrigin={marketingOrigin}
      testID="settings-preferences"
    >
      {(profile) => (
        <PreferencesForm
          profile={profile}
          choices={choices}
          accounts={accounts.data}
          focus={focus}
          onOpenPlus={onOpenPlus}
          offline={offline}
          reminder={reminder}
          dateReminders={dateReminders}
          now={now}
        />
      )}
    </ProfileGate>
  );
}

function PreferencesForm({
  profile,
  choices,
  accounts,
  focus,
  onOpenPlus,
  offline,
  reminder,
  dateReminders,
  now,
}: {
  profile: AppProfile;
  choices: NetWorthChoicesAvailable | null;
  accounts: ReadonlyArray<ReminderAccount> | undefined;
  focus?: PreferencesFocus;
  onOpenPlus: () => void;
  offline: boolean;
  reminder?: CheckInReminder;
  dateReminders?: DateReminders;
  now: () => Date;
}) {
  const online = useProfileSaves();
  // The rollout flags: settings for an area not open yet are left out, as on web.
  const features = useFeatures({ enabled: !offline });
  const saves: ProfileSaves = offline
    ? { ...online, offline: true, save: async () => false }
    : online;
  const scroll = useRef<ScrollViewInstance>(null);
  const scrolled = useRef(false);
  // Scrolls once to the group asked for, when it is laid out.
  const openAt = (group: PreferencesFocus) => (y: number) => {
    if (focus !== group || scrolled.current) {
      return;
    }
    scrolled.current = true;
    scroll.current?.scrollTo({ y, animated: false });
  };
  return (
    <Screen
      edges={EDGES}
      scrollRef={scroll}
      testID="settings-preferences"
      overlay={
        saves.toast ? (
          <Toast
            key={saves.toast.count}
            message={saves.toast.message}
            placement="overlay"
            onGone={saves.clearToast}
            testID="settings-saved"
          />
        ) : null
      }
    >
      {offline ? (
        <InlineAlert
          tone="info"
          message={SAVE_NEEDS_CONNECTION}
          testID="settings-preferences-offline"
        />
      ) : null}
      {features?.includes("clearView") ? <ViewChoice profile={profile} saves={saves} /> : null}
      {features?.includes("appColours") && features.includes("plus") ? (
        <Colour profile={profile} saves={saves} onOpenPlus={onOpenPlus} />
      ) : null}
      <PhoneTabs profile={profile} saves={saves} features={features} />
      <QuickActions
        profile={profile}
        saves={saves}
        features={features}
        onLayoutY={openAt("quickActions")}
      />
      <NetWorthChoices
        profile={profile}
        choices={choices}
        saves={saves}
        onLayoutY={openAt("netWorth")}
      />
      {isFeatureOn(features, "checkIn") ? (
        <CheckInDay profile={profile} saves={saves} reminder={reminder} />
      ) : null}
      <DateReminderChoices
        profile={profile}
        accounts={accounts}
        features={features}
        offline={offline}
        reminders={dateReminders}
        now={now}
      />
      <NewsEmails offline={offline} />
    </Screen>
  );
}

function Group({
  title,
  description,
  error,
  testID,
  onLayoutY,
  children,
}: {
  title: string;
  description?: string;
  error?: string;
  testID: string;
  onLayoutY?: (y: number) => void;
  children: ReactNode;
}) {
  return (
    <Card testID={testID} onLayout={(e) => onLayoutY?.(e.nativeEvent.layout.y)}>
      <Text accessibilityRole="header" textStyle="heading.sm">
        {title}
      </Text>
      {description ? (
        <Text textStyle="body.sm" color="secondary">
          {description}
        </Text>
      ) : null}
      {children}
      <SaveFailure message={error} testID={`${testID}-error`} />
    </Card>
  );
}

const VIEW_OPTIONS = [
  { value: "full", label: VIEW_CHOICE.full, description: VIEW_CHOICE.fullHint },
  { value: "clear", label: VIEW_CHOICE.clear, description: VIEW_CHOICE.clearHint },
] as const;

/**
 * Web's "How Flump looks": Full view, or Clear view in place of Home. Shown only while the area is
 * known to be open, as Home asks (`showsClearView`).
 */
function ViewChoice({ profile, saves }: { profile: AppProfile; saves: ProfileSaves }) {
  const clearView = saves.pending.clearView ?? profile.clearView ?? false;
  return (
    <Group
      title={VIEW_CHOICE.title}
      description={VIEW_CHOICE.note}
      error={saves.errors.view}
      testID="settings-view"
    >
      <OptionList
        label={VIEW_CHOICE.legend}
        options={VIEW_OPTIONS}
        value={clearView ? "clear" : "full"}
        variant="segmented"
        busy={saves.busy.has("view")}
        disabled={saves.offline}
        testID="settings-view-choice"
        onChange={(next) => void saves.save("view", { clearView: next === "clear" })}
      />
    </Group>
  );
}

/** Web's "Colour": shown only while it and Plus are known to be open. Never saved offline. */
function Colour({
  profile,
  saves,
  onOpenPlus,
}: {
  profile: AppProfile;
  saves: ProfileSaves;
  onOpenPlus: () => void;
}) {
  const hasPlus = profile.plusLook === true;
  const saved = hasPlus ? profile.appColour : null;
  const shown = saves.pending.appColour === undefined ? saved : saves.pending.appColour;
  return (
    <Group title={APP_COLOUR.title} error={saves.errors.colour} testID="settings-colour">
      <AppColourSetting
        colour={resolveAppColour(shown)}
        hasPlus={hasPlus}
        busy={saves.busy.has("colour")}
        disabled={saves.offline}
        // The server checks Plus as it saves, so it never waits on the phone to be sent later.
        onChange={(next) =>
          void saves.save("colour", { appColour: next }, undefined, { online: true })
        }
        onOpenPlus={onOpenPlus}
      />
    </Group>
  );
}

/** Web's "Phone tabs": the three middle tabs of the phone bottom bar, saved straight away. */
function PhoneTabs({
  profile,
  saves,
  features,
}: {
  profile: AppProfile;
  saves: ProfileSaves;
  features: RolloutFeatures;
}) {
  const shown =
    saves.pending.phoneTabs !== undefined ? saves.pending.phoneTabs : (profile.phoneTabs ?? null);
  const enabledPages = saves.pending.enabledPages ?? profile.enabledPages;
  return (
    <Group
      title={PHONE_TABS.title}
      description={PHONE_TABS.description}
      error={saves.errors.phoneTabs}
      testID="settings-phone-tabs"
    >
      <PhoneTabsSetting
        phoneTabs={shown}
        enabledPages={enabledPages}
        selfEmployed={profileEmploymentType(profile) === "self-employed"}
        features={features}
        country={profile.country}
        busy={saves.busy.has("phoneTabs")}
        disabled={saves.offline}
        onChange={(next) => void saves.save("phoneTabs", { phoneTabs: next })}
      />
    </Group>
  );
}

/**
 * Web's "Quick actions": the plus menu's own picks, up to four in order, saved straight away.
 * Offline it shows the cached pick, disabled, as Phone tabs does.
 */
function QuickActions({
  profile,
  saves,
  features,
  onLayoutY,
}: {
  profile: AppProfile;
  saves: ProfileSaves;
  features: RolloutFeatures;
  onLayoutY: (y: number) => void;
}) {
  const shown =
    saves.pending.quickActions !== undefined
      ? saves.pending.quickActions
      : (profile.quickActions ?? null);
  const enabledPages = saves.pending.enabledPages ?? profile.enabledPages;
  return (
    <Group
      title={QUICK_ACTIONS.title}
      description={QUICK_ACTIONS.description}
      error={saves.errors.quickActions}
      testID="settings-quick-actions"
      onLayoutY={onLayoutY}
    >
      <QuickActionsSetting
        quickActions={shown}
        enabledPages={enabledPages}
        selfEmployed={profileEmploymentType(profile) === "self-employed"}
        features={features}
        country={profile.country}
        busy={saves.busy.has("quickActions")}
        disabled={saves.offline}
        onChange={(next) => void saves.save("quickActions", { quickActions: next })}
      />
    </Group>
  );
}

/**
 * Web's two net worth choices, shown only for the accounts they change (both when unknown). Hiding
 * a switch never changes the saved choice.
 */
function NetWorthChoices({
  profile,
  choices,
  saves,
  onLayoutY,
}: {
  profile: AppProfile;
  choices: NetWorthChoicesAvailable | null;
  saves: ProfileSaves;
  onLayoutY: (y: number) => void;
}) {
  if (!netWorthChoicesOffered(choices)) {
    return null;
  }
  return (
    <Group
      title={PROFILE.netWorthTitle}
      description={PROFILE.netWorthHelper}
      error={saves.errors.netWorth}
      testID="settings-net-worth"
      onLayoutY={onLayoutY}
    >
      <NetWorthSwitches profile={profile} choices={choices} saves={saves} />
    </Group>
  );
}

function CheckInDay({
  profile,
  saves,
  reminder,
}: {
  profile: AppProfile;
  saves: ProfileSaves;
  reminder?: CheckInReminder;
}) {
  // No day chosen reads as the 1st, as web's.
  const day = saves.pending.checkInDay ?? profile.checkInDay ?? 1;
  const fallbackReminder = useCheckInReminder();
  const activeReminder = reminder ?? fallbackReminder;
  const [reminderBusy, setReminderBusy] = useState(false);
  const reminderState = useSyncExternalStore(
    activeReminder ? activeReminder.subscribe : noReminderSubscribe,
    activeReminder ? activeReminder.getState : defaultReminderState,
  );
  useEffect(() => {
    if (activeReminder && !reminderState.ready) {
      void activeReminder.start();
    }
  }, [activeReminder, reminderState.ready]);

  const changeDay = async (value: string) => {
    const nextDay = Number(value);
    const saved = await saves.save("checkIn", { checkInDay: nextDay });
    if (saved && activeReminder?.getState().enabled) {
      await activeReminder.reschedule(nextDay);
    }
  };

  const toggleReminder = async (next: boolean) => {
    if (!activeReminder || reminderBusy) {
      return;
    }
    setReminderBusy(true);
    try {
      if (next) {
        await activeReminder.enable(day);
      } else {
        await activeReminder.disable();
      }
    } finally {
      setReminderBusy(false);
    }
  };

  return (
    <Group title={PROFILE.checkInTitle} error={saves.errors.checkIn} testID="settings-check-in">
      {/* One row that opens the 31 days in a sheet, so the reminder switch sits just below it. */}
      <FormField label={PROFILE.checkInDay} hint={PROFILE.checkInDayHint}>
        <SelectField
          label={PROFILE.checkInDay}
          options={DAY_OPTIONS}
          value={String(day)}
          busy={saves.busy.has("checkIn")}
          editable={!saves.offline}
          testID="settings-check-in-day"
          onChange={(value) => void changeDay(value)}
        />
      </FormField>
      {/* An older build without the notification modules cannot remind, so offers no switch. */}
      {activeReminder?.available ? (
        <>
          <Switch
            label={CHECK_IN_REMINDER.label}
            hint={CHECK_IN_REMINDER.hint}
            value={reminderState.enabled}
            busy={reminderBusy}
            testID="settings-check-in-reminder"
            onValueChange={(next) => void toggleReminder(next)}
          />
          {reminderState.permissionDenied ? (
            <NotificationsOff testID="settings-check-in-reminder" />
          ) : null}
        </>
      ) : null}
      <EmailReminder offline={saves.offline === true} />
    </Group>
  );
}

/** The phone refused notifications: says so, with the way to its settings. */
function NotificationsOff({ testID }: { testID: string }) {
  return (
    <>
      <Text
        textStyle="body.sm"
        color="secondary"
        accessibilityLiveRegion="polite"
        testID={`${testID}-denied`}
      >
        {CHECK_IN_REMINDER.permissionDenied}
      </Text>
      <Button
        label={CHECK_IN_REMINDER.openPhoneSettings}
        variant="outline"
        testID={`${testID}-open-settings`}
        onPress={() => void Linking.openSettings().catch(() => undefined)}
      />
    </>
  );
}

/**
 * Reminders before dates the person has saved (feature plan F2), kept on this phone only, so they
 * work offline too. Phone only. Shown only while the area is known to be open, for the kinds this
 * person has. `useDateReminderSync` does the scheduling.
 */
function DateReminderChoices({
  profile,
  accounts,
  features,
  offline,
  reminders: givenReminders,
  now,
}: {
  profile: AppProfile;
  accounts: ReadonlyArray<ReminderAccount> | undefined;
  features: RolloutFeatures;
  offline: boolean;
  reminders?: DateReminders;
  now: () => Date;
}) {
  const sessionReminders = useDateReminders();
  const reminders = givenReminders ?? sessionReminders;
  const state = useDateRemindersState(reminders);
  const today = useToday(now);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const facts = { enabledPages: profile.enabledPages, country: profile.country };
  const business = useBusiness({
    enabled: !offline && features !== null && readsBusiness({ ...facts, features }),
  }).data;
  useEffect(() => {
    if (reminders && !state.ready) {
      void reminders.start().catch(() => undefined);
    }
  }, [reminders, state.ready]);
  // Until the saved choices are read, a switch would show off while its reminders may still come.
  if (!reminders?.available || !state.ready || !accounts || !features) {
    return null;
  }
  const known = reminderKinds({
    ...facts,
    accounts,
    features,
    businessDates: business?.business ? business.dates : null,
    today: getUkCalendarDate(today),
  });
  const unread =
    business === undefined &&
    state.choices.business !== undefined &&
    readsBusiness({ ...facts, features });
  const kinds = [...known, ...(unread ? [{ kind: "business", dates: null } as const] : [])];
  if (kinds.length === 0) {
    return null;
  }
  const change = async (kind: DateReminderKind, lead: DateReminderLead | null) => {
    if (busy) {
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      await (lead ? reminders.turnOn(kind, lead) : reminders.turnOff(kind));
    } catch {
      // The phone's own notification calls failed: the choice is as it was.
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Group
      title={DATE_REMINDERS.title}
      description={DATE_REMINDERS.description}
      error={failed ? SAVE.failed : undefined}
      testID="settings-date-reminders"
    >
      {kinds.map(({ kind, dates }) => (
        <DateReminderRow
          key={kind}
          kind={kind}
          lead={state.choices[kind] ?? null}
          dates={dates}
          now={now()}
          busy={busy}
          onToggle={(on) => void change(kind, on ? DATE_REMINDER_DEFAULT_LEAD : null)}
          onLead={(lead) => void change(kind, lead)}
        />
      ))}
      {state.permissionDenied ? <NotificationsOff testID="settings-date-reminders" /> : null}
    </Group>
  );
}

/**
 * The check-in reminder email (E30 PR3), web's switch under the check-in day. Read online only, and
 * shown only while Flump can send them (`available`): a failed read or sending off shows nothing.
 */
function EmailReminder({ offline }: { offline: boolean }) {
  const reminders = useCheckInReminders(!offline);
  const change = useSetCheckInReminders();
  if (!reminders.data?.available) {
    return null;
  }
  return (
    <CheckInEmailReminder
      value={reminders.data.optedIn}
      busy={change.isPending}
      disabled={offline}
      failed={change.isError}
      onChange={(next) => {
        if (!change.isPending) {
          change.mutate(next);
        }
      }}
    />
  );
}

/**
 * News and offers by email, web's switch: off until turned on, in the consent wording, and always
 * there to turn off for someone who gets them. Read online only: a failed read shows nothing.
 */
function NewsEmails({ offline }: { offline: boolean }) {
  const news = useNewsEmails(!offline);
  const change = useSetNewsEmails();
  if (!news.data || !(news.data.available || news.data.subscribed)) {
    return null;
  }
  return (
    <Group
      title={NEWS_EMAILS.title}
      error={
        change.isError
          ? isEmailUnverified(change.error)
            ? NEWS_EMAILS.unverified
            : SAVE.failed
          : undefined
      }
      testID="settings-news-emails"
    >
      <Switch
        label={NEWS_EMAIL_CONSENT.label}
        hint={NEWS_EMAIL_CONSENT.hint}
        value={news.data.subscribed}
        busy={change.isPending}
        disabled={offline}
        testID="settings-news-emails-switch"
        onValueChange={(next) => {
          if (!change.isPending) {
            change.mutate(next);
          }
        }}
      />
    </Group>
  );
}
