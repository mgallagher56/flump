import type { BackendError } from "@flump/api-client";
import { fail, fakeApi } from "./fakeApi";
import { createResetFinancialData } from "./resetFinancialData";

const failing = (status: number, kind: BackendError["kind"], code?: string) => () =>
  fail(kind, status, code);

describe("createResetFinancialData", () => {
  it("sends POST /user-profile/reset-financial-data with confirmation RESET and returns the reset profile", async () => {
    const api = fakeApi({
      "POST /user-profile/reset-financial-data": () => ({
        success: true,
        message: "Financial data has been reset",
        profile: { onboardingCompleted: false, updatedAt: "2026-12-06T12:00:00.000Z" },
      }),
    });
    const outcome = await createResetFinancialData(api.client)();
    expect(outcome).toEqual({
      status: "reset",
      profile: { onboardingCompleted: false, updatedAt: "2026-12-06T12:00:00.000Z" },
    });
    expect(api.calls).toEqual([
      {
        method: "POST",
        path: "/user-profile/reset-financial-data",
        body: { confirmation: "RESET" },
      },
    ]);
  });

  const RESET_ANSWER = {
    success: true,
    message: "Financial data has been reset",
    profile: { onboardingCompleted: false, updatedAt: "2026-12-06T12:00:00.000Z" },
  };

  it("clears what the phone kept once the reset landed, and still reports the reset if that fails", async () => {
    const api = fakeApi({ "POST /user-profile/reset-financial-data": () => RESET_ANSWER });
    const afterReset = jest.fn(async () => {
      throw new Error("busy");
    });
    await expect(createResetFinancialData(api.client, afterReset)()).resolves.toMatchObject({
      status: "reset",
    });
    expect(afterReset).toHaveBeenCalledTimes(1);
    await expect(
      createResetFinancialData(api.client, () => {
        throw new Error("sync");
      })(),
    ).resolves.toMatchObject({ status: "reset" });
  });

  it("leaves what the phone kept alone when the reset did not land", async () => {
    const api = fakeApi({
      "POST /user-profile/reset-financial-data": failing(500, "server"),
    });
    const afterReset = jest.fn(async () => undefined);
    await expect(createResetFinancialData(api.client, afterReset)()).resolves.toEqual({
      status: "failed",
    });
    expect(afterReset).not.toHaveBeenCalled();
  });

  it("ignores extra fields from a newer backend on success", async () => {
    const api = fakeApi({
      "POST /user-profile/reset-financial-data": () => ({
        success: true,
        message: "Reset done",
        profile: { onboardingCompleted: false, extraField: 42 },
        extraEnvelope: true,
      }),
    });
    expect(await createResetFinancialData(api.client)()).toEqual({
      status: "reset",
      profile: { onboardingCompleted: false, extraField: 42 },
    });
  });

  it.each([
    [
      "403 recent_login_required",
      failing(403, "forbidden", "recent_login_required"),
      { status: "recentLoginRequired" },
    ],
    ["429, as web: failed", failing(429, "rate-limited"), { status: "failed" }],
    ["a time-out or lost connection", () => fail("unavailable"), { status: "noAnswer" }],
    [
      "a 403 with another code",
      failing(403, "forbidden", "terms_not_accepted"),
      { status: "failed" },
    ],
    ["a 500", failing(500, "server"), { status: "failed" }],
    ["a bad body", failing(200, "bad-response"), { status: "failed" }],
  ] as const)("%s maps cleanly", async (_name, route, expected) => {
    const api = fakeApi({ "POST /user-profile/reset-financial-data": route });
    expect(await createResetFinancialData(api.client)()).toEqual(expected);
  });

  it("returns failed when a non-BackendError is thrown", async () => {
    const api = fakeApi({
      "POST /user-profile/reset-financial-data": () => {
        throw new TypeError("unexpected");
      },
    });
    expect(await createResetFinancialData(api.client)()).toEqual({ status: "failed" });
  });
});
