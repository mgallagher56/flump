import { usesUkRules } from "@flump/api-contract";
import { EMAIL_CHANGE } from "@flump/copy/emailChange";
import { TAX_REGION_OPTIONS } from "@flump/copy/pay";
import { BIRTH_YEAR, PROFILE, PROFILE_BASICS, SECURITY, SETTINGS } from "@flump/copy/settings";
import {
  EARLIEST_BIRTH_YEAR,
  parseBirthYear,
  ukCalendarYear,
} from "@flump/finance-engine/birth-year";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Linking, View } from "react-native";
import type { ScrollViewInstance } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { DataList } from "../../components/DataList/DataList";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { FormField } from "../../components/FormField/FormField";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { ListRow } from "../../components/ListRow/ListRow";
import { formatWholePounds } from "../../components/Money/Money";
import { SaveFailure } from "../../components/SaveFailure/SaveFailure";
import { Screen } from "../../components/Screen/Screen";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { Text } from "../../components/Text/Text";
import { TextField } from "../../components/TextField/TextField";
import { Toast } from "../../components/Toast/Toast";
import { CHECK_IN } from "../../copy/checkIn";
import { OPEN_FLUMP_WEBSITE, websiteButtonName } from "../../copy/navigation";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useOutboxContext } from "../../data/OutboxProvider";
import { classifyApiError } from "../../data/problems";
import { parseProfileSummary, useAccountEmail, useProfile } from "../../data/profile";
import type { AppProfile } from "../../data/profile";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useNeedsSetup } from "../../features/intro/useNeedsSetup";
import { useShownOnline } from "../../features/offline/useShownOnline";
import { useProfileSaves } from "../../features/settings/useProfileSaves";
import type { ProfileSaves } from "../../features/settings/useProfileSaves";
import type { WebLink } from "../../navigation/shell";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { Offline } from "../Offline/Offline";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./SettingsProfile.styles";

const EDGES = ["right", "bottom", "left"] as const;

export interface SettingsProfileProps {
  /** Restored without reaching Flump: the page says so and sends nothing. */
  offline: boolean;
  onRetry: () => void;
  onSignOut: () => void;
  /** The website, for the terms screen. */
  marketingOrigin: string;
  /** Web's settings, where the profile picture is changed. */
  website: WebLink;
  /** Opens Pay's Edit pay details sheet for salary and tax region. */
  onEditPayDetails: () => void;
  /** Opens the page that changes the sign-in email. */
  onChangeEmail: () => void;
  /** Opens the Settings list. Left out in Settings' own detail pane, beside the list. */
  onOpenSettings?: () => void;
  /** Opens at the year of birth, scrolled to it once. */
  focus?: "birthYear";
}

/**
 * Profile: who you are and your money basics (name, sign-in email, pay, tax region, year of birth and partner
 * mode). Name and year of birth save on leaving the field; pay and tax region open Pay's Edit pay details sheet;
 * what the app cannot edit yet opens the website; ends with a link to Settings.
 */
