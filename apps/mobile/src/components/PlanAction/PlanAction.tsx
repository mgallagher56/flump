import { SAVED_PLANS_MAX } from "@flump/api-contract";
import type { EntitlementsResponse } from "@flump/api-contract";
import { AI_QUESTIONS_PER_MONTH, FREE_PLAN_LIMITS } from "@flump/business-details";
import { PLAN_ACTION, PLUS_ADDS, storePriceLine, storeRenewalLine } from "@flump/copy/plan";
import type { StorePlan } from "@flump/copy/plan";
import type { PlusBenefitsOn } from "@flump/copy/plusBenefits";
import { PLUS_FOR_TWO_BUY, PLUS_FOR_TWO_CHOICE } from "@flump/copy/plusForTwo";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Ref } from "react";
import { Linking, Platform, View } from "react-native";
import { useAnnounceOnIos } from "../../device/announceOnIos";
import { focusScreenReader } from "../../device/focusScreenReader";
import type { UsePlusPurchaseResult } from "../../features/plus/usePlusPurchase";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { LegalLinks } from "../LegalLinks/LegalLinks";
import { OptionList } from "../OptionList/OptionList";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { createStyles } from "./PlanAction.styles";

/** The parts of a RevenueCat package this reads (`PurchasesPackage` has them all). */
export interface PlanPackage {
  readonly identifier: string;
  readonly packageType: string;
  readonly product: { readonly priceString: string };
}

/** The store's subscription pages, where a store subscription is cancelled or changed. */
export const STORE_SUBSCRIPTIONS_URL = {
  ios: "https://apps.apple.com/account/subscriptions",
  android: "https://play.google.com/store/account/subscriptions",
} as const;

/** RevenueCat's package types for the two plans, in the order web's Plus page lists them. */
const PLAN_BY_PACKAGE_TYPE: ReadonlyArray<readonly [string, StorePlan]> = [
  ["MONTHLY", "monthly"],
  ["ANNUAL", "annual"],
];

type Notice = "pending" | "purchased" | "restored";
/** A store answer shown as a warning, kept here because it is not one of the store's problems. */
type LocalProblem = "storeNotReady";

export interface PlanActionProps<Pkg extends PlanPackage = PlanPackage> {
  /** The plan as `GET /me/entitlements` read it. */
  entitlements: EntitlementsResponse;
  /** The store's state and actions: `usePlusPurchase()` in the app. */
  store: UsePlusPurchaseResult<Pkg>;
  /** The website, which holds the terms and the privacy notice linked beside the buy buttons. */
  marketingOrigin: string;
  /** What Plus adds for this person, so the list above the prices names only what they can use. */
  benefits: PlusBenefitsOn;
  /** AI answers ("Ask about this page"). */
  askOpen?: boolean;
  /** The store has a payment in hand, so nothing else on the page may offer Plus either. */
  onPaying?: () => void;
  /** The phone's platform; defaults to `Platform.OS`. */
  os?: string;
  testID?: string;
}

/**
 * The control under Settings' "Your plan". On Flump: "See plans", which then shows the store's
 * two plans at the store's prices with a buy button for each, and "Restore purchases". The
 * store hears of the person only once they press one of these. On Plus from this phone's store: a link
 * to the store's subscription page. On Plus from Stripe or a grant: a line saying it is managed on
 * the website, never a link (App Store rules). In a build without a RevenueCat key only that
 * website line shows: buying, restoring and the store links need the store.
 */
