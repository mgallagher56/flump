import { renderHook } from "@testing-library/react-native";
import type { SessionState } from "../../auth/sessionMachine";
import { flumpUserIdFromToken, usePlusIdentity } from "./usePlusIdentity";

jest.mock("react-native-purchases", () => ({ __esModule: true, default: {} }));

const base64Url = (value: unknown) =>
  Buffer.from(JSON.stringify(value))
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
const tokenFor = (sub: unknown) =>
  [base64Url({ alg: "none" }), base64Url({ sub }), "sig"].join(".");

function fakePlus(available = true) {
  return {
    isAvailable: jest.fn(() => available),
    signIn: jest.fn(async () => {}),
    signOut: jest.fn(async () => {}),
  };
}

describe("flumpUserIdFromToken", () => {
  it("reads the sub claim and refuses a missing or non-string one", () => {
    expect(flumpUserIdFromToken(tokenFor("user_01ABC"))).toBe("user_01ABC");
    expect(flumpUserIdFromToken(tokenFor(42))).toBeNull();
    expect(flumpUserIdFromToken(tokenFor(""))).toBeNull();
    expect(flumpUserIdFromToken("not-a-jwt")).toBeNull();
    expect(flumpUserIdFromToken(null)).toBeNull();
  });
});

const token = tokenFor("user_01ABC");
const getToken = () => token;

describe("usePlusIdentity", () => {
  it("passes on the Flump user id once signed in, and nobody once signed out", async () => {
    const plus = fakePlus();
    const { rerender } = await renderHook(
      ({ status }: { status: SessionState["status"] }) => usePlusIdentity(status, getToken, plus),
      { initialProps: { status: "loading" } },
    );
    expect(plus.signIn).not.toHaveBeenCalled();
    expect(plus.signOut).not.toHaveBeenCalled();

    await rerender({ status: "signedIn" });
    expect(plus.signIn).toHaveBeenCalledWith("user_01ABC");

    await rerender({ status: "signingOut" });
    expect(plus.signOut).not.toHaveBeenCalled();
    await rerender({ status: "signedOut" });
    expect(plus.signOut).toHaveBeenCalledTimes(1);
  });

  it.each(["signedOut", "sessionEnded", "accountDeleted", "deletionPending"] as const)(
    "tells RevenueCat to forget the person when opened %s",
    async (status) => {
      const plus = fakePlus();
      await renderHook(() => usePlusIdentity(status, () => token, plus));
      expect(plus.signOut).toHaveBeenCalledTimes(1);
    },
  );

  it("does nothing in a build without a RevenueCat key", async () => {
    const plus = fakePlus(false);
    await renderHook(() => usePlusIdentity("signedIn", () => token, plus));
    expect(plus.signIn).not.toHaveBeenCalled();
  });

  it("does not pass on a sign-in without a readable user id", async () => {
    const plus = fakePlus();
    await renderHook(() => usePlusIdentity("signedIn", () => null, plus));
    expect(plus.signIn).not.toHaveBeenCalled();
  });
});
