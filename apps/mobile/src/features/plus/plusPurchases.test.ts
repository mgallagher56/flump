import { createPlusPurchases, revenueCatApiKey } from "./plusPurchases";
import type { PurchasesSdk } from "./plusPurchases";

jest.mock("react-native-purchases", () => ({ __esModule: true, default: {} }));

const IOS_KEY = ["appl", "test", "ios"].join("_");
const ANDROID_KEY = ["goog", "test", "android"].join("_");
const keys = {
  EXPO_PUBLIC_REVENUECAT_IOS_KEY: IOS_KEY,
  EXPO_PUBLIC_REVENUECAT_ANDROID_KEY: ANDROID_KEY,
};
/** A stand-in for a store package: the wrapper only passes it through. */
interface FakePackage {
  identifier: string;
}
const monthly: FakePackage = { identifier: "$rc_monthly" };

function fakeSdk(overrides: Partial<PurchasesSdk<FakePackage>> = {}) {
  const sdk = {
    configure: jest.fn(),
    logIn: jest.fn(async () => ({})),
    logOut: jest.fn(async () => ({})),
    getOfferings: jest.fn(async () => ({ current: { availablePackages: [monthly] } })),
    purchasePackage: jest.fn(async () => ({})),
    restorePurchases: jest.fn(async () => ({})),
    ...overrides,
  };
  return sdk;
}

async function outcomeOf(purchasePackage: PurchasesSdk<FakePackage>["purchasePackage"]) {
  const plus = createPlusPurchases({ sdk: fakeSdk({ purchasePackage }), os: "ios", source: keys });
  await plus.logIn("user_1");
  return plus.purchase(monthly);
}

describe("revenueCatApiKey", () => {
  it("picks the platform's key and treats blank or other platforms as none", () => {
    expect(revenueCatApiKey("ios", keys)).toBe(IOS_KEY);
    expect(revenueCatApiKey("android", keys)).toBe(ANDROID_KEY);
    expect(revenueCatApiKey("ios", { EXPO_PUBLIC_REVENUECAT_IOS_KEY: "  " })).toBeNull();
    expect(revenueCatApiKey("android", { EXPO_PUBLIC_REVENUECAT_IOS_KEY: IOS_KEY })).toBeNull();
    expect(revenueCatApiKey("web", keys)).toBeNull();
  });
});

