import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  BankAuthExpiredError,
  BankMalformedResponseError,
  BankProviderError,
  BankRateLimitedError,
  BankRequestRejectedError,
  BankUnavailableError,
  isBankProviderError,
} from "./provider-errors.js";
import {
  asArray,
  asDate,
  asFiniteNumber,
  asRecord,
  asString,
  minorUnitsToMajor,
  optionalString,
  PROVIDER_TIMEOUT_MS,
  parseRetryAfterMs,
  pathSegment,
  providerFetch,
  providerFetchJson,
} from "./provider-fetch.js";

type Step =
  | { status: number; body?: string; headers?: Record<string, string> }
  | "network"
  | "hang"
  | "slow-body";

/** A fetch that answers with the given steps in order and records each call. */
function scripted(steps: Array<Step>) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const impl = (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    calls.push({ url: String(url), init });
    const step = steps[Math.min(calls.length - 1, steps.length - 1)];
    if (step === undefined) {
      throw new Error("scripted fetch needs at least one step");
    }
    if (step === "network") {
      return Promise.reject(new TypeError("fetch failed"));
    }
    const hang = () =>
      new Promise<never>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError")),
        );
      });
    if (step === "hang") {
      return hang();
    }
    if (step === "slow-body") {
      const res = new Response(null, { status: 200 });
      vi.spyOn(res, "text").mockImplementation(hang);
      return Promise.resolve(res);
    }
    return Promise.resolve(
      new Response(step.body ?? "", { status: step.status, headers: new Headers(step.headers) }),
    );
  };
  return { impl, calls };
}

const ctx = { provider: "testbank", operation: "fetch thing" };

type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown };

async function settle<T>(promise: Promise<T>): Promise<Settled<T>> {
  const settled = promise.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );
  await vi.runAllTimersAsync();
  return settled;
}

/** The outcome of a call the test expects to fail. */
function failed<T>(out: Settled<T>): { ok: false; error: unknown } {
  if (out.ok) {
    throw new Error("expected the call to fail");
  }
  return out;
}

/** The error of a call the test expects to fail with the given error class. */
function errorAs<T, E>(out: Settled<T>, type: abstract new (...args: Array<never>) => E): E {
  const { error } = failed(out);
  if (!(error instanceof type)) {
    throw new Error(`expected the call to fail with ${type.name}`);
  }
  return error;
}

/** The rejection of a promise the test expects to reject with the given error class. */
async function rejectionAs<E>(
  promise: Promise<unknown>,
  type: abstract new (...args: Array<never>) => E,
): Promise<E> {
  const error = await promise.then(
    () => undefined,
    (error_: unknown) => error_,
  );
  if (!(error instanceof type)) {
    throw new Error(`expected the promise to reject with ${type.name}`);
  }
  return error;
}

