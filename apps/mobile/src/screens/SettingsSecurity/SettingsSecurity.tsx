import type { EntitlementsResponse } from "@flump/api-contract";
import type { ReactNode } from "react";
import { Linking } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { ListRow } from "../../components/ListRow/ListRow";
import { PlanSection } from "../../components/PlanSection/PlanSection";
import type { PlanState } from "../../components/PlanSection/PlanSection";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { OPEN_FLUMP_WEBSITE, websiteButtonName } from "../../copy/navigation";
import { SECURITY } from "../../copy/settings";
import { useEntitlements } from "../../data/entitlements";
import { isFeatureOn, useFeaturesRead } from "../../data/features";
import { useProfile, useUserEmail } from "../../data/profile";
import type { WebLink } from "../../navigation/shell";

export interface SettingsSecurityProps {
  /** Restored without reaching Flump: nothing is read, and the button waits for a connection. */
  offline: boolean;
  /** Web's settings, Security tab, where the password is changed. */
  changePassword: WebLink;
  /** Opens Connect AI in the app (E12 S16). */
  onOpenConnectAi?: () => void;
  /** The slot under "Your plan" for buying or managing Flump Plus (added with the store purchase). */
  planAction?: (entitlements: EntitlementsResponse) => ReactNode;
}

/**
 * Settings, Security (E12 S9, plan 9.10), as web's "How you sign in": the account email, read only,
 * and Change password, which opens the website in the system browser. The app never shows or takes
 * a password (coordinator, 27 November 2026). Since S16, also links to Connect AI in the app.
 * After it, web's "Your plan" (Flump Plus), while the `plus` area is open, as web's Security tab.
 */
export function SettingsSecurity({
  offline,
  changePassword,
  onOpenConnectAi,
  planAction,
}: SettingsSecurityProps) {
  // Wait for the flags as the tab bar does, so a closed area never flashes in or reads the plan.
  const flags = useFeaturesRead({ enabled: !offline });
  const plusOn = !flags.waiting && isFeatureOn(flags.features, "plus");
  const entitlements = useEntitlements({ enabled: !offline && plusOn });
  const plan: PlanState = entitlements.data
    ? { kind: "ready", entitlements: entitlements.data }
    : offline
      ? { kind: "offline" }
      : entitlements.isError
        ? { kind: "unavailable" }
        : { kind: "loading" };
  const profile = useProfile({ enabled: !offline });
  const userEmail = useUserEmail({ enabled: !offline });
  const email = userEmail.data || profile.data?.email || null;
  const emailLoading = !offline && !email && (userEmail.isPending || profile.isPending);
  const showEmailRow = !offline || profile.data !== undefined;
  return (
    <Screen edges={["right", "bottom", "left"]} testID="settings-security">
      <Card>
        <Text accessibilityRole="header" textStyle="heading.sm">
          {SECURITY.title}
        </Text>
        {/* Online: quiet loading text until resolved, never flashing the fallback; offline: shown only if profile was cached. */}
        {showEmailRow ? (
          <>
            <Text textStyle="label.md" color="secondary">
              {SECURITY.email}
            </Text>
            <Text color={emailLoading ? "secondary" : "primary"} testID="settings-email">
              {emailLoading ? SECURITY.emailLoading : email || SECURITY.emailNotSet}
            </Text>
          </>
        ) : null}
        <Text textStyle="body.sm" color="secondary">
          {offline ? SECURITY.offline : SECURITY.changePasswordLine}
        </Text>
        <Button
          label={changePassword.exact ? SECURITY.changePassword : OPEN_FLUMP_WEBSITE}
          accessibilityLabel={websiteButtonName(changePassword, SECURITY.changePassword)}
          variant="secondary"
          accessibilityRole="link"
          disabled={offline}
          testID="settings-change-password"
          onPress={() => void Linking.openURL(changePassword.url)}
        />
      </Card>
      {plusOn ? <PlanSection state={plan} action={planAction} testID="settings-plan" /> : null}
      {onOpenConnectAi ? (
        <Card variant="glass" padding="sm">
          <ListRow
            label={SECURITY.connectAiTitle}
            tile={{ name: "bot", tone: "neutral" }}
            testID="settings-row-connect-ai"
            onPress={onOpenConnectAi}
          />
        </Card>
      ) : null}
    </Screen>
  );
}
