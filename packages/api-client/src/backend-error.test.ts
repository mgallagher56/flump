import { describe, expect, it } from "vite-plus/test";
import {
  BACKEND_ERROR_KINDS,
  BackendError,
  FEATURE_DISABLED_CODE,
  isAreaClosed,
  savedNothing,
  saveRefusalOf,
  kindFromStatus,
} from "./backend-error.js";
import { ACTION_MESSAGE_BY_KIND } from "./messages.js";

// Fixture copied from apps/web/app/services/route-error.server.ts.
const WEB_MESSAGES = {
  unavailable: "We couldn't reach the server. Please try again.",
  server: "Something went wrong on our side. Please try again.",
  "bad-response": "Something went wrong on our side. Please try again.",
  "not-found": "We couldn't find that. It may have been removed.",
  forbidden: "You don't have permission to do that.",
  "rate-limited":
    "You have tried this a few times in a short while. Wait a little, then try again.",
  client: "We couldn't save that. Check the details and try again.",
  unauthorised: "Your session has ended. Please sign in again.",
};

describe("kindFromStatus", () => {
  it.each([
    [401, "unauthorised"],
    [403, "forbidden"],
    [404, "not-found"],
    [429, "rate-limited"],
    [400, "client"],
    [409, "client"],
    [422, "client"],
    [499, "client"],
    [500, "server"],
    [503, "server"],
  ] as const)("maps %i to %s", (status, kind) => {
    expect(kindFromStatus(status)).toBe(kind);
  });
});

describe("BackendError", () => {
  it("carries kind, endpoint and status without leaking detail into message", () => {
    const err = new BackendError("client", "/x", 400);
    err.detail = "Weak password";
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe("BackendError");
    expect(err.kind).toBe("client");
    expect(err.status).toBe(400);
    expect(err.endpoint).toBe("/x");
    expect(err.message).toBe("Backend request to /x failed: client (400)");
    expect(err.message).not.toContain("Weak password");
  });

  it("omits the status suffix and keeps the cause", () => {
    const cause = new TypeError("boom");
    const err = new BackendError("unavailable", "/y", undefined, { cause });
    expect(err.message).toBe("Backend request to /y failed: unavailable");
    expect(err.cause).toBe(cause);
  });
});

describe("messages", () => {
  it("has exactly the eight kinds", () => {
    expect([...BACKEND_ERROR_KINDS].sort()).toEqual(Object.keys(WEB_MESSAGES).sort());
    expect(BACKEND_ERROR_KINDS).toHaveLength(8);
  });

  it("equals web's strings for every kind", () => {
    expect(ACTION_MESSAGE_BY_KIND).toEqual(WEB_MESSAGES);
  });

  it("lists exactly these eight kinds, each with an action message", () => {
    const kinds = [
      "unauthorised",
      "forbidden",
      "not-found",
      "rate-limited",
      "client",
      "server",
      "unavailable",
      "bad-response",
    ];
    expect([...BACKEND_ERROR_KINDS].sort()).toEqual([...kinds].sort());
    for (const kind of BACKEND_ERROR_KINDS) {
      expect(ACTION_MESSAGE_BY_KIND[kind]).toEqual(expect.any(String));
      expect(ACTION_MESSAGE_BY_KIND[kind].length).toBeGreaterThan(0);
    }
    expect(Object.keys(ACTION_MESSAGE_BY_KIND).sort()).toEqual([...kinds].sort());
  });
});

/** A 404 from the backend, with the error code it carried, if any. */
const notFound = (code?: string) => {
  const error = new BackendError("not-found", "/budget-entries", 404);
  if (code) {
    error.code = code;
  }
  return error;
};

describe("isAreaClosed", () => {
  it("is true only for a 404 whose code says the area is closed", () => {
    expect(isAreaClosed(notFound(FEATURE_DISABLED_CODE))).toBe(true);
    expect(isAreaClosed(notFound())).toBe(false);
    expect(isAreaClosed(notFound("not_found"))).toBe(false);
    const forbidden = new BackendError("forbidden", "/x", 403);
    forbidden.code = FEATURE_DISABLED_CODE;
    expect(isAreaClosed(forbidden)).toBe(false);
    expect(isAreaClosed(new Error("feature_disabled"))).toBe(false);
  });
});

const refused = (status: number, code?: string) => {
  const error = new BackendError("client", "/accounts/home-pair", status);
  error.code = code;
  return saveRefusalOf(error);
};

const answered = (status?: number) =>
  savedNothing(new BackendError(status ? kindFromStatus(status) : "unavailable", "/x", status));

describe("savedNothing", () => {
  it.each([400, 401, 403, 404, 412, 422, 429])("%i: refused, so nothing was written", (status) => {
    expect(answered(status)).toBe(true);
  });

  it.each([undefined, 408, 409, 500, 502, 503])("%s: it may have saved", (status) => {
    expect(answered(status)).toBe(false);
  });

  it("a body refused before it was sent wrote nothing; any other error may have saved", () => {
    expect(savedNothing(Object.assign(new Error("bad body"), { name: "ZodError" }))).toBe(true);
    expect(savedNothing(new Error("dropped"))).toBe(false);
    // An answer that came but does not read.
    expect(savedNothing(new BackendError("bad-response", "/x", 200))).toBe(false);
  });
});

describe("saveRefusalOf", () => {
  it("says why a save was refused, and nothing for one that may have landed", () => {
    expect(refused(422, "idempotency_key_reused")).toBe("keyUsed");
    expect(refused(422, "constraint_violation")).toBeUndefined();
    expect(refused(400)).toBe("invalid");
    expect(saveRefusalOf(Object.assign(new Error("bad body"), { name: "ZodError" }))).toBe(
      "invalid",
    );
    expect(refused(412)).toBe("changed");
    expect(refused(404)).toBe("changed");
    // The area is closed, not the row gone.
    expect(refused(404, FEATURE_DISABLED_CODE)).toBeUndefined();
    expect(refused(503)).toBeUndefined();
    expect(saveRefusalOf(new Error("anything else"))).toBeUndefined();
  });
});
