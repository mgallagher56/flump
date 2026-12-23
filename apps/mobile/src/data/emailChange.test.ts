import { createConfirmEmailChange, createStartEmailChange } from "./emailChange";
import { fail, fakeApi } from "./fakeApi";

const START = "POST /user-profile/email-change";
const CONFIRM = "POST /user-profile/email-change/confirm";

describe("changing the sign-in email", () => {
  it("sends the new address, and takes an answer from a newer backend", async () => {
    const api = fakeApi({ [START]: () => ({ expiresAt: null, somethingNew: true }) });
    await expect(createStartEmailChange(api.client)("new@example.com")).resolves.toEqual({
      ok: true,
    });
    expect(api.calls).toEqual([
      { method: "POST", path: "/user-profile/email-change", body: { newEmail: "new@example.com" } },
    ]);
  });

  it("sends the code and answers the address now held", async () => {
    const api = fakeApi({ [CONFIRM]: () => ({ email: "new@example.com" }) });
    await expect(createConfirmEmailChange(api.client)("123456")).resolves.toEqual({
      ok: true,
      email: "new@example.com",
    });
    expect(api.calls[0]?.body).toEqual({ code: "123456" });
  });

  it.each([
    [403, "forbidden", "recent_login_required", "recentLogin"],
    [409, "client", "email_unchanged", "unchanged"],
    [503, "unavailable", undefined, "failed"],
  ] as const)("reads a %i %s %s as %s", async (status, kind, code, problem) => {
    const api = fakeApi({ [START]: () => fail(kind, status, code) });
    await expect(createStartEmailChange(api.client)("new@example.com")).resolves.toEqual({
      ok: false,
      problem,
    });
  });
});
