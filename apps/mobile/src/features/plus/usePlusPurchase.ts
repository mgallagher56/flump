/**
 * State and actions for buying Flump Plus in the phone app, for the "Your plan" section. It loads
 * the store's packages (prices come from the store, already in the person's currency), buys one,
 * restores earlier purchases, and after either reads `GET /v1/me/entitlements` again so the plan
 * shown is the backend's answer, never the store's.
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

type PlusPurchaseProblem = "loadFailed" | "purchaseFailed" | "restoreFailed";

export interface UsePlusPurchaseResult<Pkg = PurchasesPackage> {
  /** False in a build without a RevenueCat key: show no buy button. */
  available: boolean;
  /** The current offering's packages; null until loaded or when unavailable. */
  packages: ReadonlyArray<Pkg> | null;
  loading: boolean;
  /** A purchase or restore is under way. */
  busy: boolean;
  problem: PlusPurchaseProblem | null;
  purchase(pkg: Pkg): Promise<PurchaseOutcome>;
  /** True when the store answered. */
  restore(): Promise<boolean>;
  /** Reads `GET /me/entitlements` again; null when it could not be read. */
  refreshEntitlements(): Promise<EntitlementsResponse | null>;
  reload(): void;
}

/**
 * The hook for the app, on the app's one RevenueCat instance. `forSale` false: the person has Plus,
 * so the packages are not read and RevenueCat is not given their id.
 */
export function usePlusPurchase(forSale = true): UsePlusPurchaseResult {
  return usePlusPurchaseWith(plusPurchases, forSale);
}

/** The same hook on a given instance (tests pass a fake). */
export function usePlusPurchaseWith<Pkg>(
  plus: PlusPurchases<Pkg>,
  forSale = true,
): UsePlusPurchaseResult<Pkg> {
  const api = useApi();
  const queryClient = useQueryClient();
  const available = plus.isAvailable();
  const [packages, setPackages] = useState<ReadonlyArray<Pkg> | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<PlusPurchaseProblem | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** The load attempt that last finished: loading while it is behind `attempt`. */
  const [settled, setSettled] = useState(-1);
  const inFlight = useRef(false);

  useEffect(() => {
    if (!available || !forSale) {
      return;
    }
    let live = true;
    plus
      .getPackages()
      .then((found) => {
        if (live) {
          setPackages(found);
          setProblem(null);
        }
      })
      .catch(() => {
        if (live) {
          setProblem("loadFailed");
        }
      })
      .finally(() => {
        if (live) {
          setSettled(attempt);
        }
      });
    return () => {
      live = false;
    };
  }, [available, forSale, plus, attempt]);

  const refreshEntitlements = useCallback(async () => {
    try {
      await queryClient.invalidateQueries({ queryKey: queryKeys.entitlements() });
      return await queryClient.fetchQuery({
        queryKey: queryKeys.entitlements(),
        queryFn: ({ signal }) => fetchEntitlements(api, signal),
        staleTime: 0,
        // One read: the caller decides whether to try again.
        retry: false,
      });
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

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  return {
    available,
    packages,
    loading: available && forSale && settled !== attempt,
    busy,
    problem,
    purchase,
    restore,
    refreshEntitlements,
    reload,
  };
}
