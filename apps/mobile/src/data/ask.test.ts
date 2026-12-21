import { AskConsentRequest } from "@flump/api-contract";
import type { AskResponse, AskStatusResponse } from "@flump/api-contract";
import {
  askClientFor,
  askFailure,
  askFlagOn,
  isAiDataAccessRequired,
  isAskClosed,
  isConsentRequired,
} from "./ask";
import { fail, fakeApi } from "./fakeApi";

const STATUS: AskStatusResponse = {
  enabled: true,
  optedIn: false,
  used: 0,
  limit: 3,
  resetsOn: "2027-01-01",
};
const ANSWER: AskResponse = {
  status: "fallback",
  questionId: "budget-improve",
  reason: "error",
};

/** The error a call throws (the fake's `fail` always throws a `BackendError`). */
function thrown(code: () => never): Error {
  try {
    code();
  } catch (error) {
    if (error instanceof Error) {
      return error;
    }
  }
  throw new Error("Expected an error");
}

describe("ask data door", () => {
  it("reads the status, asks on the slow client with the question id only, and saves consent", async () => {
    const api = fakeApi({
      "GET /ask/status": () => STATUS,
      "PUT /me/ask-consent": (body) => ({
        ...STATUS,
        optedIn: AskConsentRequest.parse(body).enabled,
      }),
    });
    const slow = fakeApi({ "POST /ask": () => ANSWER });
    const client = askClientFor(api.client, slow.client);
    expect(await client.status()).toEqual(STATUS);
    expect(await client.ask("budget-keep-to")).toEqual(ANSWER);
    expect((await client.setConsent(true)).optedIn).toBe(true);
    expect(api.calls.map((c) => [c.method, c.path, c.body])).toEqual([
      ["GET", "/ask/status", undefined],
      ["PUT", "/me/ask-consent", { enabled: true }],
    ]);
    // No idempotency key: POST /ask answers 200, which the backend's claim skips.
    expect(slow.calls).toEqual([
      { method: "POST", path: "/ask", body: { questionId: "budget-keep-to" } },
    ]);
  });

  it("with no client, every call fails as unavailable and nothing is sent", async () => {
    const client = askClientFor(null);
    await expect(client.status()).rejects.toMatchObject({ kind: "unavailable" });
    await expect(client.ask("budget-improve")).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("knows the flag only when the list names it", () => {
    expect(askFlagOn(["ask"])).toBe(true);
    expect(askFlagOn(["budget"])).toBe(false);
    expect(askFlagOn(null)).toBe(false);
    expect(askFlagOn(undefined)).toBe(false);
  });

  it("reads the backend's refusals", () => {
    expect(isConsentRequired(thrown(() => fail("forbidden", 403, "ask_consent_required")))).toBe(
      true,
    );
    expect(isConsentRequired(thrown(() => fail("forbidden", 403, "other")))).toBe(false);
    expect(isConsentRequired(new Error("ask_consent_required"))).toBe(false);
    expect(isAskClosed(thrown(() => fail("not-found", 404, "feature_disabled")))).toBe(true);
    expect(isAskClosed(thrown(() => fail("not-found", 404)))).toBe(false);
    expect(
      isAiDataAccessRequired(thrown(() => fail("client", 409, "ai_data_access_required"))),
    ).toBe(true);
    expect(isAiDataAccessRequired(thrown(() => fail("client", 409, "other")))).toBe(false);
    expect(askFailure(thrown(() => fail("unauthorised", 401)))).toBe("sessionEnded");
    expect(askFailure(thrown(() => fail("rate-limited", 429)))).toBe("rateLimited");
    expect(askFailure(thrown(() => fail("server", 500)))).toBe("noReply");
    expect(askFailure(new Error("timeout"))).toBe("noReply");
  });
});