describe("createPlusPurchases", () => {
  it("does nothing at all without a key", async () => {
    const sdk = fakeSdk();
    const plus = createPlusPurchases({ sdk, os: "ios", source: {} });
    expect(plus.isAvailable()).toBe(false);
    expect(plus.configure()).toBe(false);
    await plus.logIn("user_1");
    await expect(plus.getPackages()).resolves.toBeNull();
    await expect(plus.purchase(monthly)).resolves.toEqual({ kind: "unavailable" });
    await expect(plus.restorePurchases()).resolves.toBe(false);
    await plus.logOut();
    expect(sdk.configure).not.toHaveBeenCalled();
    expect(sdk.logIn).not.toHaveBeenCalled();
    expect(sdk.purchasePackage).not.toHaveBeenCalled();
  });

  it("configures once with the platform key and logs in once per user", async () => {
    const sdk = fakeSdk();
    const plus = createPlusPurchases({ sdk, os: "android", source: keys });
    await plus.logIn("user_1");
    await plus.logIn("user_1");
    expect(sdk.configure).toHaveBeenCalledTimes(1);
    expect(sdk.configure).toHaveBeenCalledWith({ apiKey: ANDROID_KEY });
    expect(sdk.logIn).toHaveBeenCalledTimes(1);
    expect(sdk.logIn).toHaveBeenCalledWith("user_1");
    expect(plus.currentUserId()).toBe("user_1");
    await plus.logIn("user_2");
    expect(sdk.logIn).toHaveBeenLastCalledWith("user_2");
  });

  it("refuses to buy or restore before logIn, so no purchase is anonymous", async () => {
    const sdk = fakeSdk();
    const plus = createPlusPurchases({ sdk, os: "ios", source: keys });
    await expect(plus.purchase(monthly)).resolves.toEqual({ kind: "unavailable" });
    await expect(plus.restorePurchases()).resolves.toBe(false);
    expect(sdk.purchasePackage).not.toHaveBeenCalled();
    expect(sdk.restorePurchases).not.toHaveBeenCalled();
  });

  it("tries a failed logIn again before buying, then buys as that user", async () => {
    const logIn = jest
      .fn<Promise<object>, [string]>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue({});
    const sdk = fakeSdk({ logIn });
    const plus = createPlusPurchases({ sdk, os: "ios", source: keys });
    await expect(plus.logIn("user_1")).rejects.toThrow("offline");
    expect(plus.currentUserId()).toBeNull();
    await expect(plus.purchase(monthly)).resolves.toEqual({ kind: "purchased" });
    expect(logIn).toHaveBeenCalledTimes(2);
    expect(logIn).toHaveBeenLastCalledWith("user_1");
    expect(sdk.purchasePackage).toHaveBeenCalledWith(monthly);
    expect(plus.currentUserId()).toBe("user_1");
  });

  it("tries a failed logIn again before restoring", async () => {
    const logIn = jest
      .fn<Promise<object>, [string]>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue({});
    const sdk = fakeSdk({ logIn });
    const plus = createPlusPurchases({ sdk, os: "ios", source: keys });
    await expect(plus.logIn("user_1")).rejects.toThrow("offline");
    await expect(plus.restorePurchases()).resolves.toBe(true);
    expect(logIn).toHaveBeenCalledTimes(2);
    expect(sdk.restorePurchases).toHaveBeenCalledTimes(1);
  });

  it("stays unavailable while the logIn retry still fails", async () => {
    const sdk = fakeSdk({
      logIn: jest.fn(async () => {
        throw new Error("offline");
      }),
    });
    const plus = createPlusPurchases({ sdk, os: "ios", source: keys });
    await expect(plus.logIn("user_1")).rejects.toThrow("offline");
    await expect(plus.purchase(monthly)).resolves.toEqual({ kind: "unavailable" });
    expect(sdk.logIn).toHaveBeenCalledTimes(2);
    expect(sdk.purchasePackage).not.toHaveBeenCalled();
  });

  it("never buys as an earlier user when logIn for the new one failed", async () => {
    const logIn = jest
      .fn<Promise<object>, [string]>()
      .mockResolvedValueOnce({})
      .mockRejectedValue(new Error("offline"));
    const sdk = fakeSdk({ logIn });
    const plus = createPlusPurchases({ sdk, os: "ios", source: keys });
    await plus.logIn("user_1");
    await expect(plus.logIn("user_2")).rejects.toThrow("offline");
    await expect(plus.purchase(monthly)).resolves.toEqual({ kind: "unavailable" });
    expect(logIn).toHaveBeenLastCalledWith("user_2");
    expect(sdk.purchasePackage).not.toHaveBeenCalled();
  });

  it("does not retry logIn after sign-out", async () => {
    const sdk = fakeSdk({
      logIn: jest.fn(async () => {
        throw new Error("offline");
      }),
    });
    const plus = createPlusPurchases({ sdk, os: "ios", source: keys });
    await expect(plus.logIn("user_1")).rejects.toThrow("offline");
    await plus.logOut();
    await expect(plus.purchase(monthly)).resolves.toEqual({ kind: "unavailable" });
    expect(sdk.logIn).toHaveBeenCalledTimes(1);
  });

  it("reads the current offering's packages", async () => {
    const plus = createPlusPurchases({ sdk: fakeSdk(), os: "ios", source: keys });
    await expect(plus.getPackages()).resolves.toEqual([monthly]);
    const none = createPlusPurchases({
      sdk: fakeSdk({
        getOfferings: async () => ({ current: null }),
      }),
      os: "ios",
      source: keys,
    });
    await expect(none.getPackages()).resolves.toEqual([]);
  });

  it("tells a purchase, a cancel, a pending payment and a failure apart", async () => {
    await expect(outcomeOf(async () => ({}))).resolves.toEqual({ kind: "purchased" });
    await expect(
      outcomeOf(async () => {
        throw Object.assign(new Error("x"), { userCancelled: true, code: "1" });
      }),
    ).resolves.toEqual({ kind: "cancelled" });
    await expect(
      outcomeOf(async () => {
        throw Object.assign(new Error("x"), { userCancelled: false, code: "20" });
      }),
    ).resolves.toEqual({ kind: "pending" });
    await expect(
      outcomeOf(async () => {
        throw Object.assign(new Error("x"), { userCancelled: false, code: "2" });
      }),
    ).resolves.toEqual({ kind: "failed" });
  });

  it("starts the SDK to forget an id saved in an earlier run only when told to", async () => {
    const sdk = fakeSdk();
    const plus = createPlusPurchases({ sdk, os: "ios", source: keys });
    await plus.logOut();
    expect(sdk.configure).not.toHaveBeenCalled();
    await plus.logOut({ forgetSaved: true });
    expect(sdk.configure).toHaveBeenCalledTimes(1);
    expect(sdk.logOut).toHaveBeenCalledTimes(1);

    const noKey = fakeSdk();
    await createPlusPurchases({ sdk: noKey, os: "ios", source: {} }).logOut({ forgetSaved: true });
    expect(noKey.logOut).not.toHaveBeenCalled();
  });

  it("undoes a logIn still in flight at sign-out before the next person's, even if theirs fails", async () => {
    const order: Array<string> = [];
    const settle: Array<() => void> = [];
    const sdk = fakeSdk({
      logIn: async (id) => {
        order.push(`in ${id}`);
        if (id === "user_2") {
          throw new Error("offline");
        }
        await new Promise<void>((resolve) => {
          settle.push(resolve);
        });
        return {};
      },
      logOut: async () => {
        order.push("out");
        return {};
      },
    });
    const plus = createPlusPurchases({ sdk, os: "ios", source: keys });
    const first = plus.logIn("user_1");
    await Promise.resolve();
    const out = plus.logOut();
    const second = plus.logIn("user_2");
    expect(order).toEqual(["in user_1"]);
    settle[0]?.();
    await Promise.all([first, out, expect(second).rejects.toThrow("offline")]);
    expect(order).toEqual(["in user_1", "out", "in user_2"]);
    expect(plus.currentUserId()).toBeNull();
  });

  it("logs the same person in again after a sign-out, before they buy", async () => {
    const sdk = fakeSdk();
    const plus = createPlusPurchases({ sdk, os: "ios", source: keys });
    await plus.logIn("user_1");
    await plus.logOut();
    await plus.logIn("user_1");
    await expect(plus.purchase(monthly)).resolves.toEqual({ kind: "purchased" });
    expect(sdk.logIn).toHaveBeenCalledTimes(2);
    expect(sdk.logIn).toHaveBeenLastCalledWith("user_1");
  });

  it("never logs in a person who signed out before their turn", async () => {
    const sdk = fakeSdk();
    const plus = createPlusPurchases({ sdk, os: "ios", source: keys });
    await Promise.all([plus.logIn("user_1"), plus.logOut()]);
    expect(sdk.logIn).not.toHaveBeenCalled();
    expect(sdk.logOut).not.toHaveBeenCalled();
  });

  it("logs out only after a logIn, and swallows RevenueCat's anonymous logOut refusal", async () => {
    const sdk = fakeSdk({
      logOut: jest.fn(async () => {
        throw new Error("anonymous");
      }),
    });
    const plus = createPlusPurchases({ sdk, os: "ios", source: keys });
    await plus.logOut();
    expect(sdk.logOut).not.toHaveBeenCalled();
    await plus.logIn("user_1");
    await expect(plus.logOut()).resolves.toBeUndefined();
    expect(sdk.logOut).toHaveBeenCalledTimes(1);
    expect(plus.currentUserId()).toBeNull();
  });

  it("restore answers true when the store answered and false when it failed", async () => {
    const ok = createPlusPurchases({ sdk: fakeSdk(), os: "ios", source: keys });
    await ok.logIn("user_1");
    await expect(ok.restorePurchases()).resolves.toBe(true);
    const bad = createPlusPurchases({
      sdk: fakeSdk({
        restorePurchases: async () => {
          throw new Error("store");
        },
      }),
      os: "ios",
      source: keys,
    });
    await bad.logIn("user_1");
    await expect(bad.restorePurchases()).resolves.toBe(false);
  });
});