describe("providerFetch", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] }));
  afterEach(() => vi.useRealTimers());

  it("returns the body of a 2xx answer", async () => {
    const { impl } = scripted([{ status: 200, body: '{"a":1}' }]);
    const out = await settle(providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl }));
    expect(out).toMatchObject({ ok: true, value: { status: 200, text: '{"a":1}' } });
  });

  it("aborts a hung call at the 8 s deadline, retries a GET once, then gives up", async () => {
    const { impl, calls } = scripted(["hang"]);
    const started = Date.now();
    const out = await settle(
      providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl, random: () => 0 }),
    );
    expect(out.ok).toBe(false);
    expect(failed(out).error).toBeInstanceOf(BankUnavailableError);
    expect(errorAs(out, BankUnavailableError).reason).toBe("timeout");
    expect(calls).toHaveLength(2);
    // Two deadlines and one 250 ms back-off.
    expect(Date.now() - started).toBe(2 * PROVIDER_TIMEOUT_MS + 250);
  });

  it("the deadline covers a body that never finishes", async () => {
    const { impl, calls } = scripted(["slow-body"]);
    const out = await settle(providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl }));
    expect(failed(out).error).toBeInstanceOf(BankUnavailableError);
    expect(calls).toHaveLength(2);
  });

  it("passes an abort signal, method, headers and body to fetch", async () => {
    const { impl, calls } = scripted([{ status: 200 }]);
    await settle(
      providerFetch(
        "https://bank/x",
        { method: "POST", headers: { A: "b" }, body: "q=1" },
        { ...ctx, fetchImpl: impl },
      ),
    );
    expect(calls[0]?.init).toMatchObject({ method: "POST", headers: { A: "b" }, body: "q=1" });
    expect(calls[0]?.init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("retries a GET once on 5xx and returns the recovered answer", async () => {
    const { impl, calls } = scripted([{ status: 502 }, { status: 200, body: "ok" }]);
    const out = await settle(providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl }));
    expect(out).toMatchObject({ ok: true, value: { text: "ok" } });
    expect(calls).toHaveLength(2);
  });

  it("the retry pause is jittered between 250 and 750 ms", async () => {
    for (const [random, pause] of [
      [0, 250],
      [1, 750],
    ] as const) {
      const { impl } = scripted([{ status: 500 }, { status: 200 }]);
      const started = Date.now();
      await settle(
        providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl, random: () => random }),
      );
      expect(Date.now() - started).toBe(pause);
    }
  });

  it("never retries a POST", async () => {
    for (const step of [{ status: 503 }, "network", "hang"] as Array<Step>) {
      const { impl, calls } = scripted([step]);
      const out = await settle(
        providerFetch("https://bank/token", { method: "POST" }, { ...ctx, fetchImpl: impl }),
      );
      expect(failed(out).error).toBeInstanceOf(BankUnavailableError);
      expect(calls).toHaveLength(1);
    }
  });

  it("maps a network failure to unavailable, keeping the cause", async () => {
    const { impl } = scripted(["network"]);
    const out = await settle(providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl }));
    const error = errorAs(out, BankUnavailableError);
    expect(error.reason).toBe("network");
    expect(error.cause).toBeInstanceOf(TypeError);
    expect(error.retryable).toBe(true);
  });

  it.each([401, 403])("maps %i to auth expired without retrying", async (code) => {
    const { impl, calls } = scripted([{ status: code, body: "secret-echo" }]);
    const out = await settle(providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl }));
    const error = errorAs(out, BankAuthExpiredError);
    expect(error).toBeInstanceOf(BankAuthExpiredError);
    expect(error.status).toBe(code);
    expect(error.message).not.toContain("secret-echo");
    expect(calls).toHaveLength(1);
  });

  it("maps other 4xx to request rejected", async () => {
    const { impl } = scripted([{ status: 422 }]);
    const out = await settle(providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl }));
    expect(failed(out).error).toBeInstanceOf(BankRequestRejectedError);
  });

  it("honours a short Retry-After on 429, then retries once", async () => {
    const { impl, calls } = scripted([
      { status: 429, headers: { "Retry-After": "2" } },
      { status: 200 },
    ]);
    const started = Date.now();
    const out = await settle(
      providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl, random: () => 0 }),
    );
    expect(out.ok).toBe(true);
    expect(calls).toHaveLength(2);
    expect(Date.now() - started).toBe(2000);
  });

  it("returns rate limited with the wait when Retry-After is too long to wait", async () => {
    const { impl, calls } = scripted([{ status: 429, headers: { "Retry-After": "30" } }]);
    const out = await settle(providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl }));
    const error = errorAs(out, BankRateLimitedError);
    expect(error).toBeInstanceOf(BankRateLimitedError);
    expect(error.retryAfterSeconds).toBe(30);
    expect(calls).toHaveLength(1);
  });

  it("a second 429 after waiting is final", async () => {
    const { impl, calls } = scripted([{ status: 429, headers: { "Retry-After": "1" } }]);
    const out = await settle(providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl }));
    expect(failed(out).error).toBeInstanceOf(BankRateLimitedError);
    expect(calls).toHaveLength(2);
  });

  it("a POST does not wait out a 429", async () => {
    const { impl, calls } = scripted([{ status: 429, headers: { "Retry-After": "1" } }]);
    const out = await settle(
      providerFetch("https://bank/x", { method: "POST" }, { ...ctx, fetchImpl: impl }),
    );
    expect(failed(out).error).toBeInstanceOf(BankRateLimitedError);
    expect(calls).toHaveLength(1);
  });

  it("discards the body of a failed answer", async () => {
    const res = new Response("not found", { status: 404 });
    if (!res.body) {
      throw new Error("expected a response body");
    }
    const cancel = vi.spyOn(res.body, "cancel");
    const impl: typeof fetch = () => Promise.resolve(res);
    await settle(providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl }));
    expect(cancel).toHaveBeenCalled();
  });

  it("refuses redirects, so credentials never follow one", async () => {
    const { impl, calls } = scripted([{ status: 200 }]);
    await settle(providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl }));
    expect(calls[0]?.init?.redirect).toBe("error");
  });

  it("an overall deadline stops the call and blocks the retry", async () => {
    const { impl, calls } = scripted(["hang"]);
    const deadline = new AbortController();
    setTimeout(() => deadline.abort(), 1000);
    const started = Date.now();
    const out = await settle(
      providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl, deadline: deadline.signal }),
    );
    const error = errorAs(out, BankUnavailableError);
    expect(error).toBeInstanceOf(BankUnavailableError);
    expect(error.reason).toBe("timeout");
    expect(calls).toHaveLength(1);
    expect(Date.now() - started).toBe(1000);
  });

  it("an already-expired deadline makes no call", async () => {
    const { impl, calls } = scripted([{ status: 200 }]);
    const out = await settle(
      providerFetch(
        "https://bank/x",
        {},
        { ...ctx, fetchImpl: impl, deadline: AbortSignal.abort() },
      ),
    );
    expect(failed(out).error).toBeInstanceOf(BankUnavailableError);
    expect(calls).toHaveLength(0);
  });

  it("a deadline that expires during the back-off stops the retry", async () => {
    const { impl, calls } = scripted([{ status: 503 }, { status: 200 }]);
    const deadline = new AbortController();
    setTimeout(() => deadline.abort(), 100);
    const out = await settle(
      providerFetch(
        "https://bank/x",
        {},
        { ...ctx, fetchImpl: impl, deadline: deadline.signal, random: () => 0 },
      ),
    );
    expect(failed(out).error).toBeInstanceOf(BankUnavailableError);
    expect(calls).toHaveLength(1);
  });

  it("uses the global fetch by default", async () => {
    const { impl, calls } = scripted([{ status: 200 }]);
    vi.stubGlobal("fetch", impl);
    try {
      await settle(providerFetch("https://bank/x", {}, ctx));
      expect(calls).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("providerFetchJson", () => {
  it("parses JSON", async () => {
    const { impl } = scripted([{ status: 200, body: '{"a":[1]}' }]);
    await expect(
      providerFetchJson("https://bank/x", {}, { ...ctx, fetchImpl: impl }),
    ).resolves.toEqual({ a: [1] });
  });

  it("rejects a body that is not JSON as malformed", async () => {
    const { impl } = scripted([{ status: 200, body: "<html>" }]);
    await expect(
      providerFetchJson("https://bank/x", {}, { ...ctx, fetchImpl: impl }),
    ).rejects.toBeInstanceOf(BankMalformedResponseError);
  });

  it("does not keep the parse error, which would quote the body (a token)", async () => {
    const { impl } = scripted([{ status: 200, body: '{"access_token":"tok_secret' }]);
    const error: unknown = await providerFetchJson(
      "https://bank/token",
      {},
      { ...ctx, fetchImpl: impl },
    ).catch((error_: unknown) => error_);
    expect(error).toBeInstanceOf(BankMalformedResponseError);
    if (!(error instanceof Error)) {
      throw new Error("expected an Error");
    }
    expect(error.cause).toBeUndefined();
    expect(error.message).not.toContain("tok_secret");
  });
});

describe("parseRetryAfterMs", () => {
  it("reads delta-seconds and HTTP dates", () => {
    expect(parseRetryAfterMs("5")).toBe(5000);
    const now = Date.parse("2026-11-14T10:00:00Z");
    expect(parseRetryAfterMs("Sat, 14 Nov 2026 10:00:30 GMT", now)).toBe(30_000);
    expect(parseRetryAfterMs("Sat, 14 Nov 2026 09:00:00 GMT", now)).toBe(0);
  });

  it("ignores missing or junk values", () => {
    expect(parseRetryAfterMs(null)).toBeUndefined();
    expect(parseRetryAfterMs("  ")).toBeUndefined();
    expect(parseRetryAfterMs("soon")).toBeUndefined();
    expect(parseRetryAfterMs("-3")).toBeUndefined();
  });
});

describe("body readers never default", () => {
  it("asRecord, asArray and asString reject the wrong shape", () => {
    expect(asRecord({ a: 1 }, "f", ctx)).toEqual({ a: 1 });
    expect(() => asRecord([], "f", ctx)).toThrow(BankMalformedResponseError);
    expect(() => asRecord(null, "f", ctx)).toThrow(BankMalformedResponseError);
    expect(asArray([1], "f", ctx)).toEqual([1]);
    expect(() => asArray(undefined, "f", ctx)).toThrow(BankMalformedResponseError);
    expect(asString("x", "f", ctx)).toBe("x");
    expect(() => asString("", "f", ctx)).toThrow(BankMalformedResponseError);
  });

  it("asFiniteNumber accepts numbers and numeric strings only", () => {
    expect(asFiniteNumber(12.5, "f", ctx)).toBe(12.5);
    expect(asFiniteNumber("-3.20", "f", ctx)).toBe(-3.2);
    for (const bad of [
      undefined,
      null,
      "",
      "1e3",
      "12,50",
      Number.NaN,
      Number.POSITIVE_INFINITY,
      {},
    ]) {
      expect(() => asFiniteNumber(bad, "balance", ctx)).toThrow(BankMalformedResponseError);
    }
  });

  it("minorUnitsToMajor needs whole pence", () => {
    expect(minorUnitsToMajor(12_345, "f", ctx)).toBe(123.45);
    expect(minorUnitsToMajor(-5, "f", ctx)).toBe(-0.05);
    expect(() => minorUnitsToMajor(1.5, "f", ctx)).toThrow(BankMalformedResponseError);
    expect(() => minorUnitsToMajor(undefined, "f", ctx)).toThrow(BankMalformedResponseError);
  });

  it("asDate needs a parseable date", () => {
    expect(asDate("2026-11-01T00:00:00Z", "f", ctx).toISOString()).toBe("2026-11-01T00:00:00.000Z");
    expect(() => asDate("not a date", "f", ctx)).toThrow(BankMalformedResponseError);
  });

  it("pathSegment encodes ids and rejects dot segments", () => {
    expect(pathSegment("a/b c", "id", ctx)).toBe("a%2Fb%20c");
    for (const bad of ["", ".", ".."]) {
      expect(() => pathSegment(bad, "id", ctx)).toThrow(BankMalformedResponseError);
    }
  });

  it("optionalString returns non-empty strings only", () => {
    expect(optionalString("a")).toBe("a");
    expect(optionalString("")).toBeUndefined();
    expect(optionalString(3)).toBeUndefined();
  });

  it("names the field in the message", () => {
    expect(() => asFiniteNumber(undefined, "balance", ctx)).toThrow(
      "testbank fetch thing: unexpected response (balance)",
    );
  });
});

describe("BankProviderError", () => {
  it("classifies retryable errors and is detectable", () => {
    const limited = new BankRateLimitedError({ ...ctx, retryAfterSeconds: 5 });
    expect(limited.retryable).toBe(true);
    expect(limited.name).toBe("BankRateLimitedError");
    expect(new BankMalformedResponseError(ctx).retryable).toBe(false);
    expect(new BankRequestRejectedError({ ...ctx, status: 400 }).message).toContain("HTTP 400");
    expect(isBankProviderError(limited)).toBe(true);
    expect(limited).toBeInstanceOf(BankProviderError);
    expect(isBankProviderError(new Error("x"))).toBe(false);
  });
});

describe("providerFetch details", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] }));
  afterEach(() => vi.useRealTimers());

  it("sends GET when no method is given", async () => {
    const { impl, calls } = scripted([{ status: 200 }]);
    await settle(providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl }));
    expect(calls[0]?.init?.method).toBe("GET");
  });

  it("names the provider, operation and status on a rejected request", async () => {
    const { impl } = scripted([{ status: 422 }]);
    const out = await settle(providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl }));
    expect(errorAs(out, BankRequestRejectedError)).toMatchObject({
      provider: "testbank",
      operation: "fetch thing",
      status: 422,
    });
  });

  it("gives up on a second 5xx as a server error with its status", async () => {
    const { impl, calls } = scripted([{ status: 503 }]);
    const out = await settle(providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl }));
    expect(calls).toHaveLength(2);
    expect(errorAs(out, BankUnavailableError)).toMatchObject({
      provider: "testbank",
      operation: "fetch thing",
      status: 503,
      reason: "server_error",
    });
  });

  it("treats a 300 answer as a refused request, not a success", async () => {
    const { impl } = scripted([{ status: 300 }]);
    const out = await settle(providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl }));
    expect(failed(out).error).toBeInstanceOf(BankRequestRejectedError);
  });

  it("leaves the wait unset on a 429 without Retry-After", async () => {
    const { impl, calls } = scripted([{ status: 429 }]);
    const out = await settle(providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl }));
    const error = errorAs(out, BankRateLimitedError);
    expect(error).toBeInstanceOf(BankRateLimitedError);
    expect(error.retryAfterSeconds).toBeUndefined();
    expect(calls).toHaveLength(1);
  });

  it("never retries a 429 sooner than its Retry-After", async () => {
    // Retry-After: 1 means wait at least 1000 ms, whatever the jitter.
    const { impl } = scripted([{ status: 429, headers: { "Retry-After": "1" } }, { status: 200 }]);
    const started = Date.now();
    const out = await settle(
      providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl, random: () => 1 }),
    );
    expect(out.ok).toBe(true);
    expect(Date.now() - started).toBeGreaterThanOrEqual(1000);
  });

  it("maps a failed answer with no body to its status", async () => {
    const out = await settle(
      providerFetch(
        "https://bank/x",
        {},
        { ...ctx, fetchImpl: () => Promise.resolve(new Response(null, { status: 404 })) },
      ),
    );
    expect(failed(out).error).toBeInstanceOf(BankRequestRejectedError);
  });
});

