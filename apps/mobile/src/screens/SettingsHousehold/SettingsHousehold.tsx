import { HOUSEHOLD_CURRENCY, HOUSEHOLD_LEAVE, HOUSEHOLD_STOP_SHARING } from "@flump/copy/household";
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { Screen } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { Text } from "../../components/Text/Text";
import type { TextRef } from "../../components/Text/Text";
import { useAccounts } from "../../data/checkIn";
import { useFeaturesRead } from "../../data/features";
import {
  useHouseholdMembership,
  useLeaveHousehold,
  useStopSharingAccount,
} from "../../data/household";
import { useAnnounceOnIos } from "../../device/announceOnIos";
import { focusScreenReader } from "../../device/focusScreenReader";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./SettingsHousehold.styles";

export interface SettingsHouseholdProps {
  /** Restored without reaching Flump: the household is online only, so nothing is read. */
  offline: boolean;
}

/**
 * Settings, Household, as the top of web's Household tab: who the household is with, and leaving it
 * after one check that the press was meant. The person leaves alone and at once; nobody is asked
 * and nobody is told (CD6, G5). It is here for every member, whatever their country or currency.
 * Under it, the accounts they share, each of which they can stop sharing here at once (owner, 23
 * December 2026). Choosing to share one stays on the website.
 */
export function SettingsHousehold({ offline }: SettingsHouseholdProps) {
  const flags = useFeaturesRead({ enabled: !offline });
  const {
    membership,
    waiting: reading,
    failed,
    refetch,
  } = useHouseholdMembership({
    enabled: !offline && !flags.waiting,
    features: flags.features,
  });
  const { leave, pending, left, failure } = useLeaveHousehold();
  const [asking, setAsking] = useState(false);
  const waiting = flags.waiting || reading;
  useAnnounceOnIos(left ? HOUSEHOLD_LEAVE.left : null);

  // A leave nobody can confirm stays on the page whatever is read later: no membership can also mean
  // that households are switched off. Trying again sends the leave again, which is safe to repeat.
  if (!left && !offline && !pending && (failed || (failure !== null && !membership && !waiting))) {
    return (
      <Screen edges={["right", "bottom", "left"]} testID="settings-household">
        <Card>
          <InlineAlert
            message={HOUSEHOLD_LEAVE[failure ?? "unread"]}
            testID="settings-household-error"
          />
          <Button
            label={HOUSEHOLD_LEAVE.tryAgain}
            variant="secondary"
            testID="settings-household-retry"
            onPress={() => (failure ? leave() : void refetch())}
          />
        </Card>
      </Screen>
    );
  }

  if (left || offline || !membership) {
    const line = left
      ? HOUSEHOLD_LEAVE.left
      : offline
        ? HOUSEHOLD_LEAVE.offline
        : pending
          ? HOUSEHOLD_LEAVE.leaving
          : waiting
            ? HOUSEHOLD_LEAVE.loading
            : HOUSEHOLD_LEAVE.none;
    return (
      <Screen edges={["right", "bottom", "left"]} testID="settings-household">
        <Card>
          <Text accessibilityLiveRegion="polite" testID="settings-household-status">
            {line}
          </Text>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen edges={["right", "bottom", "left"]} testID="settings-household">
      <Card>
        <Text testID="settings-household-with">
          {HOUSEHOLD_LEAVE.withLine(membership.withName)}
        </Text>
        {membership.currenciesDiffer ? (
          <Text color="secondary">
            {HOUSEHOLD_CURRENCY.settingsDescription(membership.withName)}
          </Text>
        ) : null}
        <Text color="secondary">{HOUSEHOLD_LEAVE.shareOnWebsite}</Text>
        <Text color="secondary">{HOUSEHOLD_LEAVE.line}</Text>
        {failure ? (
          <InlineAlert message={HOUSEHOLD_LEAVE[failure]} testID="settings-household-error" />
        ) : null}
        <Button
          label={pending ? HOUSEHOLD_LEAVE.leaving : HOUSEHOLD_LEAVE.button}
          variant="secondary"
          pending={pending}
          testID="settings-household-leave"
          onPress={() => setAsking(true)}
        />
      </Card>
      {membership.sharedAccountIds ? (
        <AccountsYouShare sharedIds={membership.sharedAccountIds} />
      ) : null}
      <ConfirmDialog
        visible={asking}
        title={HOUSEHOLD_LEAVE.dialogTitle}
        message={HOUSEHOLD_LEAVE.dialogDescription}
        confirmLabel={HOUSEHOLD_LEAVE.button}
        cancelLabel={HOUSEHOLD_LEAVE.stay}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          leave();
        }}
      />
    </Screen>
  );
}

