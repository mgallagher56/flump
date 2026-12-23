// @vitest-environment node
import { RouterContextProvider } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { BackendError, kindFromStatus } from "~/services/backend-error";

const backendFetch = vi.fn<(endpoint: string, options: object) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (endpoint: string, options: object) => backendFetch(endpoint, options),
}));
const session = { user: { id: "u1" }, accessToken: "token", headers: undefined };
const refreshAuthSession = vi.fn<(args: object, session: object) => Promise<void>>();
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => session,
  refreshAuthSession: (args: object, from: object) => refreshAuthSession(args, from),
  requireAccessToken: ({ accessToken }: { accessToken: string }) => accessToken,
}));

import { emailChangeAction } from "./emailChange.server";

const post = (fields: Record<string, string>) => {
  const url = "https://app.example/app/profile";
  const args: ActionFunctionArgs = {
    request: new Request(url, { method: "POST", body: new URLSearchParams(fields) }),
    url: new URL(url),
    pattern: "/app/profile",
    params: {},
    context: new RouterContextProvider(),
  };
  return emailChangeAction(args);
};

const refusal = (status: number, code?: string) => {
  const error = new BackendError(kindFromStatus(status), "/user-profile/email-change", status);
  error.code = code;
  return error;
};

describe("emailChangeAction", () => {
  beforeEach(() => {
    backendFetch.mockReset().mockResolvedValue({});
    refreshAuthSession.mockReset().mockResolvedValue(undefined);
  });

  it("asks for a code and leaves the session as it is", async () => {
    const result = await post({ intent: "start-email-change", newEmail: "new@example.com" });
    expect(result.data).toEqual({ step: "start", ok: true });
    expect(backendFetch).toHaveBeenCalledExactlyOnceWith(
      "/user-profile/email-change",
      expect.objectContaining({ method: "POST", body: { newEmail: "new@example.com" } }),
    );
    expect(refreshAuthSession).not.toHaveBeenCalled();
  });

  it("renews the session once the change is made, so every page shows the new address", async () => {
    const result = await post({ intent: "confirm-email-change", code: "123456" });
    expect(result.data).toEqual({ step: "confirm", ok: true });
    expect(backendFetch).toHaveBeenCalledExactlyOnceWith(
      "/user-profile/email-change/confirm",
      expect.objectContaining({ body: { code: "123456" } }),
    );
    expect(refreshAuthSession).toHaveBeenCalledExactlyOnceWith(expect.anything(), session);
  });

  it.each([
    [403, "recent_login_required", "recentLogin"],
    [409, "email_unchanged", "unchanged"],
    [429, "rate_limited", "rateLimited"],
    [503, "service_unavailable", "failed"],
  ])("answers a %i %s as %s", async (status, code, problem) => {
    backendFetch.mockRejectedValue(refusal(status, code));
    const result = await post({ intent: "start-email-change", newEmail: "new@example.com" });
    expect(result.data).toEqual({ step: "start", ok: false, problem });
    expect(result.init?.status).toBe(status);
  });

  it("does not renew the session after a refused code", async () => {
    backendFetch.mockRejectedValue(refusal(422, "email_change_code_refused"));
    const result = await post({ intent: "confirm-email-change", code: "1" });
    expect(result.data).toEqual({ step: "confirm", ok: false, problem: "codeRefused" });
    expect(refreshAuthSession).not.toHaveBeenCalled();
  });

  // React Router runs the loaders again only after an answer below 400.
  it("after a lost answer to the code, has the page load the address now held", async () => {
    backendFetch.mockRejectedValueOnce(refusal(503, "service_unavailable"));
    backendFetch.mockResolvedValueOnce({ email: "new@example.com" });
    const result = await post({ intent: "confirm-email-change", code: "123456" });
    expect(result.data).toEqual({ step: "confirm", ok: false, problem: "failed" });
    expect(result.init?.status).toBe(200);
    expect(refreshAuthSession).toHaveBeenCalledExactlyOnceWith(expect.anything(), session);
  });

  it("leaves the page as it is when Flump cannot be reached at all", async () => {
    backendFetch.mockRejectedValue(new BackendError("unavailable", "/user-profile"));
    const result = await post({ intent: "confirm-email-change", code: "123456" });
    expect(result.data).toEqual({ step: "confirm", ok: false, problem: "failed" });
    expect(result.init?.status).toBe(502);
  });

  it("refuses any other intent without asking the backend", async () => {
    const result = await post({ intent: "delete-account" });
    expect(result.init?.status).toBe(400);
    expect(backendFetch).not.toHaveBeenCalled();
  });
});
