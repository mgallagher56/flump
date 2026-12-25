// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { BackendError } from "./backend-error";
import type { BackendErrorKind, RouteErrorPayload } from "./backend-error";
import { actionErrorResponse, throwRouteError } from "./route-error.server";
import { registerStandInSessions } from "./standInSession.server";

type ThrownRouteError = { data: RouteErrorPayload; init: { status: number } };

/** The shape `throwRouteError` throws for a BackendError: `data(payload, { status })`. */
const isThrownRouteError = (value: unknown): value is ThrownRouteError =>
  typeof value === "object" &&
  value !== null &&
  "init" in value &&
  typeof value.init === "object" &&
  value.init !== null &&
  "status" in value.init &&
  typeof value.init.status === "number" &&
  "data" in value &&
  typeof value.data === "object" &&
  value.data !== null &&
  "kind" in value.data &&
  typeof value.data.kind === "string";

/** The route error thrown for `err`, as thrown; anything else thrown is rethrown. */
function caught(err: unknown): ThrownRouteError {
  try {
    throwRouteError(err);
  } catch (error: unknown) {
    if (isThrownRouteError(error)) {
      return error;
    }
    throw error;
  }
  throw new Error("throwRouteError did not throw");
}

/** What `run` threw, as a Response; anything else thrown is rethrown. */
function thrownResponse(run: () => void): Response {
  try {
    run();
  } catch (error: unknown) {
    if (error instanceof Response) {
      return error;
    }
    throw error;
  }
  throw new Error("expected a thrown Response");
}

describe("throwRouteError", () => {
  const cases: Array<[BackendErrorKind, number]> = [
    ["unavailable", 503],
    ["server", 502],
    ["bad-response", 502],
    ["not-found", 404],
    ["forbidden", 403],
    ["rate-limited", 429],
    ["client", 400],
    ["unauthorised", 401],
  ];

  it.each(cases)("maps %s to status %i with a serialisable payload", (kind, status) => {
    const result = caught(new BackendError(kind, "/accounts", status));
    expect(result.init.status).toBe(status);
    expect(result.data).toEqual({ kind, endpoint: "/accounts" });
  });

  it("redirects an erased account (410) to the page that finishes the deletion", () => {
    const thrown = thrownResponse(() =>
      throwRouteError(new BackendError("client", "/accounts", 410)),
    );
    expect(thrown).toBeInstanceOf(Response);
    expect(thrown.status).toBe(302);
    expect(thrown.headers.get("Location")).toBe("/account-deleted?state=pending");
  });

  it("never redirects on unauthorised", () => {
    const result = caught(new BackendError("unauthorised", "/accounts", 401));
    expect(result).not.toBeInstanceOf(Response);
    expect(result.data.kind).toBe("unauthorised");
  });

  it("rethrows a non-BackendError by identity", () => {
    const redirect = new Response(null, { status: 302, headers: { Location: "/login" } });
    expect(() => throwRouteError(redirect)).toThrow(redirect);
    let thrown: unknown;
    try {
      throwRouteError(redirect);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBe(redirect);
    const plain = new Error("boom");
    try {
      throwRouteError(plain);
    } catch (error) {
      expect(error).toBe(plain);
    }
  });

  it("does not leak the base URL, token or cause", () => {
    const err = new BackendError("unavailable", "/accounts", undefined, {
      cause: new Error("connect ECONNREFUSED http://localhost:4000 Bearer secret_token"),
    });
    const serialised = JSON.stringify(caught(err));
    expect(serialised).not.toContain("localhost");
    expect(serialised).not.toContain("secret_token");
  });
});

describe("actionErrorResponse", () => {
  it("keeps the backend status and returns a generic message", () => {
    const res = actionErrorResponse(
      new BackendError("server", "/accounts?token=secret", 503, { cause: "secret body" }),
    );
    expect(res.init?.status).toBe(503);
    expect(res.data.success).toBe(false);
    expect(res.data.error).toMatch(/try again/i);
    expect(JSON.stringify(res.data)).not.toMatch(/secret|accounts/);
  });

  it("uses the exact 401 copy", () => {
    const res = actionErrorResponse(new BackendError("unauthorised", "/x", 401));
    expect(res.data.error).toBe("Your session has ended. Sign in again.");
  });

  it("says an area is closed, not that the record is gone", () => {
    const closed = new BackendError("not-found", "/accounts", 404);
    closed.code = "feature_disabled";
    expect(actionErrorResponse(closed).data.error).toBe(
      "We did not save this because that part of Flump is not open to you yet.",
    );
    const gone = actionErrorResponse(new BackendError("not-found", "/accounts", 404));
    expect(gone.data.error).toBe("We could not find that. It may have been deleted.");
  });

  it("falls back to the kind's status when the backend never answered", () => {
    const res = actionErrorResponse(new BackendError("unavailable", "/accounts"));
    expect(res.init?.status).toBe(503);
  });

  it("rethrows non-BackendErrors by identity", () => {
    const redirect = new Response(null, { status: 302 });
    expect(() => actionErrorResponse(redirect)).toThrow(redirect);
  });
});

const refusal = () => {
  const err = new BackendError("forbidden", "/accounts", 403);
  err.code = "terms_not_accepted";
  return err;
};

describe("terms not accepted (terms acceptance)", () => {
  it("sends a loader's refusal to the terms page, not an error page", () => {
    const thrown = thrownResponse(() => throwRouteError(refusal()));
    expect(thrown.status).toBe(302);
    expect(thrown.headers.get("Location")).toBe("/terms-acceptance");
  });

  it("sends an action's refusal to the terms page, not 'no permission'", () => {
    const thrown = thrownResponse(() => actionErrorResponse(refusal()));
    expect(thrown.headers.get("Location")).toBe("/terms-acceptance");
  });

  it("says a save the example refused was not saved, in the example's own words", () => {
    registerStandInSessions({
      sessionFor: async () => null,
      endingCookie: () => null,
      fetchFor: () => null,
      rootDataFor: async () => null,
      refusalOf: () => "Not saved.",
    });
    const refused = new BackendError("forbidden", "/accounts", 403);
    expect(actionErrorResponse(refused)).toMatchObject({
      data: { success: false, error: "Not saved." },
      init: { status: 403 },
    });
  });

  it("keeps any other 403 an error", () => {
    const other = new BackendError("forbidden", "/accounts", 403);
    other.code = "recent_login_required";
    expect(caught(other).init.status).toBe(403);
  });
});
