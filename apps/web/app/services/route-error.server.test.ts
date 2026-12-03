// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { BackendError } from "./backend-error";
import type { BackendErrorKind, RouteErrorPayload } from "./backend-error";
import { actionErrorResponse, throwRouteError } from "./route-error.server";

function caught(err: unknown): { data: RouteErrorPayload; init: { status: number } } {
  try {
    throwRouteError(err);
  } catch (error) {
    return error as never;
  }
  throw new Error("throwRouteError did not throw");
}

describe("throwRouteError", () => {
  const cases: Array<[BackendErrorKind, number]> = [
    ["unavailable", 503],
    ["server", 502],
    ["bad-response", 502],
    ["not-found", 404],
    ["forbidden", 403],
    ["not-invited", 403],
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
    let thrown: unknown;
    try {
      throwRouteError(new BackendError("client", "/accounts", 410));
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).status).toBe(302);
    expect((thrown as Response).headers.get("Location")).toBe("/account-deleted?state=pending");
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
    const res: any = actionErrorResponse(
      new BackendError("server", "/accounts?token=secret", 503, { cause: "secret body" }),
    );
    expect(res.init.status).toBe(503);
    expect(res.data.success).toBe(false);
    expect(res.data.error).toMatch(/try again/i);
    expect(JSON.stringify(res.data)).not.toMatch(/secret|accounts/);
  });

  it("uses the exact 401 copy", () => {
    const res: any = actionErrorResponse(new BackendError("unauthorised", "/x", 401));
    expect(res.data.error).toBe("Your session has ended. Sign in again.");
  });

  it("falls back to the kind's status when the backend never answered", () => {
    const res: any = actionErrorResponse(new BackendError("unavailable", "/accounts"));
    expect(res.init.status).toBe(503);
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
    const thrown = (() => {
      try {
        throwRouteError(refusal());
      } catch (error) {
        return error as Response;
      }
    })();
    expect(thrown?.status).toBe(302);
    expect(thrown?.headers.get("Location")).toBe("/terms-acceptance");
  });

  it("sends an action's refusal to the terms page, not 'no permission'", () => {
    let thrown: unknown;
    try {
      actionErrorResponse(refusal());
    } catch (error) {
      thrown = error;
    }
    expect((thrown as Response).headers.get("Location")).toBe("/terms-acceptance");
  });

  it("keeps any other 403 an error", () => {
    const other = new BackendError("forbidden", "/accounts", 403);
    other.code = "recent_login_required";
    expect(caught(other).init.status).toBe(403);
  });
});
