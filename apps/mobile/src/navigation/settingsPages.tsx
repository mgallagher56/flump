import type { EntitlementsResponse, FeatureKey } from "@flump/api-contract";
import { plusBenefitsOn } from "@flump/copy/plusBenefits";
import { router } from "expo-router";
import { useState } from "react";
import { useSession } from "../auth/SessionProvider";
import { useAppLockDetails } from "../auth/useAppLock";
import { AiAnswersSetting } from "../components/AiAnswersSetting/AiAnswersSetting";
import { PlanAction } from "../components/PlanAction/PlanAction";
import { ReceiptReadingSetting } from "../components/ReceiptReadingSetting/ReceiptReadingSetting";
import { ViewAccessSection } from "../components/ViewAccessSection/ViewAccessSection";
import { VisitCountSetting } from "../components/VisitCountSetting/VisitCountSetting";
import { loadUmamiConfig } from "../config";
import { askFlagOn, useAskClient } from "../data/ask";
import { isFeatureOn, isPlusForTwoOn, useFeatures, useFeaturesRead } from "../data/features";
import { useHouseholdMembership } from "../data/household";
import { useProfile } from "../data/profile";
import { useReceiptReadingClient } from "../data/receiptReading";
import { useStopViewAccess, useViewAccess } from "../data/viewAccess";
import { useVisitCountingState } from "../device/visitCounting";
import { useReplacePin } from "../features/account-data/useReplacePin";
import { plusPurchases } from "../features/plus/plusPurchases";
import { usePlusPurchase } from "../features/plus/usePlusPurchase";
import { ChangePin } from "../screens/ChangePin/ChangePin";
import { DataSettings } from "../screens/DataSettings/DataSettings";
import { SettingsHousehold } from "../screens/SettingsHousehold/SettingsHousehold";
import { SettingsPhone } from "../screens/SettingsPhone/SettingsPhone";
import { SettingsPlan } from "../screens/SettingsPlan/SettingsPlan";
import { SettingsPreferences } from "../screens/SettingsPreferences/SettingsPreferences";
import type { SettingsPreferencesProps } from "../screens/SettingsPreferences/SettingsPreferences";
import { SettingsProfile } from "../screens/SettingsProfile/SettingsProfile";
import type { SettingsProfileProps } from "../screens/SettingsProfile/SettingsProfile";
import { SettingsSecurity } from "../screens/SettingsSecurity/SettingsSecurity";
import { WhatYouUse } from "../screens/WhatYouUse/WhatYouUse";
import { useWidgetsAvailable } from "../widgets/useWidgetFiguresSync";
import { useOpenTab } from "./openTab";
import {
  SECURITY_SETTINGS_WEB_ROUTE,
  useShell,
  VIEW_ACCESS_SETTINGS_WEB_ROUTE,
  webLink,
} from "./shell";

/**
 * The Settings pages as the app wires them, shared by their own routes and by Settings' detail
 * pane on a wide page (tablet plan, piece 3), so both open the same page with the same links.
 */

/** Profile: who you are and your money basics, opened at `focus` if given. */
export function ProfileSettingsPage({ focus }: Pick<SettingsProfileProps, "focus">) {
  const shell = useShell();
  const openTab = useOpenTab();
  return (
    <SettingsProfile
      offline={shell.offline}
      onRetry={shell.retry}
      onSignOut={shell.signOut}
      marketingOrigin={shell.marketingOrigin}
      onEditPayDetails={() => openTab({ pathname: "/pay", params: { edit: "1" } })}
      onChangeEmail={() => router.push("/settings/change-email")}
      onOpenSecurity={() => router.push("/settings/security")}
      focus={focus}
    />
  );
}

/** What you use: which features show in the menu and on Home. */
export function WhatYouUsePage() {
  const shell = useShell();
  return (
    <WhatYouUse
      offline={shell.offline}
      onRetry={shell.retry}
      onSignOut={shell.signOut}
      marketingOrigin={shell.marketingOrigin}
    />
  );
}

/** Preferences: net worth choices and check-in day, opened at `focus` if given. */
export function PreferencesSettingsPage({ focus }: Pick<SettingsPreferencesProps, "focus">) {
  const shell = useShell();
  return (
    <SettingsPreferences
      offline={shell.offline}
      onRetry={shell.retry}
      onSignOut={shell.signOut}
      marketingOrigin={shell.marketingOrigin}
      focus={focus}
      onOpenPlus={() => router.push("/settings/plan")}
    />
  );
}

export function SecuritySettingsPage() {
  const shell = useShell();
  const lock = useSession()?.appLock;
  const details = useAppLockDetails(lock);
  return (
    <SettingsSecurity
      offline={shell.offline}
      changePassword={webLink(shell, SECURITY_SETTINGS_WEB_ROUTE)}
      appLock={
        lock && details
          ? {
              details,
              onChangePin: () => router.push("/settings/change-pin"),
            }
          : null
      }
    />
  );
}

