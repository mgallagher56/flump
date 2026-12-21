import { renderHook } from "@testing-library/react-native";
import type { SessionState } from "../auth/sessionMachine";
import { useCountScreenViews } from "./useCountScreenViews";

const mockSegments = jest.fn<Array<string>, []>();
jest.mock("expo-router", () => ({ useSegments: () => mockSegments() }));

/** The session's status, or null for a build with no session (misconfigured). */
let mockStatus: SessionState["status"] | null = "signedIn";
jest.mock("../auth/SessionProvider", () => ({
  useSession: () => (mockStatus === null ? null : { state: { status: mockStatus } }),
}));

describe("useCountScreenViews", () => {
  beforeEach(() => {
    mockStatus = "signedIn";
  });

  it("counts each move to another screen once, by route name, never twice in a row", async () => {
    const count = jest.fn();
    mockSegments.mockReturnValue(["(app)", "(tabs)", "budget"]);
    const { rerender } = await renderHook(() => useCountScreenViews(count));
    await rerender({});
    mockSegments.mockReturnValue(["(app)", "accounts", "[id]"]);
    await rerender({});
    mockSegments.mockReturnValue(["(app)", "(tabs)", "budget"]);
    await rerender({});
    expect(count.mock.calls).toEqual([["/budget"], ["/accounts/:id"], ["/budget"]]);
  });

  it("counts while restored offline, as the signed-in shell shows then", async () => {
    const count = jest.fn();
    mockStatus = "restoredOffline";
    mockSegments.mockReturnValue(["(app)", "(tabs)", "budget"]);
    await renderHook(() => useCountScreenViews(count));
    expect(count.mock.calls).toEqual([["/budget"]]);
  });

  it.each([
    ["(dev)", "gallery"],
    ["(signed-out)", "tools", "index"],
    ["auth", "callback"],
  ])("never counts %s/%s, even signed in", async (...segments) => {
    const count = jest.fn();
    mockSegments.mockReturnValue(segments);
    await renderHook(() => useCountScreenViews(count));
    expect(count.mock.calls).toEqual([[null]]);
  });

  it.each<SessionState["status"] | null>([
    "loading",
    "signedOut",
    "signingIn",
    "sessionEnded",
    "notInvited",
    "termsRequired",
    "signingOut",
    null,
  ])(
    "sends nothing while the session is %s, then counts the screen once signed in",
    async (status) => {
      const count = jest.fn();
      mockStatus = status;
      // Signed out, the gate draws the sign-in screen over the (app) routes.
      mockSegments.mockReturnValue(["(app)", "(tabs)", "index"]);
      const { rerender } = await renderHook(() => useCountScreenViews(count));
      expect(count.mock.calls).toEqual([[null]]);
      mockStatus = "signedIn";
      await rerender({});
      expect(count.mock.calls).toEqual([[null], ["/"]]);
      // Signing out marks the screen as never counted again, so events stop too.
      mockStatus = "signedOut";
      await rerender({});
      expect(count.mock.calls).toEqual([[null], ["/"], [null]]);
    },
  );
});