export function PlanAction<Pkg extends PlanPackage>({
  entitlements,
  store,
  marketingOrigin,
  benefits,
  askOpen = false,
  onPaying,
  os = Platform.OS,
  testID = "plan-action",
}: PlanActionProps<Pkg>) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [notice, setNotice] = useState<Notice | null>(null);
  // The store has a payment in hand: another buy button now could start a second subscription.
  const [paying, setPaying] = useState(false);
  const [buying, setBuying] = useState<string | null>(null);
  const [people, setPeople] = useState<"1" | "2">("1");
  const [localProblem, setLocalProblem] = useState<LocalProblem | null>(null);

  // "See plans" and "Try again" go away when pressed, so a screen reader is told of the wait and
  // then taken to what Plus adds, above the plans. When none load, the alert speaks for itself.
  const plansTop = useRef<TextRef>(null);
  const waiting = useRef(false);
  useAnnounceOnIos(store.asked && store.loading ? PLAN_ACTION.loading : null);
  useEffect(() => {
    if (store.loading) {
      waiting.current = true;
    } else if (waiting.current) {
      waiting.current = false;
      focusScreenReader(plansTop.current);
    }
  }, [store.loading]);

  // Plus from somebody else's plan: they may still buy their own.
  if (entitlements.plus && !entitlements.shared) {
    return (
      <ManagePlus
        entitlements={entitlements}
        os={os}
        storeAvailable={store.available}
        testID={testID}
      />
    );
  }

  if (!store.available) {
    return null;
  }

  const adds = [
    ...(benefits.charts.length > 0 ? [PLUS_ADDS.charts] : []),
    ...(benefits.plans ? [PLUS_ADDS.plans(SAVED_PLANS_MAX)] : []),
    ...(benefits.connectAi ? [PLUS_ADDS.connectAi] : []),
    ...(benefits.invoices ? [PLUS_ADDS.invoices(FREE_PLAN_LIMITS.invoicesPerMonth)] : []),
    ...(benefits.receipts ? [PLUS_ADDS.receipts(FREE_PLAN_LIMITS.receiptsPerTaxYear)] : []),
    ...(askOpen ? [PLUS_ADDS.ask(AI_QUESTIONS_PER_MONTH.plus, AI_QUESTIONS_PER_MONTH.free)] : []),
  ];

  const plansOf = (offered: ReadonlyArray<Pkg> | null) =>
    PLAN_BY_PACKAGE_TYPE.flatMap(([type, plan]) => {
      const pkg = offered?.find((p) => p.packageType === type);
      return pkg ? [{ plan, pkg }] : [];
    });
  const plansForTwo = plansOf(store.packagesForTwo);
  const forTwoOnSale = plansForTwo.length > 0;
  const forTwo = forTwoOnSale && people === "2";
  const plans = forTwo ? plansForTwo : plansOf(store.packages);

  const buy = async (pkg: Pkg) => {
    setNotice(null);
    setLocalProblem(null);
    setBuying(pkg.identifier);
    try {
      const outcome = await store.purchase(pkg);
      if (outcome.kind === "pending" || outcome.kind === "purchased") {
        setNotice(outcome.kind);
        setPaying(true);
        onPaying?.();
      } else if (outcome.kind === "unavailable") {
        setLocalProblem("storeNotReady");
      }
    } finally {
      setBuying(null);
    }
  };

  const restore = async () => {
    // The person has moved on to restoring: plans that arrive now must not take their focus.
    waiting.current = false;
    setNotice(null);
    setLocalProblem(null);
    if (await store.restore()) {
      setNotice("restored");
    }
  };

  const problem =
    store.problem === "purchaseFailed"
      ? PLAN_ACTION.purchaseFailed
      : store.problem === "restoreFailed"
        ? PLAN_ACTION.restoreFailed
        : localProblem
          ? PLAN_ACTION[localProblem]
          : null;

  return (
    <View style={styles.root} testID={testID}>
      {entitlements.shared ? (
        <Text textStyle="body.sm" color="secondary">
          {PLUS_FOR_TWO_CHOICE.ownHint}
        </Text>
      ) : null}
      {/* Both stores refuse a buy button without a line on what it buys. */}
      {paying || adds.length === 0 ? null : !store.asked ? (
        <Button label={PLAN_ACTION.seePlans} variant="outline" onPress={() => store.seePlans()} />
      ) : store.loading ? (
        <Text color="secondary" accessibilityLiveRegion="polite" testID={`${testID}-loading`}>
          {PLAN_ACTION.loading}
        </Text>
      ) : plans.length === 0 ? (
        <>
          <InlineAlert
            haptic={false}
            message={PLAN_ACTION.loadFailed}
            testID={`${testID}-load-failed`}
          />
          <Button label={PLAN_ACTION.retry} variant="outline" onPress={() => store.reload()} />
        </>
      ) : (
        <View style={styles.plans}>
          <PlusTerms os={os} adds={adds} headingRef={plansTop} testID={testID} />
          {forTwoOnSale ? (
            <OptionList
              label={PLUS_FOR_TWO_CHOICE.legend}
              hint={forTwo ? PLUS_FOR_TWO_CHOICE.twoHint : undefined}
              options={[
                { value: "1", label: PLUS_FOR_TWO_CHOICE.one },
                { value: "2", label: PLUS_FOR_TWO_CHOICE.two },
              ]}
              value={people}
              disabled={store.busy}
              onChange={setPeople}
              testID={`${testID}-people`}
            />
          ) : null}
          {plans.map(({ plan, pkg }) => (
            <View key={pkg.identifier} style={styles.plan} testID={`${testID}-${plan}`}>
              <Text textStyle="body.lg">{PLAN_ACTION.plans[plan].label}</Text>
              <Text color="secondary" tabular testID={`${testID}-${plan}-price`}>
                {storePriceLine(pkg.product.priceString, plan)}
              </Text>
              <Button
                label={forTwo ? PLUS_FOR_TWO_BUY[plan] : PLAN_ACTION.plans[plan].buy}
                pending={buying === pkg.identifier}
                disabled={store.busy && buying !== pkg.identifier}
                onPress={() => void buy(pkg)}
              />
            </View>
          ))}
          <LegalLinks marketingOrigin={marketingOrigin} />
        </View>
      )}
      {problem ? <InlineAlert message={problem} testID={`${testID}-problem`} /> : null}
      {notice ? (
        <>
          <InlineAlert message={PLAN_ACTION[notice]} tone="info" testID={`${testID}-notice`} />
          <Button
            label={PLAN_ACTION.checkAgain}
            variant="outline"
            disabled={store.busy}
            onPress={() => void store.refreshEntitlements()}
          />
        </>
      ) : null}
      <Button
        label={PLAN_ACTION.restore}
        variant="ghost"
        flush="wide"
        pending={store.busy && buying === null}
        disabled={store.busy && buying !== null}
        onPress={() => void restore()}
      />
    </View>
  );
}