export function SettingsProfile({
  offline,
  onRetry,
  onSignOut,
  marketingOrigin,
  website,
  onEditPayDetails,
  onChangeEmail,
  onOpenSettings,
  focus,
}: SettingsProfileProps) {
  const profile = useProfile({ enabled: !offline });
  const needsSetup = useNeedsSetup(profile.data);
  const loading = !offline && profile.data === undefined && !profile.isError;
  // Nothing for 200 ms, then a placeholder for at least 400 ms, as Home (S5).
  const skeleton = useDelayedLoading(loading);

  // Opened offline it says so; already open when the connection drops, the page stays with what was
  // typed, and nothing is sent until the connection is back (E12 S7 follow-up). A phone that keeps
  // changes made offline (11 December 2026) shows the saved profile and keeps a change to send later.
  const shownOnline = useShownOnline(offline);
  const keepsEdits = useOutboxContext() !== null;
  if (offline && !shownOnline && !(keepsEdits && profile.data)) {
    return <Offline onRetry={onRetry} onSignOut={onSignOut} />;
  }
  if (profile.isError && profile.data === undefined) {
    const problem = classifyApiError(profile.error);
    const retry = () => void profile.refetch();
    if (problem === "termsNotAccepted") {
      return (
        <TermsRequired
          marketingOrigin={marketingOrigin}
          onRetry={retry}
          onSignOut={onSignOut}
          edges={EDGES}
        />
      );
    }
    return (
      <Screen edges={EDGES}>
        <ErrorState
          heading={CHECK_IN.loadErrorHeading}
          body={problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody}
          retryLabel={CHECK_IN.tryAgain}
          testID="settings-profile-error"
          retryTestID="settings-profile-retry"
          onRetry={retry}
        />
      </Screen>
    );
  }
  if (loading || skeleton || profile.data === undefined) {
    return (
      <Screen edges={EDGES}>
        {skeleton ? <Skeleton label={PROFILE.loading} testID="settings-profile-loading" /> : null}
      </Screen>
    );
  }
  if (profile.data === null || needsSetup) {
    return <NotSetUp edges={EDGES} />;
  }
  return (
    <ProfileForm
      profile={profile.data}
      website={website}
      offline={offline}
      onEditPayDetails={onEditPayDetails}
      onChangeEmail={onChangeEmail}
      onOpenSettings={onOpenSettings}
      focus={focus}
    />
  );
}

function ProfileForm({
  profile,
  website,
  offline,
  onEditPayDetails,
  onChangeEmail,
  onOpenSettings,
  focus,
}: {
  profile: AppProfile;
  website: WebLink;
  /** The connection dropped while the page was open: nothing is sent, typed names stay. */
  offline: boolean;
  onEditPayDetails: () => void;
  onChangeEmail: () => void;
  onOpenSettings?: () => void;
  focus?: "birthYear";
}) {
  // Offline on a phone that keeps changes, a save is kept here and sent on reconnect.
  const keepsEdits = useOutboxContext() !== null;
  const savesLater = offline && keepsEdits;
  // The toast follows what happened to each save (sent, or kept here), not the connection.
  const online = useProfileSaves();
  // Offline otherwise every save is held back unsent: a name stays as typed.
  const saves: ProfileSaves =
    offline && !savesLater ? { ...online, offline: true, save: async () => false } : online;
  const scroll = useRef<ScrollViewInstance>(null);
  const scrolled = useRef(false);
  const showBasics = (y: number) => {
    if (focus === "birthYear" && !scrolled.current) {
      scrolled.current = true;
      scroll.current?.scrollTo({ y, animated: false });
    }
  };
  return (
    <Screen
      edges={EDGES}
      scrollRef={scroll}
      testID="settings-profile"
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
      {savesLater ? (
        <InlineAlert tone="info" message={OFFLINE_EDITS.formNote} testID="settings-profile-later" />
      ) : offline ? (
        <InlineAlert
          tone="info"
          message={SAVE_NEEDS_CONNECTION}
          testID="settings-profile-offline"
        />
      ) : null}
      <Details profile={profile} saves={saves} offline={offline} onChangeEmail={onChangeEmail} />
      <MoneyBasics
        profile={profile}
        saves={saves}
        offline={offline && !savesLater}
        onLayoutY={showBasics}
        onEditPayDetails={onEditPayDetails}
      />
      <View>
        <Text textStyle="body.sm" color="secondary" testID="settings-profile-on-website">
          {PROFILE.moreOnWebsite}
        </Text>
        <Button
          label={website.exact ? PROFILE.openOnWebsite : OPEN_FLUMP_WEBSITE}
          accessibilityLabel={websiteButtonName(website, PROFILE.openOnWebsite)}
          variant="link"
          size="sm"
          accessibilityRole="link"
          testID="settings-profile-website"
          onPress={() => void Linking.openURL(website.url)}
        />
      </View>
      {onOpenSettings ? (
        <Card variant="glass" padding="sm">
          <ListRow
            label={SETTINGS.title}
            tile={{ name: "settings", tone: "teal", size: 24 }}
            testID="profile-open-settings"
            onPress={onOpenSettings}
          />
        </Card>
      ) : null}
    </Screen>
  );
}