describe("providerFetchJson malformed details", () => {
  it("names the provider, the status and the body as the bad field", async () => {
    const { impl } = scripted([{ status: 200, body: "<html>" }]);
    const error = await rejectionAs(
      providerFetchJson("https://bank/x", {}, { ...ctx, fetchImpl: impl }),
      BankMalformedResponseError,
    );
    expect(error).toMatchObject({ provider: "testbank", operation: "fetch thing", status: 200 });
    expect(error.message).toContain("(body)");
  });
});

describe("parseRetryAfterMs edges", () => {
  it("reads delta-seconds with surrounding spaces", () => {
    expect(parseRetryAfterMs(" 5 ")).toBe(5000);
  });

  it("treats values that are not delta-seconds or an HTTP date as junk", () => {
    // An HTTP date names a weekday or month in letters; these do not.
    expect(parseRetryAfterMs("5 seconds")).toBeUndefined();
    expect(parseRetryAfterMs("1.5")).toBeUndefined();
    expect(parseRetryAfterMs("2026-11-14T10:00:30Z")).toBeUndefined();
  });
});

describe("body readers, more shapes", () => {
  it("asRecord and asString reject other primitive types", () => {
    expect(() => asRecord("x", "f", ctx)).toThrow(BankMalformedResponseError);
    expect(() => asString(5, "f", ctx)).toThrow(BankMalformedResponseError);
  });

  it("asFiniteNumber reads whole and decimal numeric strings, spaces trimmed", () => {
    expect(asFiniteNumber("12", "f", ctx)).toBe(12);
    expect(asFiniteNumber("12.50", "f", ctx)).toBe(12.5);
    expect(asFiniteNumber(" 12.50 ", "f", ctx)).toBe(12.5);
  });
});