/**
 * What Plus adds (as web's Plus page) and how it renews, above the plans: both stores refuse a buy
 * button without them.
 */
function PlusTerms({
  os,
  adds,
  headingRef,
  testID,
}: {
  os: string;
  adds: ReadonlyArray<string>;
  headingRef: Ref<TextRef>;
  testID: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.plan} testID={`${testID}-adds`}>
      <Text accessibilityRole="header" textStyle="label.md" ref={headingRef}>
        {PLUS_ADDS.heading}
      </Text>
      {adds.map((line) => (
        <Text key={line} textStyle="body.sm" color="secondary" tabular>
          {line}
        </Text>
      ))}
      <Text textStyle="body.sm" testID={`${testID}-renewal`}>
        {storeRenewalLine(os === "ios" ? "ios" : "android")}
      </Text>
    </View>
  );
}

/** Plus: the store link for this phone's own store, or a line saying where it is managed. */
function ManagePlus({
  entitlements,
  os,
  storeAvailable,
  testID,
}: {
  entitlements: EntitlementsResponse;
  os: string;
  /** False without a RevenueCat key: the store lines go, the website line stays. */
  storeAvailable: boolean;
  testID: string;
}) {
  const source = entitlements.source;
  if (source === "app_store" || source === "play") {
    if (!storeAvailable) {
      return null;
    }
    const storeOs = source === "app_store" ? "ios" : "android";
    if (os === storeOs) {
      return (
        <Button
          label={source === "app_store" ? PLAN_ACTION.manageAppStore : PLAN_ACTION.manageGooglePlay}
          variant="outline"
          accessibilityRole="link"
          testID={`${testID}-manage`}
          onPress={() => void Linking.openURL(STORE_SUBSCRIPTIONS_URL[storeOs])}
        />
      );
    }
    return (
      <Text color="secondary" testID={`${testID}-other-store`}>
        {source === "app_store" ? PLAN_ACTION.boughtInAppStore : PLAN_ACTION.boughtInGooglePlay}
      </Text>
    );
  }
  return (
    <Text color="secondary" testID={`${testID}-web`}>
      {source === "stripe" ? PLAN_ACTION.stripe : PLAN_ACTION.manual}
    </Text>
  );
}