/** A titled card with its group's error line. */
function Group({
  title,
  error,
  testID,
  children,
}: {
  title: string;
  error?: string;
  testID: string;
  children: ReactNode;
}) {
  return (
    <Card testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.sm">
        {title}
      </Text>
      {children}
      <SaveFailure message={error} testID={`${testID}-error`} />
    </Card>
  );
}

/** A name: typed freely, saved when the field is left and only when it changed (web's rule). */
function NameField({
  field,
  label,
  autoComplete,
  profile,
  saves,
}: {
  field: "firstName" | "lastName";
  label: string;
  autoComplete: "given-name" | "family-name";
  profile: AppProfile;
  saves: ProfileSaves;
}) {
  const saved = profile[field] ?? null;
  const [text, setText] = useState(saved ?? "");
  const editing = useRef(false);
  // A save, a failure or a fresh read shows the saved name again, unless it is being typed.
  useEffect(() => {
    if (!editing.current) {
      setText(saved ?? "");
    }
  }, [saved]);
  // Submitting with the keyboard also leaves the field: one edit saves once, on whichever is first.
  const leave = async () => {
    if (!editing.current) {
      return;
    }
    // Offline: the typed name stays, still being edited, and is saved when the field is next left.
    if (saves.offline) {
      return;
    }
    editing.current = false;
    const value = text.trim() || null;
    if (value === saved) {
      setText(saved ?? "");
      return;
    }
    const ok = await saves.save("details", { [field]: value });
    if (!ok) {
      setText(saved ?? "");
    }
  };
  return (
    <FormField label={label}>
      <TextField
        value={text}
        onChangeText={(next) => {
          editing.current = true;
          setText(next);
        }}
        onBlur={() => void leave()}
        onSubmitEditing={() => void leave()}
        autoComplete={autoComplete}
        accessibilityLabel={label}
        testID={`settings-${field}`}
      />
    </FormField>
  );
}

function Details({
  profile,
  saves,
  offline,
  onChangeEmail,
}: {
  profile: AppProfile;
  saves: ProfileSaves;
  offline: boolean;
  onChangeEmail: () => void;
}) {
  const { email, loading } = useAccountEmail({ enabled: !offline });
  return (
    <Group title={PROFILE.detailsTitle} error={saves.errors.details} testID="settings-details">
      <NameField
        field="firstName"
        label={PROFILE.firstName}
        autoComplete="given-name"
        profile={profile}
        saves={saves}
      />
      <NameField
        field="lastName"
        label={PROFILE.lastName}
        autoComplete="family-name"
        profile={profile}
        saves={saves}
      />
      <View>
        <Text textStyle="label.md" color="secondary">
          {SECURITY.email}
        </Text>
        <Text color={loading ? "secondary" : "primary"} testID="settings-profile-email">
          {loading ? SECURITY.emailLoading : email || SECURITY.emailNotSet}
        </Text>
      </View>
      {offline ? null : (
        <Button
          label={EMAIL_CHANGE.open}
          accessibilityRole="link"
          variant="secondary"
          size="sm"
          testID="settings-profile-change-email"
          onPress={onChangeEmail}
        />
      )}
    </Group>
  );
}

function paySummaryText(summary: ReturnType<typeof parseProfileSummary>, ukRules: boolean): string {
  if (ukRules && summary?.annualSalary != null && summary.annualSalary > 0) {
    return PROFILE_BASICS.salaryYearly(formatWholePounds(summary.annualSalary));
  }
  if (summary?.monthlyTakeHome != null && summary.monthlyTakeHome > 0) {
    return PROFILE_BASICS.takeHomeMonthly(formatWholePounds(summary.monthlyTakeHome));
  }
  return PROFILE_BASICS.notSet;
}

