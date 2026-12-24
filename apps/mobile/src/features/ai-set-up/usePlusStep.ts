import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { PLAN_ACTION } from "@flump/copy/plan";
import type { StorePlan } from "@flump/copy/plan";
import { useState } from "react";
import type { PlusPlansProps } from "../../components/PlusPlans/PlusPlans";
import type { UsePlusPurchaseResult } from "../plus/usePlusPurchase";
import type { PlusPayment } from "./useAiSetUpVisit";

interface StorePackage {
  readonly packageType: string;
  readonly product: { readonly priceString: string };
}

const PACKAGE_TYPE: ReadonlyArray<readonly [StorePlan, string]> = [
  ["monthly", "MONTHLY"],
  ["annual", "ANNUAL"],
];

export interface PlusStep {
  plans: Omit<PlusPlansProps, "marketingOrigin" | "hasPlus" | "testID" | "os">;
  action: { label: string; pending: boolean; disabled: boolean; onPress: () => void };
}

export function usePlusStep<Pkg extends StorePackage>(
  store: UsePlusPurchaseResult<Pkg>,
  {
    offline,
    payment,
    onPaid,
    onNotPaid,
  }: {
    offline: boolean;
    payment: PlusPayment | null;
    onPaid: (payment: PlusPayment) => void;
    onNotPaid: () => void;
  },
): PlusStep {
  const [wanted, setWanted] = useState<StorePlan>("monthly");
  const [restored, setRestored] = useState(false);
  const [notReady, setNotReady] = useState(false);
  const [buying, setBuying] = useState(false);
  const [checking, setChecking] = useState(false);
  const offers = PACKAGE_TYPE.flatMap(([plan, type]) => {
    const pkg = store.packages?.find((one) => one.packageType === type);
    return pkg ? [{ plan, pkg, price: pkg.product.priceString }] : [];
  });
  const chosen = offers.find(({ plan }) => plan === wanted) ?? offers[0];

  const buy = async () => {
    if (!chosen) {
      return;
    }
    setRestored(false);
    setNotReady(false);
    setBuying(true);
    try {
      const { kind } = await store.purchase(chosen.pkg);
      if (kind === "pending" || kind === "purchased") {
        onPaid(kind);
      }
      setNotReady(kind === "unavailable");
    } finally {
      setBuying(false);
    }
  };
  const restore = async () => {
    setNotReady(false);
    if (await store.restore()) {
      setRestored(true);
      if (payment === "pending") {
        onNotPaid();
      }
    }
  };
  const checkAgain = async () => {
    setChecking(true);
    await store.refreshEntitlements();
    setChecking(false);
  };

  const status = payment
    ? "paying"
    : !store.asked
      ? "notAsked"
      : store.loading
        ? "loading"
        : offers.length === 0
          ? "failed"
          : "ready";
  const actions = {
    notAsked: { label: PLAN_ACTION.seePlans, onPress: () => store.seePlans() },
    loading: { label: AI_SET_UP.before.buy, onPress: () => undefined },
    failed: { label: PLAN_ACTION.retry, onPress: () => store.reload() },
    ready: { label: AI_SET_UP.before.buy, onPress: () => void buy() },
    paying: { label: AI_SET_UP.before.checkAgain, onPress: () => void checkAgain() },
  } as const;
  const notices = { purchased: AI_SET_UP.before.confirming, pending: PLAN_ACTION.pending };
  const problem =
    store.problem === "purchaseFailed"
      ? PLAN_ACTION.purchaseFailed
      : store.problem === "restoreFailed"
        ? PLAN_ACTION.restoreFailed
        : notReady
          ? PLAN_ACTION.storeNotReady
          : null;
  return {
    plans: {
      status,
      prices: offers.map(({ plan, price }) => ({ plan, price })),
      picked: chosen?.plan ?? wanted,
      onPick: setWanted,
      busy: store.busy || offline,
      problem,
      notice: payment ? notices[payment] : restored ? PLAN_ACTION.restored : null,
      onRestore: () => void restore(),
    },
    action: {
      ...actions[status],
      pending: buying || checking,
      disabled: offline || status === "loading" || (store.busy && !buying),
    },
  };
}
