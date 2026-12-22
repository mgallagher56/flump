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
    logIn: jest.fn(async () => {}),
    logOut: jest.fn(async () => {}),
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
  it("logs in with the Flump user id once signed in, and out once signed out", async () => {
    const plus = fakePlus();
    const { rerender } = await renderHook(
      ({ status }: { status: SessionState["status"] }) => usePlusIdentity(status, getToken, plus),
      { initialProps: { status: "loading" } },
    );
    expect(plus.logIn).not.toHaveBeenCalled();
    expect(plus.logOut).not.toHaveBeenCalled();

    await rerender({ status: "signedIn" });
    expect(plus.logIn).toHaveBeenCalledWith("user_01ABC");

    await rerender({ status: "signingOut" });
    expect(plus.logOut).not.toHaveBeenCalled();
    await rerender({ status: "signedOut" });
    expect(plus.logOut.mock.calls).toEqual([[{ forgetSaved: true }]]);
  });

  it("does not start the SDK when the app opens signed out", async () => {
    const plus = fakePlus();
    const { rerender } = await renderHook(
      ({ status }: { status: SessionState["status"] }) => usePlusIdentity(status, getToken, plus),
      { initialProps: { status: "loading" } },
    );
    await rerender({ status: "signedOut" });
    expect(plus.logOut.mock.calls).toEqual([[{ forgetSaved: false }]]);
  });

  it.each(["sessionEnded", "accountDeleted", "deletionPending"] as const)(
    "forgets a saved id too on %s",
    async (status) => {
      const plus = fakePlus();
      await renderHook(() => usePlusIdentity(status, () => token, plus));
      expect(plus.logOut.mock.calls).toEqual([[{ forgetSaved: true }]]);
    },
  );

  it("does nothing in a build without a RevenueCat key", async () => {
    const plus = fakePlus(false);
    await renderHook(() => usePlusIdentity("signedIn", () => token, plus));
    expect(plus.logIn).not.toHaveBeenCalled();
  });

  it("does not log in without a readable user id", async () => {
    const plus = fakePlus();
    await renderHook(() => usePlusIdentity("signedIn", () => null, plus));
    expect(plus.logIn).not.toHaveBeenCalled();
  });
});