export function ChangePinPage() {
  const lock = useSession()?.appLock;
  const details = useAppLockDetails(lock);
  const { pending, problem, replacePin } = useReplacePin(lock);
  if (!lock || !details) {
    return null;
  }
  return (
    <ChangePin
      triesLeft={details.triesLeft}
      onCheck={lock.checkPin}
      onChange={lock.changePin}
      offer={details.biometricsOn ? null : details.biometricKind}
      onUseBiometrics={lock.turnOnBiometrics}
      onReplacePin={replacePin}
      replacing={pending}
      replaceProblem={problem}
      onDone={() => router.dismissTo("/settings/security")}
    />
  );
}

export function PlanSettingsPage() {
  const shell = useShell();
  return (
    <SettingsPlan
      offline={shell.offline}
      canBuy={plusPurchases.isAvailable()}
      webAppOrigin={shell.webAppOrigin}
      planAction={(entitlements, onPaying) => (
        <StorePlanAction entitlements={entitlements} onPaying={onPaying} />
      )}
    />
  );
}

export function usePlanArea(): { open: boolean; waiting: boolean } {
  const { offline } = useShell();
  const { features, waiting } = useFeaturesRead({ enabled: !offline });
  return { open: !waiting && isFeatureOn(features, "plus"), waiting };
}

/** Household: who it is with, and leaving it. */
export function HouseholdSettingsPage() {
  return <SettingsHousehold offline={useShell().offline} />;
}

/** Whether Settings lists Household: online, and in one when last read or not able to tell. */
export function useHouseholdListed(): boolean {
  const { offline } = useShell();
  const flags = useFeaturesRead({ enabled: !offline });
  const { mayBeInOne } = useHouseholdMembership({
    enabled: !offline && !flags.waiting,
    features: flags.features,
  });
  // Kept through a failed read, so the page stays within reach.
  return mayBeInOne;
}

/**
 * `PlanAction` on the app's store, so only once "Your plan" shows a read plan: never while the
 * `plus` area is closed or the plan is still loading. The store is asked for the plans, which gives
 * RevenueCat the person's Flump user id, only when they press "See plans".
 */
function StorePlanAction({
  entitlements,
  onPaying,
}: {
  entitlements: EntitlementsResponse;
  onPaying: () => void;
}) {
  const shell = useShell();
  const features = useFeatures({ enabled: !shell.offline });
  const profile = useProfile({ enabled: !shell.offline });
  // With the switches unread, only the invoices are named: another area could be closed.
  const isOpen = (area: FeatureKey) => features?.includes(area) ?? area === "workLog";
  const store = usePlusPurchase({ forTwo: isPlusForTwoOn(features) });
  return (
    <PlanAction
      entitlements={entitlements}
      store={store}
      marketingOrigin={shell.marketingOrigin}
      benefits={plusBenefitsOn(isOpen, profile.data ?? {})}
      askOpen={askFlagOn(features)}
      onPaying={onPaying}
    />
  );
}

/** This phone, with the way to the home screen widgets' page where there are widgets to set up. */
export function PhoneSettingsPage() {
  const hasWidgets = useWidgetsAvailable();
  return (
    <SettingsPhone
      onOpenWidgets={hasWidgets ? () => router.push("/settings/widgets") : undefined}
    />
  );
}

/** Who can look at the person's finances. Offline it is not read, so it is not there. */
function ViewAccessSettings() {
  const shell = useShell();
  const features = useFeatures({ enabled: !shell.offline });
  const read = useViewAccess({ enabled: !shell.offline });
  const stop = useStopViewAccess();
  if (shell.offline) {
    return null;
  }
  return (
    <ViewAccessSection
      read={read}
      on={features?.includes("viewAccess") ?? false}
      stop={stop}
      website={webLink(shell, VIEW_ACCESS_SETTINGS_WEB_ROUTE)}
    />
  );
}

/**
 * Data: who has view-only access, download, delete your financial data, delete your account, each on a page of its own, then
 * the Count my visits, AI answers and Receipt reading switches and the legal pages. The Count my visits switch is
 * left out of a build that does not count visits (`loadUmamiConfig`), as it would change nothing.
 */
export function DataSettingsPage() {
  const shell = useShell();
  const [countingConfigured] = useState(() => loadUmamiConfig() !== null);
  const features = useFeatures({ enabled: !shell.offline });
  const askClient = useAskClient();
  const receiptReadingClient = useReceiptReadingClient();
  const [visits, setVisitsOff] = useVisitCountingState();
  return (
    <DataSettings
      offline={shell.offline}
      viewAccess={<ViewAccessSettings />}
      visitCount={
        countingConfigured ? (
          <VisitCountSetting
            state={visits}
            onChange={setVisitsOff}
            marketingOrigin={shell.marketingOrigin}
          />
        ) : null
      }
      aiAnswers={
        <AiAnswersSetting client={askClient} features={features} offline={shell.offline} />
      }
      receiptReading={
        <ReceiptReadingSetting client={receiptReadingClient} offline={shell.offline} />
      }
      marketingOrigin={shell.marketingOrigin}
      onOpenDelete={() => router.push("/settings/delete-account")}
      onOpenReset={() => router.push("/settings/reset-data")}
    />
  );
}
