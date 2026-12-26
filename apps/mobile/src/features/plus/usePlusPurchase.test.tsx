import type { EntitlementsResponse } from "@flump/api-contract";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { queryKeys } from "../../data/queryKeys";
import type { PlusPurchases, PurchaseOutcome } from "./plusPurchases";
import { usePlusPurchase, usePlusPurchaseWith } from "./usePlusPurchase";

jest.mock("react-native-purchases", () => ({ __esModule: true, default: {} }));

interface FakePackage {
  identifier: string;
}
const annual: FakePackage = { identifier: "$rc_annual" };
const PLUS = {
  plus: true,
  until: "2027-12-20T10:00:00.000Z",
  source: "app_store",
  shared: false,
} as const;
const FREE = { plus: false, until: null, source: null, shared: false } as const;

function fakePlus(overrides: Partial<PlusPurchases<FakePackage>> = {}) {
  return {
    isAvailable: jest.fn(() => true),
    signIn: jest.fn(async () => {}),
    signOut: jest.fn(async () => {}),
    getPackages: jest.fn(async () => [annual]),
    purchase: jest.fn(async (): Promise<PurchaseOutcome> => ({ kind: "purchased" })),
    restorePurchases: jest.fn(async () => true),
    ...overrides,
  } satisfies PlusPurchases<FakePackage>;
}

function setUp(entitlements: FakeRoute = () => PLUS) {
  const api = fakeApi({ "GET /me/entitlements": entitlements });
  const queryClient = testQueryClient();
  const wrapper = ({ children }: { children: ReactElement }) =>
    withApi(children, api.client, queryClient).ui;
  const entitlementReads = () => api.calls.filter((c) => c.path === "/me/entitlements").length;
  return { api, queryClient, wrapper, entitlementReads };
}

