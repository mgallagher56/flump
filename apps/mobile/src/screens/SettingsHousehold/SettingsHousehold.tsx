import { HOUSEHOLD_CURRENCY, HOUSEHOLD_LEAVE } from "@flump/copy/household";
import { useState } from "react";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { useFeaturesRead } from "../../data/features";
import { useHouseholdMembership, useLeaveHousehold } from "../../data/household";
import { useAnnounceOnIos } from "../../device/announceOnIos";

export interface SettingsHouseholdProps {
  /** Restored without reaching Flump: the household is online only, so nothing is read. */
  offline: boolean;
}

/**
 * Settings, Household, as the top of web's Household tab: who the household is with, and leaving it
 * after one check that the press was meant. The person leaves alone and at once; nobody is asked
 * and nobody is told (CD6, G5). It is here for every member, whatever their country or currency.
 * Choosing which accounts to share stays on the website.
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