/** What was stopped. Its button has gone from the list, so the line takes the screen reader's focus. */
function StoppedSharing({ name }: { name: string }) {
  const line = useRef<TextRef>(null);
  useEffect(() => focusScreenReader(line.current), []);
  return (
    <Text ref={line} testID="settings-household-stopped">
      {HOUSEHOLD_STOP_SHARING.stopped(name)}
    </Text>
  );
}

/**
 * The person's own shared accounts by name, each with "Stop sharing". It needs no second question:
 * stopping only makes something private, and it can be shared again on the website. The list comes
 * from the household, not from the accounts, so a name that cannot be read never stands in the way.
 */
function AccountsYouShare({ sharedIds }: { sharedIds: ReadonlyArray<string> }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const accounts = useAccounts();
  const { stop, stopping, stopped, failure } = useStopSharingAccount(sharedIds);
  // In the order first seen, so an account without a name keeps its number when another one goes.
  const [seen, setSeen] = useState(sharedIds);
  const added = sharedIds.filter((id) => !seen.includes(id));
  if (added.length > 0) {
    setSeen([...seen, ...added]);
  }
  const nameOf = (id: string) =>
    accounts.data?.find((account) => account.id === id)?.name ??
    HOUSEHOLD_STOP_SHARING.unnamed(seen.indexOf(id) + 1);

  return (
    <Card>
      <SectionHeader
        title={HOUSEHOLD_STOP_SHARING.title}
        description={sharedIds.length > 0 ? HOUSEHOLD_STOP_SHARING.description : undefined}
      />
      {stopped === null ? null : <StoppedSharing key={stopped} name={nameOf(stopped)} />}
      {failure ? (
        <InlineAlert
          message={HOUSEHOLD_STOP_SHARING[failure.kind](nameOf(failure.accountId))}
          testID="settings-household-stop-error"
        />
      ) : null}
      {sharedIds.length === 0 ? (
        <Text color="secondary">{HOUSEHOLD_STOP_SHARING.none}</Text>
      ) : accounts.data ? null : accounts.isError ? (
        <>
          <InlineAlert
            message={HOUSEHOLD_STOP_SHARING.unread}
            haptic={false}
            testID="settings-household-accounts-error"
          />
          <Button
            label={HOUSEHOLD_LEAVE.tryAgain}
            variant="secondary"
            testID="settings-household-accounts-retry"
            onPress={() => void accounts.refetch()}
          />
        </>
      ) : (
        <Text color="secondary">{HOUSEHOLD_STOP_SHARING.loading}</Text>
      )}
      {sharedIds.map((id) => (
        <View key={id} style={styles.row}>
          <Text style={styles.name}>{nameOf(id)}</Text>
          <Button
            label={
              stopping === id ? HOUSEHOLD_STOP_SHARING.stopping : HOUSEHOLD_STOP_SHARING.button
            }
            accessibilityLabel={HOUSEHOLD_STOP_SHARING.buttonFor(nameOf(id))}
            variant="secondary"
            size="sm"
            pending={stopping === id}
            disabled={stopping !== null && stopping !== id}
            testID={`settings-household-stop-${id}`}
            onPress={() => stop(id)}
          />
        </View>
      ))}
    </Card>
  );
}
