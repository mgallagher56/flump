import type { RevenueCatKeySource } from "../../config";
import { memoryPlusCustomerMark } from "../../device/plusCustomerMark";
import type { PlusCustomerMark } from "../../device/plusCustomerMark";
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

function setUp(
  overrides: Partial<PurchasesSdk<FakePackage>> = {},
  mark: PlusCustomerMark = memoryPlusCustomerMark(),
  source: RevenueCatKeySource = keys,
) {
  const sdk = fakeSdk(overrides);
  return { sdk, mark, plus: createPlusPurchases({ sdk, os: "ios", source, mark }) };
}

const failingOnce = () =>
  jest
    .fn<Promise<object>, [string]>()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue({});
const offline = async (): Promise<object> => {
  throw new Error("offline");
};

async function outcomeOf(purchasePackage: PurchasesSdk<FakePackage>["purchasePackage"]) {
  const { plus } = setUp({ purchasePackage });
  await plus.signIn("user_1");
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

  it("never uses a secret key, a test store key or the other store's key", () => {
    for (const key of [["sk", "example"].join("_"), ["test", "example"].join("_"), ANDROID_KEY]) {
      expect(revenueCatApiKey("ios", { EXPO_PUBLIC_REVENUECAT_IOS_KEY: key })).toBeNull();
    }
    expect(revenueCatApiKey("android", { EXPO_PUBLIC_REVENUECAT_ANDROID_KEY: IOS_KEY })).toBeNull();
  });
});