describe("BankProviderError codes", () => {
  it("gives each error class its code and names provider and operation in the message", () => {
    const cases: Array<[BankProviderError, string]> = [
      [new BankAuthExpiredError({ ...ctx, status: 401 }), "AUTH_EXPIRED"],
      [new BankRateLimitedError(ctx), "RATE_LIMITED"],
      [new BankUnavailableError({ ...ctx, reason: "network" }), "UNAVAILABLE"],
      [new BankMalformedResponseError(ctx), "MALFORMED_RESPONSE"],
      [new BankRequestRejectedError({ ...ctx, status: 400 }), "REQUEST_REJECTED"],
    ];
    for (const [error, code] of cases) {
      expect(error.code).toBe(code);
      expect(error.message).toContain("testbank");
      expect(error.message).toContain("fetch thing");
    }
  });
});

describe("providerFetch retry limit", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] }));
  afterEach(() => vi.useRealTimers());

  // A third call would succeed, so only the one-retry limit can make these fail.
  it.each<[string, Array<Step>, unknown]>([
    ["5xx", [{ status: 503 }, { status: 503 }, { status: 200 }], BankUnavailableError],
    ["network failure", ["network", "network", { status: 200 }], BankUnavailableError],
    [
      "short 429",
      [
        { status: 429, headers: { "Retry-After": "1" } },
        { status: 429, headers: { "Retry-After": "1" } },
        { status: 200 },
      ],
      BankRateLimitedError,
    ],
  ])("makes at most two calls for a GET after a %s", async (_label, steps, errorClass) => {
    const { impl, calls } = scripted(steps);
    const out = await settle(
      providerFetch("https://bank/x", {}, { ...ctx, fetchImpl: impl, random: () => 0 }),
    );
    expect(failed(out).error).toBeInstanceOf(errorClass);
    expect(calls).toHaveLength(2);
  });
});