describe("usePlusPurchase", () => {
  beforeEach(() => jest.useRealTimers());

  it("the app's own instance is unavailable in a build without RevenueCat keys", async () => {
    const { wrapper } = setUp();
    const { result } = await renderHook(() => usePlusPurchase(), { wrapper });
    expect(result.current.available).toBe(false);
    expect(result.current.packages).toBeNull();
  });

  it("loads the store's packages", async () => {
    const { wrapper } = setUp();
    const plus = fakePlus();
    const { result } = await renderHook(() => usePlusPurchaseWith(plus), { wrapper });
    await act(async () => result.current.seePlans());
    expect(result.current.available).toBe(true);
    await waitFor(() => expect(result.current.packages).toEqual([annual]));
    expect(result.current.loading).toBe(false);
    expect(result.current.problem).toBeNull();
  });

  it("still sells the plans for one when the plans for two cannot be read", async () => {
    const { wrapper } = setUp();
    const plus = fakePlus({
      getPackages: jest.fn(async (people?: 1 | 2) => {
        if (people === 2) {
          throw new Error("no such offering");
        }
        return [annual];
      }),
    });
    const { result } = await renderHook(() => usePlusPurchaseWith(plus, { forTwo: true }), {
      wrapper,
    });
    await act(async () => result.current.seePlans());
    await waitFor(() => expect(result.current.packages).toEqual([annual]));
    expect(plus.getPackages).toHaveBeenCalledWith(2);
    expect(result.current.packagesForTwo).toBeNull();
    expect(result.current.problem).toBeNull();
  });

  it("is unavailable, loads nothing and buys nothing without a RevenueCat key", async () => {
    const { wrapper } = setUp();
    const plus = fakePlus({ isAvailable: jest.fn(() => false) });
    const { result } = await renderHook(() => usePlusPurchaseWith(plus), { wrapper });
    expect(result.current.available).toBe(false);
    expect(result.current.loading).toBe(false);
    expect(result.current.packages).toBeNull();
    expect(plus.getPackages).not.toHaveBeenCalled();
  });

  it("reads no packages, and so gives RevenueCat no id, until the plans are asked for", async () => {
    const { wrapper } = setUp();
    const plus = fakePlus();
    const { result } = await renderHook(() => usePlusPurchaseWith(plus), { wrapper });
    expect(result.current.available).toBe(true);
    expect(result.current.asked).toBe(false);
    expect(result.current.loading).toBe(false);
    expect(plus.getPackages).not.toHaveBeenCalled();
  });

  it("ends loading with no packages when the store cannot be read, and reload tries again", async () => {
    const { wrapper } = setUp();
    const getPackages = jest
      .fn<Promise<ReadonlyArray<FakePackage> | null>, []>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce([annual]);
    const plus = fakePlus({ getPackages });
    const { result } = await renderHook(() => usePlusPurchaseWith(plus), { wrapper });
    await act(async () => result.current.seePlans());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.packages).toBeNull();
    await act(async () => result.current.reload());
    await waitFor(() => expect(result.current.packages).toEqual([annual]));
    expect(result.current.problem).toBeNull();
  });

  it("reads GET /me/entitlements again after a purchase and caches the answer", async () => {
    const { wrapper, queryClient, entitlementReads } = setUp();
    const plus = fakePlus();
    const { result } = await renderHook(() => usePlusPurchaseWith(plus), { wrapper });
    let outcome: PurchaseOutcome | undefined;
    await act(async () => {
      outcome = await result.current.purchase(annual);
    });
    expect(outcome).toEqual({ kind: "purchased" });
    expect(plus.purchase).toHaveBeenCalledWith(annual);
    expect(entitlementReads()).toBe(1);
    expect(queryClient.getQueryData(queryKeys.entitlements())).toEqual(PLUS);
  });

  it("does not read entitlements after a cancel, and flags a failed purchase", async () => {
    const { wrapper, entitlementReads } = setUp();
    const purchase = jest
      .fn<Promise<PurchaseOutcome>, [FakePackage]>()
      .mockResolvedValueOnce({ kind: "cancelled" })
      .mockResolvedValueOnce({ kind: "failed" });
    const plus = fakePlus({ purchase });
    const { result } = await renderHook(() => usePlusPurchaseWith(plus), { wrapper });
    await act(async () => {
      await result.current.purchase(annual);
    });
    expect(result.current.problem).toBeNull();
    await act(async () => {
      await result.current.purchase(annual);
    });
    expect(result.current.problem).toBe("purchaseFailed");
    expect(entitlementReads()).toBe(0);
  });

  it("opens the store once when purchase is tapped twice at once", async () => {
    const { wrapper } = setUp();
    const plus = fakePlus();
    const { result } = await renderHook(() => usePlusPurchaseWith(plus), { wrapper });
    let outcomes: Array<PurchaseOutcome> = [];
    await act(async () => {
      outcomes = await Promise.all([
        result.current.purchase(annual),
        result.current.purchase(annual),
      ]);
    });
    expect(plus.purchase).toHaveBeenCalledTimes(1);
    expect(outcomes).toEqual([{ kind: "purchased" }, { kind: "unavailable" }]);
    expect(result.current.busy).toBe(false);
  });

  it("restore reads entitlements again when the store answered, and flags a failed restore", async () => {
    const { wrapper, entitlementReads } = setUp(() => FREE);
    const restorePurchases = jest
      .fn<Promise<boolean>, []>()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    const plus = fakePlus({ restorePurchases });
    const { result } = await renderHook(() => usePlusPurchaseWith(plus), { wrapper });
    await act(async () => {
      expect(await result.current.restore()).toBe(true);
    });
    expect(entitlementReads()).toBe(1);
    await act(async () => {
      expect(await result.current.restore()).toBe(false);
    });
    expect(result.current.problem).toBe("restoreFailed");
    expect(entitlementReads()).toBe(1);
  });

  it("reads the profile again once Plus is on, so the tag and colours open at once", async () => {
    const plan: { now: EntitlementsResponse } = { now: FREE };
    const { queryClient, wrapper } = setUp(() => plan.now);
    queryClient.setQueryData(queryKeys.userProfile(), { plusLook: false });
    const isStale = () => queryClient.getQueryState(queryKeys.userProfile())?.isInvalidated;
    const { result } = await renderHook(() => usePlusPurchaseWith(fakePlus()), { wrapper });
    await act(async () => void (await result.current.refreshEntitlements()));
    expect(isStale()).toBe(false);
    plan.now = PLUS;
    await act(async () => void (await result.current.refreshEntitlements()));
    expect(isStale()).toBe(true);
  });

  it("refreshEntitlements answers null when the backend cannot be reached", async () => {
    const { wrapper } = setUp(() => fail("unavailable"));
    const plus = fakePlus();
    const { result } = await renderHook(() => usePlusPurchaseWith(plus), { wrapper });
    let answer: EntitlementsResponse | null | "unset" = "unset";
    await act(async () => {
      answer = await result.current.refreshEntitlements();
    });
    expect(answer).toBeNull();
  });
});