function taxRegionText(summary: ReturnType<typeof parseProfileSummary>): string {
  const code = summary?.taxRegion;
  if (!code) {
    return PROFILE_BASICS.notSet;
  }
  return TAX_REGION_OPTIONS.find((opt) => opt.value === code)?.label ?? PROFILE_BASICS.notSet;
}

function BirthYearField({ saved, saves }: { saved: number | null; saves: ProfileSaves }) {
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const editing = useRef(false);
  const currentYear = ukCalendarYear();
  const held = saves.pending.birthYear === undefined ? saved : saves.pending.birthYear;
  const text = typed ?? held?.toString() ?? "";
  const year = parseBirthYear(text, currentYear);
  const leave = () => {
    if (!editing.current) {
      return;
    }
    if (year === "invalid") {
      setError(BIRTH_YEAR.outOfRange(EARLIEST_BIRTH_YEAR, currentYear));
      return;
    }
    if (saves.offline) {
      return;
    }
    editing.current = false;
    setTyped(null);
    if (year !== held) {
      void saves.save("basics", { birthYear: year });
    }
  };
  return (
    <FormField
      label={BIRTH_YEAR.label}
      hint={typeof year === "number" ? BIRTH_YEAR.turns(currentYear - year) : undefined}
      error={error}
    >
      <TextField
        value={text}
        onChangeText={(next) => {
          editing.current = true;
          setTyped(next);
          setError(null);
        }}
        onBlur={leave}
        onSubmitEditing={leave}
        autoComplete="birthdate-year"
        inputMode="numeric"
        keyboardType="number-pad"
        accessibilityLabel={BIRTH_YEAR.label}
        testID="settings-birthYear"
      />
    </FormField>
  );
}

function MoneyBasics({
  profile,
  saves,
  offline,
  onLayoutY,
  onEditPayDetails,
}: {
  profile: AppProfile;
  saves: ProfileSaves;
  offline: boolean;
  onLayoutY: (y: number) => void;
  onEditPayDetails: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const summary = parseProfileSummary(profile);
  // Outside the UK pay is the typed take-home; a UK salary and tax region saved before are kept, not shown.
  const ukRules = usesUkRules(profile.country);
  const rows = [
    { id: "pay", label: PROFILE_BASICS.pay, figure: paySummaryText(summary, ukRules) },
    ...(ukRules
      ? [{ id: "tax-region", label: PROFILE_BASICS.taxRegion, figure: taxRegionText(summary) }]
      : []),
    {
      id: "partner",
      label: PROFILE_BASICS.partner,
      // Unknown (an older backend leaves it out) reads Not set, never Off.
      figure:
        typeof summary?.partnerMode === "boolean"
          ? summary.partnerMode
            ? PROFILE_BASICS.on
            : PROFILE_BASICS.off
          : PROFILE_BASICS.notSet,
    },
  ];
  return (
    <View
      style={styles.basics}
      testID="profile-money-basics"
      onLayout={(e) => onLayoutY(e.nativeEvent.layout.y)}
    >
      <Text accessibilityRole="header" textStyle="heading.sm">
        {PROFILE_BASICS.title}
      </Text>
      <Card>
        <BirthYearField saved={summary?.birthYear ?? null} saves={saves} />
        <SaveFailure message={saves.errors.basics} testID="settings-basics-error" />
      </Card>
      <DataList rows={rows} testID="profile-money-basics-list" />
      {offline ? null : (
        <Button
          label={PROFILE_BASICS.editPay}
          accessibilityHint={PROFILE_BASICS.editPayHint}
          accessibilityRole="link"
          variant="secondary"
          size="sm"
          testID="profile-edit-pay"
          onPress={onEditPayDetails}
        />
      )}
    </View>
  );
}
