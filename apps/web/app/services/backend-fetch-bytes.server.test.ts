// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { backendFetchBytes } from "./backend-client.server";
import { BackendError } from "./backend-error";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.useRealTimers();
});

const respond = (status: number, headers: Record<string, string> = {}, body = "abc") =>
  vi.fn().mockResolvedValue(new Response(body, { status, headers }));

/** The BackendError a call rejects with; throws when it resolves or rejects with anything else. */
const backendErrorOf = async (pending: Promise<unknown>): Promise<BackendError> => {
  try {
    await pending;
  } catch (error: unknown) {
    if (error instanceof BackendError) {
      return error;
    }
    throw error;
  }
  throw new Error("expected a BackendError rejection");
};

describe("backendFetchBytes", () => {
  it("returns the bytes, content type and decoded filename, sending the bearer token", async () => {
    const fetchMock = respond(200, {
      "Content-Type": "application/pdf",
      "Content-Disposition": "attachment; filename*=UTF-8''my%20r%C3%A9c%27u.pdf",
    });
    globalThis.fetch = fetchMock;
    const res = await backendFetchBytes("/tax-records/x/receipt", { accessToken: "tok" });
    expect(res.contentType).toBe("application/pdf");
    expect(res.filename).toBe("my réc'u.pdf");
    expect(new TextDecoder().decode(res.body)).toBe("abc");
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer tok");
  });

  it("does not let fetch follow a redirect", async () => {
    const fetchMock = respond(200);
    globalThis.fetch = fetchMock;
    await backendFetchBytes("/tax-records/x/receipt", { accessToken: "tok" });
    expect(fetchMock.mock.calls[0][1].redirect).toBe("error");
  });

  it("defaults the type and tolerates a missing or malformed filename", async () => {
    globalThis.fetch = respond(200, {
      "Content-Disposition": "attachment; filename*=UTF-8''%E0%A4%A",
    });
    const res = await backendFetchBytes("/x", { accessToken: "t" });
    expect(res.contentType).toBe("text/plain;charset=UTF-8");
    expect(res.filename).toBeNull();
  });

  it.each([
    [401, "unauthorised"],
    [403, "forbidden"],
    [404, "not-found"],
    [500, "server"],
  ])("maps a %i response to a %s BackendError without retrying", async (status, kind) => {
    const fetchMock = respond(status, {}, "secret backend text");
    globalThis.fetch = fetchMock;
    const err = await backendErrorOf(backendFetchBytes("/x", { accessToken: "tok" }));
    expect(err).toBeInstanceOf(BackendError);
    expect(err.kind).toBe(kind);
    expect(err.message).not.toMatch(/secret|tok/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports a network failure as unavailable", async () => {
    const cause = new TypeError("boom");
    globalThis.fetch = vi.fn().mockRejectedValue(cause);
    const err = await backendErrorOf(backendFetchBytes("/x", { accessToken: "t" }));
    expect(err).toBeInstanceOf(BackendError);
    expect(err.kind).toBe("unavailable");
    expect(err.cause).toBe(cause);
  });

  it("aborts on timeout and reports unavailable", async () => {
    vi.useFakeTimers();
    globalThis.fetch = vi.fn<typeof fetch>(
      (_url: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );
    const pending = backendErrorOf(backendFetchBytes("/x", { accessToken: "t", timeoutMs: 50 }));
    await vi.advanceTimersByTimeAsync(60);
    const err = await pending;
    expect(err).toBeInstanceOf(BackendError);
    expect(err.kind).toBe("unavailable");
  });

  it("rethrows the caller's abort unchanged", async () => {
    const controller = new AbortController();
    const reason = new Error("navigated away");
    globalThis.fetch = vi.fn<typeof fetch>(
      (_url: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );
    const pending = backendFetchBytes("/x", { accessToken: "t", signal: controller.signal }).catch(
      (error: unknown) => error,
    );
    controller.abort(reason);
    expect(await pending).toBe(reason);
  });

  it("has no filename when the backend sends no Content-Disposition", async () => {
    globalThis.fetch = respond(200, { "Content-Type": "image/png" });
    const res = await backendFetchBytes("/x", { accessToken: "t" });
    expect(res.filename).toBeNull();
  });

  it("cancels the call when the caller has already gone", async () => {
    const controller = new AbortController();
    const reason = new Error("navigated away");
    controller.abort(reason);
    let received: AbortSignal | undefined;
    globalThis.fetch = vi.fn<typeof fetch>((_url, init) => {
      received = init?.signal ?? undefined;
      return init?.signal?.aborted
        ? Promise.reject(init.signal.reason)
        : Promise.resolve(new Response("abc"));
    });
    const err = await backendFetchBytes("/x", {
      accessToken: "t",
      signal: controller.signal,
    }).catch((error: unknown) => error);
    expect(received?.aborted).toBe(true);
    expect(err).toBe(reason);
  });

  it("leaves no timeout running once it has answered", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    globalThis.fetch = respond(200);
    await backendFetchBytes("/x", { accessToken: "t" });
    expect(vi.getTimerCount()).toBe(0);
  });
});
