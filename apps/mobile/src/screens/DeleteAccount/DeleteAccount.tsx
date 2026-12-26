import {
  CANCEL,
  DATA_PAGE,
  DELETE_PHRASE,
  typePhraseLabel,
  WEB_DELETE,
} from "@flump/copy/accountData";
import { PLAN_ACTION } from "@flump/copy/plan";
import { Linking, Platform } from "react-native";
import { Button } from "../../components/Button/Button";
import { PhraseConfirm } from "../../components/PhraseConfirm/PhraseConfirm";
import { STORE_SUBSCRIPTIONS_URL } from "../../components/PlanAction/PlanAction";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { useUkRules } from "../../country/ukRules";
import { useDeletionFlow } from "../../features/account-data/useAccountData";

export interface DeleteAccountProps {
  /** Restored offline: nothing can be sent, and the page says why. */
  offline?: boolean;
  /**
   * Whether Flump Plus is open, so the page warns that a store plan is cancelled in the store. Left
   * out where the flags cannot be read (in place of the Terms screen), and then it warns.
   */
  plusOpen?: boolean;
  onOpenBusiness?: () => void;
  /** Shown in place of the Terms screen: the way back there. */
  onCancel?: () => void;
}

/**
 * "Delete your account" (E12 S9, plan 9.10): web's list of what goes, then the typed phrase and the
 * danger button, on a page of its own because the platform alert cannot hold a field. What each
 * answer leads to is `useDeletionFlow`'s.
 */
export function DeleteAccount({
  offline = false,
  plusOpen = true,
  onOpenBusiness,
  onCancel,
}: DeleteAccountProps) {
  const flow = useDeletionFlow("delete", onOpenBusiness);
  const ukRules = useUkRules();
  const store = Platform.OS === "ios" ? "ios" : "android";
  return (
    <Screen edges={onCancel ? undefined : ["right", "left", "bottom"]} testID="delete-account">
      <Text accessibilityRole="header" textStyle="heading.md">
        {WEB_DELETE.confirmTitle}
      </Text>
      <Text>{WEB_DELETE.listIntro}</Text>
      {WEB_DELETE.list(ukRules).map((line) => (
        <Text key={line} color="secondary">
          {line}
        </Text>
      ))}
      <Text color="secondary">{WEB_DELETE.retention}</Text>
      <Text>{WEB_DELETE.final}</Text>
      {plusOpen ? (
        <>
          <Text testID="delete-account-store-plan">{WEB_DELETE.storePlan}</Text>
          <Button
            label={store === "ios" ? PLAN_ACTION.manageAppStore : PLAN_ACTION.manageGooglePlay}
            variant="link"
            accessibilityRole="link"
            testID="delete-account-store-link"
            onPress={() => void Linking.openURL(STORE_SUBSCRIPTIONS_URL[store])}
          />
        </>
      ) : null}
      {offline ? <Text color="secondary">{DATA_PAGE.offline}</Text> : null}
      <PhraseConfirm
        phrase={DELETE_PHRASE}
        label={typePhraseLabel(DELETE_PHRASE)}
        confirmLabel={flow.confirmLabel}
        pendingLabel={flow.pendingLabel}
        pending={flow.pending}
        disabled={offline}
        message={flow.message}
        action={flow.action}
        onConfirm={flow.confirm}
        testID="delete-account-confirm"
      />
      {onCancel ? <Button label={CANCEL} variant="ghost" onPress={onCancel} /> : null}
    </Screen>
  );
}
