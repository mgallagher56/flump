import { usesUkRules } from "@flump/api-contract";
import { EMAIL_CHANGE } from "@flump/copy/emailChange";
import { TAX_REGION_OPTIONS } from "@flump/copy/pay";
import {
  BIRTH_YEAR,
  PROFILE,
  PROFILE_BASICS,
  PROFILE_PICTURE,
  SECURITY,
  SETTINGS,
} from "@flump/copy/settings";
import {
  EARLIEST_BIRTH_YEAR,
  parseBirthYear,
  ukCalendarYear,
} from "@flump/finance-engine/birth-year";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import type { ScrollViewInstance } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { DataList } from "../../components/DataList/DataList";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { FormField } from "../../components/FormField/FormField";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { ListRow } from "../../components/ListRow/ListRow";
import { formatWholePounds } from "../../components/Money/Money";
import { ProfilePicture } from "../../components/ProfilePicture/ProfilePicture";
import { SaveFailure } from "../../components/SaveFailure/SaveFailure";
import { Screen } from "../../components/Screen/Screen";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { Text } from "../../components/Text/Text";
import { TextField } from "../../components/TextField/TextField";
import { Toast } from "../../components/Toast/Toast";
import { CHECK_IN } from "../../copy/checkIn";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { usePictureDevice } from "../../data/ApiProvider";
import { useOutboxContext } from "../../data/OutboxProvider";
import { classifyApiError } from "../../data/problems";
import {
  parseProfileSummary,
  useAccountEmail,
  useProfile,
  useProfileHeld,
} from "../../data/profile";
import type { AppProfile } from "../../data/profile";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useNeedsSetup } from "../../features/intro/useNeedsSetup";
import { useShownOnline } from "../../features/offline/useShownOnline";
import { useProfileSaves } from "../../features/settings/useProfileSaves";
import type { ProfileSaves } from "../../features/settings/useProfileSaves";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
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
  /** Opens Pay's Edit pay details sheet for salary and tax region. */
  onEditPayDetails: () => void;
  /** Opens the page that changes the sign-in email. */
  onChangeEmail: () => void;
  onOpenSecurity: () => void;
  focus?: "birthYear";
}

/**
 * Profile: who you are and your money basics (name, sign-in email, pay, tax region, year of birth and partner
 * mode), then the way to Security. Name and year of birth save on leaving the field; pay and tax region open Pay's Edit pay details sheet;
 * a picture is chosen from the phone's photos and saves at once.
 */
export function SettingsProfile({
  offline,
  onRetry,
  onSignOut,
  marketingOrigin,
  onEditPayDetails,
  onChangeEmail,
  onOpenSecurity,
  focus,
}: SettingsProfileProps) {
  const security = (
    <Card variant="glass" padding="sm">
      <ListRow label={SETTINGS.security} testID="settings-row-security" onPress={onOpenSecurity} />
    </Card>
  );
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
    return <Offline onRetry={onRetry} onSignOut={onSignOut} after={security} />;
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
        {security}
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
    return <NotSetUp edges={EDGES} after={security} />;
  }
  return (
    <ProfileForm
      profile={profile.data}
      offline={offline}
      onEditPayDetails={onEditPayDetails}
      onChangeEmail={onChangeEmail}
      security={security}
      focus={focus}
    />
  );
}

function ProfileForm({
  profile,
  offline,
  onEditPayDetails,
  onChangeEmail,
  security,
  focus,
}: {
  profile: AppProfile;
  /** The connection dropped while the page was open: nothing is sent, typed names stay. */
  offline: boolean;
  onEditPayDetails: () => void;
  onChangeEmail: () => void;
  security: ReactNode;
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
      {security}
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

/**
 * Leaving the page while a field is still being typed in is leaving the field too: the tabs and
 * Back take the page away without the field losing the keyboard first, so nothing else saves it.
 * Signing out takes the page away too, and saves nothing: the session is ending.
 */
function useLeaveOnUnmount(leave: () => void) {
  const profileHeld = useProfileHeld();
  const latest = useRef(leave);
  useEffect(() => {
    latest.current = leave;
  }, [leave]);
  useEffect(
    () => () => {
      if (profileHeld()) {
        latest.current();
      }
    },
    [profileHeld],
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
  useLeaveOnUnmount(() => void leave());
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

function PictureRow({
  profile,
  email,
  saves,
  offline,
}: {
  profile: AppProfile;
  email: string | null;
  saves: ProfileSaves;
  offline: boolean;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const pictures = usePictureDevice();
  const [choosing, setChoosing] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const held = parseProfileSummary(profile)?.avatarUrl ?? null;
  const picture = saves.pending.avatarUrl === undefined ? held : saves.pending.avatarUrl;
  const working = choosing || saves.busy.has("picture");
  const choose = async () => {
    if (!pictures) {
      return;
    }
    setRefusal(null);
    setChoosing(true);
    const chosen = await pictures.choose();
    setChoosing(false);
    if (chosen.kind === "refused") {
      setRefusal(chosen.error);
    } else if (chosen.kind === "chosen") {
      await saves.save("picture", { avatarUrl: chosen.dataUrl }, PROFILE_PICTURE.saveFailed, {
        online: true,
      });
    }
  };
  const remove = () => {
    setRefusal(null);
    void saves.save("picture", { avatarUrl: null }, PROFILE_PICTURE.deleteFailed, {
      savedMessage: PROFILE_PICTURE.deleted,
      online: true,
    });
  };
  return (
    <View style={[styles.picture, stacked ? styles.stacked : null]} testID="settings-picture">
      <ProfilePicture
        picture={picture}
        firstName={profile.firstName ?? null}
        lastName={profile.lastName ?? null}
        email={email}
      />
      <View
        key={stacked ? "stacked" : "beside"}
        style={stacked ? styles.pictureWordsStacked : styles.pictureWords}
      >
        <Text textStyle="label.md">{PROFILE_PICTURE.title}</Text>
        <Text textStyle="body.sm" color="secondary">
          {picture ? PROFILE_PICTURE.shown : PROFILE_PICTURE.initials}
        </Text>
        {offline ? null : (
          <View style={styles.pictureActions}>
            {pictures ? (
              <Button
                label={
                  working
                    ? PROFILE_PICTURE.processing
                    : picture
                      ? PROFILE_PICTURE.change
                      : PROFILE_PICTURE.upload
                }
                variant="secondary"
                size="sm"
                pending={working}
                testID="settings-picture-choose"
                onPress={() => void choose()}
              />
            ) : null}
            {picture ? (
              <Button
                label={PROFILE_PICTURE.delete}
                variant="dangerSubtle"
                size="sm"
                disabled={working}
                testID="settings-picture-delete"
                onPress={remove}
              />
            ) : null}
          </View>
        )}
        <SaveFailure message={refusal ?? saves.errors.picture} testID="settings-picture-error" />
      </View>
    </View>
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
      <PictureRow profile={profile} email={email} saves={saves} offline={offline} />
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
      saves.clearToast();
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
  useLeaveOnUnmount(leave);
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