describe("createPlusPurchases", () => {
  it("does nothing at all without a key", async () => {
    const { sdk, plus } = setUp({}, memoryPlusCustomerMark("user_1"), {});
    expect(plus.isAvailable()).toBe(false);
    await plus.signIn("user_1");
    await expect(plus.getPackages()).resolves.toBeNull();
    await expect(plus.purchase(monthly)).resolves.toEqual({ kind: "unavailable" });
    await expect(plus.restorePurchases()).resolves.toBe(false);
    await plus.signOut();
    expect(sdk.configure).not.toHaveBeenCalled();
    expect(sdk.logIn).not.toHaveBeenCalled();
    expect(sdk.logOut).not.toHaveBeenCalled();
  });

  it("never starts the SDK for someone who signs in and out without opening Your plan", async () => {
    const { sdk, mark, plus } = setUp();
    await plus.signIn("user_1");
    await plus.signOut();
    expect(sdk.configure).not.toHaveBeenCalled();
    expect(sdk.logIn).not.toHaveBeenCalled();
    expect(sdk.logOut).not.toHaveBeenCalled();
    await expect(mark.isFor("user_1")).resolves.toBe(false);
  });

  it("gives RevenueCat the id when Your plan reads the packages, once", async () => {
    const { sdk, mark, plus } = setUp();
    await plus.signIn("user_1");
    await expect(plus.getPackages()).resolves.toEqual([monthly]);
    await plus.getPackages();
    expect(sdk.configure).toHaveBeenCalledTimes(1);
    expect(sdk.configure).toHaveBeenCalledWith({ apiKey: IOS_KEY, appUserID: "user_1" });
    expect(sdk.logIn).toHaveBeenCalledTimes(1);
    expect(sdk.logIn).toHaveBeenCalledWith("user_1");
    await expect(mark.isFor("user_1")).resolves.toBe(true);
  });

  it("logs in at sign-in for someone who opened Your plan in an earlier run", async () => {
    const { sdk, plus } = setUp({}, memoryPlusCustomerMark("user_1"));
    await plus.signIn("user_1");
    expect(sdk.logIn).toHaveBeenCalledWith("user_1");
  });

  it("never starts the SDK to sign out, which would contact RevenueCat as a maybe erased user", async () => {
    const { sdk, mark, plus } = setUp({}, memoryPlusCustomerMark("user_1"));
    await plus.signOut();
    expect(sdk.configure).not.toHaveBeenCalled();
    expect(sdk.logOut).not.toHaveBeenCalled();
    await expect(mark.isFor("user_1")).resolves.toBe(false);
  });

  it("starts the SDK as the person signed in, so never as one saved in an earlier run", async () => {
    const { sdk, plus } = setUp({}, memoryPlusCustomerMark("user_1"));
    await plus.signOut();
    await plus.signIn("user_2");
    await plus.getPackages();
    expect(sdk.configure).toHaveBeenCalledTimes(1);
    expect(sdk.configure).toHaveBeenCalledWith({ apiKey: IOS_KEY, appUserID: "user_2" });
  });

  it("gives RevenueCat nobody else's id when the last person's mark could not be cleared", async () => {
    const mark = { ...memoryPlusCustomerMark("user_1"), clear: async () => {} };
    const { sdk, plus } = setUp({}, mark);
    await plus.signIn("user_1");
    await Promise.all([plus.signOut(), plus.signIn("user_2")]);
    expect(sdk.logIn).toHaveBeenCalledTimes(1);
    expect(sdk.logIn).toHaveBeenLastCalledWith("user_1");
  });

  it("forgets the person at sign-out also when RevenueCat never confirmed them", async () => {
    const { sdk, plus } = setUp({ logIn: offline });
    await plus.signIn("user_1");
    await plus.getPackages();
    await plus.signOut();
    expect(sdk.logOut).toHaveBeenCalledTimes(1);
  });

  it("cannot read the packages with nobody signed in", async () => {
    const { sdk, plus } = setUp();
    await expect(plus.getPackages()).rejects.toThrow("nobody is signed in");
    expect(sdk.configure).not.toHaveBeenCalled();
  });

  it("does not send the id of a person who signed out while their mark was stored", async () => {
    const settle: Array<() => void> = [];
    const mark = {
      ...memoryPlusCustomerMark(),
      set: () =>
        new Promise<void>((resolve) => {
          settle.push(resolve);
        }),
    };
    const { sdk, plus } = setUp({}, mark);
    await plus.signIn("user_1");
    const bought = plus.purchase(monthly);
    await new Promise(setImmediate);
    const out = plus.signOut();
    settle[0]?.();
    await out;
    await expect(bought).resolves.toEqual({ kind: "unavailable" });
    expect(sdk.configure).not.toHaveBeenCalled();
    expect(sdk.logIn).not.toHaveBeenCalled();
  });

  it("does not send the id of a person who signed out while their mark was read", async () => {
    const settle: Array<(known: boolean) => void> = [];
    const mark = {
      ...memoryPlusCustomerMark(),
      isFor: () =>
        new Promise<boolean>((resolve) => {
          settle.push(resolve);
        }),
    };
    const { sdk, plus } = setUp({}, mark);
    const signedIn = plus.signIn("user_1");
    await new Promise(setImmediate);
    const out = plus.signOut();
    settle[0]?.(true);
    await Promise.all([signedIn, out]);
    expect(sdk.configure).not.toHaveBeenCalled();
    expect(sdk.logIn).not.toHaveBeenCalled();
  });

  it("refuses to buy or restore with nobody signed in, so no purchase is anonymous", async () => {
    const { sdk, plus } = setUp();
    await expect(plus.purchase(monthly)).resolves.toEqual({ kind: "unavailable" });
    await expect(plus.restorePurchases()).resolves.toBe(false);
    expect(sdk.purchasePackage).not.toHaveBeenCalled();
    expect(sdk.restorePurchases).not.toHaveBeenCalled();
  });

  it("tries a failed logIn again before buying, then buys as that user", async () => {
    const logIn = failingOnce();
    const { sdk, plus } = setUp({ logIn });
    await plus.signIn("user_1");
    await expect(plus.getPackages()).resolves.toEqual([monthly]);
    await expect(plus.purchase(monthly)).resolves.toEqual({ kind: "purchased" });
    expect(logIn.mock.calls).toEqual([["user_1"], ["user_1"]]);
    expect(sdk.purchasePackage).toHaveBeenCalledWith(monthly);
  });

  it("tries a failed logIn again before restoring", async () => {
    const logIn = failingOnce();
    const { sdk, plus } = setUp({ logIn });
    await plus.signIn("user_1");
    await plus.getPackages();
    await expect(plus.restorePurchases()).resolves.toBe(true);
    expect(logIn).toHaveBeenCalledTimes(2);
    expect(sdk.restorePurchases).toHaveBeenCalledTimes(1);
  });

  it("stays unavailable while logIn still fails", async () => {
    const { sdk, plus } = setUp({ logIn: offline });
    await plus.signIn("user_1");
    await expect(plus.purchase(monthly)).resolves.toEqual({ kind: "unavailable" });
    expect(sdk.purchasePackage).not.toHaveBeenCalled();
  });

  it("never buys as an earlier user when logIn for the new one failed", async () => {
    const logIn = jest
      .fn<Promise<object>, [string]>()
      .mockResolvedValueOnce({})
      .mockRejectedValue(new Error("offline"));
    const { sdk, plus } = setUp({ logIn });
    await plus.signIn("user_1");
    await plus.getPackages();
    await plus.signIn("user_2");
    await expect(plus.purchase(monthly)).resolves.toEqual({ kind: "unavailable" });
    expect(logIn).toHaveBeenLastCalledWith("user_2");
    expect(sdk.purchasePackage).not.toHaveBeenCalled();
  });

  it("reads the plans for two from their own offering, and none where there is no such offering", async () => {
    const two: FakePackage = { identifier: "$rc_monthly" };
    const { plus } = setUp({
      getOfferings: async () => ({
        current: { availablePackages: [monthly] },
        all: { two: { availablePackages: [two] } },
      }),
    });
    await plus.signIn("user_1");
    expect((await plus.getPackages(2))?.[0]).toBe(two);
    const without = setUp().plus;
    await without.signIn("user_1");
    await expect(without.getPackages(2)).resolves.toEqual([]);
  });

  it("reads no packages where there is no offering", async () => {
    const { plus } = setUp({ getOfferings: async () => ({ current: null }) });
    await plus.signIn("user_1");
    await expect(plus.getPackages()).resolves.toEqual([]);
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

  it("undoes a logIn still in flight at sign-out before the next person's, even if theirs fails", async () => {
    const order: Array<string> = [];
    const settle: Array<() => void> = [];
    const { mark, plus } = setUp({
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
    await plus.signIn("user_1");
    const first = plus.purchase(monthly);
    // The mark is stored, then the logIn starts.
    await new Promise(setImmediate);
    const out = plus.signOut();
    const next = plus.signIn("user_2");
    const second = plus.purchase(monthly);
    expect(order).toEqual(["in user_1"]);
    settle[0]?.();
    await Promise.all([out, next]);
    await expect(first).resolves.toEqual({ kind: "unavailable" });
    await expect(second).resolves.toEqual({ kind: "unavailable" });
    expect(order).toEqual(["in user_1", "out", "in user_2"]);
    await expect(mark.isFor("user_2")).resolves.toBe(true);
  });

  it("logs the same person in again after a sign-out, before they buy", async () => {
    const logIn = jest.fn<Promise<object>, [string]>().mockResolvedValue({});
    const { plus } = setUp({ logIn });
    await plus.signIn("user_1");
    await plus.getPackages();
    await plus.signOut();
    await plus.signIn("user_1");
    expect(logIn).toHaveBeenCalledTimes(1);
    await expect(plus.purchase(monthly)).resolves.toEqual({ kind: "purchased" });
    expect(logIn).toHaveBeenCalledTimes(2);
  });

  it("never logs in a person who signed out before their turn", async () => {
    const { sdk, plus } = setUp({}, memoryPlusCustomerMark("user_1"));
    await Promise.all([plus.signIn("user_1"), plus.signOut()]);
    expect(sdk.logIn).not.toHaveBeenCalled();
  });

  it("swallows RevenueCat's logOut refusal and clears the mark", async () => {
    const { mark, plus } = setUp({ logOut: offline }, memoryPlusCustomerMark("user_1"));
    await plus.signIn("user_1");
    await expect(plus.signOut()).resolves.toBeUndefined();
    await expect(mark.isFor("user_1")).resolves.toBe(false);
  });

  it("restore answers false when the store failed", async () => {
    const { plus } = setUp({ restorePurchases: offline });
    await plus.signIn("user_1");
    await expect(plus.restorePurchases()).resolves.toBe(false);
  });
});
