/**
 * State and actions for buying Flump Plus in the phone app, for the "Your plan" section. Once the
 * person asks to see the plans (`seePlans`), it loads the store's packages (prices come from the
 * store, already in the person's currency). It buys one, restores earlier purchases, and after
 * either reads `GET /v1/me/entitlements` again so the plan shown is the backend's answer, never the
 * store's.
 *
 * The backend hears of a purchase through RevenueCat's webhook, which can land a moment after the
 * store sheet closes: `refreshEntitlements` reads it again on demand.
 */
import type { EntitlementsResponse } from "@flump/api-contract";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PurchasesPackage } from "react-native-purchases";
import { useApi } from "../../data/ApiProvider";
import { fetchEntitlements } from "../../data/entitlements";
import { queryKeys } from "../../data/queryKeys";
import { plusPurchases } from "./plusPurchases";
import type { PlusPurchases, PurchaseOutcome } from "./plusPurchases";

type PlusPurchaseProblem = "purchaseFailed" | "restoreFailed";

export interface UsePlusPurchaseResult<Pkg = PurchasesPackage> {
  /** False in a build without a RevenueCat key: show no buy button. */
  available: boolean;
  /** The person asked to see the plans. Until then nothing is read from the store. */
  asked: boolean;
  /** The current offering's packages; null until loaded, when unavailable or when reading failed. */
  packages: ReadonlyArray<Pkg> | null;
  /** The plans for two, or null when they are not on sale to this person or not loaded. */
  packagesForTwo: ReadonlyArray<Pkg> | null;
  loading: boolean;
  /** A purchase or restore is under way. */
  busy: boolean;
  problem: PlusPurchaseProblem | null;
  purchase(pkg: Pkg): Promise<PurchaseOutcome>;
  /** True when the store answered. */
  restore(): Promise<boolean>;
  /** Reads `GET /me/entitlements` again; null when it could not be read. */
  refreshEntitlements(): Promise<EntitlementsResponse | null>;
  /** Reads the packages, which gives RevenueCat the person's Flump user id. */
  seePlans(): void;
  reload(): void;
}

export interface PlusPurchaseOptions {
  /** The plan for two is on sale to this person: its prices are read too. */
  forTwo?: boolean;
}

/** The hook for the app, on the app's one RevenueCat instance. */
export function usePlusPurchase(options?: PlusPurchaseOptions): UsePlusPurchaseResult {
  return usePlusPurchaseWith(plusPurchases, options);
}

/** The same hook on a given instance (tests pass a fake). */
export function usePlusPurchaseWith<Pkg>(
  plus: PlusPurchases<Pkg>,
  { forTwo = false }: PlusPurchaseOptions = {},
): UsePlusPurchaseResult<Pkg> {
  const api = useApi();
  const queryClient = useQueryClient();
  const available = plus.isAvailable();
  const [packages, setPackages] = useState<ReadonlyArray<Pkg> | null>(null);
  const [packagesForTwo, setPackagesForTwo] = useState<ReadonlyArray<Pkg> | null>(null);
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<PlusPurchaseProblem | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** The load attempt that last finished: loading while it is behind `attempt`. */
  const [settled, setSettled] = useState(-1);
  const inFlight = useRef(false);

  useEffect(() => {
    if (!available || !asked) {
      return;
    }
    let live = true;
    const load = async () => {
      const one = await plus.getPackages();
      // Without the plans for two the ordinary ones still sell.
      const two = forTwo ? await plus.getPackages(2).catch((): null => null) : null;
      if (live) {
        setPackages(one);
        setPackagesForTwo(two);
      }
    };
    load()
      // Left null: the caller sees no packages once loading ends, and offers reload.
      .catch(() => {})
      .finally(() => {
        if (live) {
          setSettled(attempt);
        }
      });
    return () => {
      live = false;
    };
  }, [available, asked, plus, attempt, forTwo]);

  const refreshEntitlements = useCallback(async () => {
    try {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.entitlements() }),
        // A plan for two bought just now has a second place to offer.
        queryClient.invalidateQueries({ queryKey: queryKeys.plusSharing() }),
      ]);
      const plan = await queryClient.fetchQuery({
        queryKey: queryKeys.entitlements(),
        queryFn: ({ signal }) => fetchEntitlements(api, signal),
        staleTime: 0,
        // One read: the caller decides whether to try again.
        retry: false,
      });
      if (plan.plus) {
        // The profile says whether Plus shows (`plusLook`): the tag and the colours open at once.
        void queryClient.invalidateQueries({ queryKey: queryKeys.userProfile() });
      }
      return plan;
    } catch {
      return null;
    }
  }, [api, queryClient]);

  /** One store action at a time: a double tap must not open the store sheet twice. */
  const exclusive = useCallback(async <T>(fallback: T, run: () => Promise<T>): Promise<T> => {
    if (inFlight.current) {
      return fallback;
    }
    inFlight.current = true;
    setBusy(true);
    try {
      return await run();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, []);

  const purchase = useCallback(
    (pkg: Pkg) =>
      exclusive<PurchaseOutcome>({ kind: "unavailable" }, async () => {
        const outcome = await plus.purchase(pkg);
        setProblem(outcome.kind === "failed" ? "purchaseFailed" : null);
        if (outcome.kind === "purchased") {
          await refreshEntitlements();
        }
        return outcome;
      }),
    [exclusive, plus, refreshEntitlements],
  );

  const restore = useCallback(
    () =>
      exclusive(false, async () => {
        const answered = await plus.restorePurchases();
        setProblem(answered ? null : "restoreFailed");
        if (answered) {
          await refreshEntitlements();
        }
        return answered;
      }),
    [exclusive, plus, refreshEntitlements],
  );

  const seePlans = useCallback(() => {
    // An earlier failed restore is not about what the person just asked for.
    setProblem(null);
    setAsked(true);
  }, []);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  return {
    available,
    asked,
    packages,
    packagesForTwo,
    loading: available && asked && settled !== attempt,
    busy,
    problem,
    purchase,
    restore,
    refreshEntitlements,
    seePlans,
    reload,
  };
}
