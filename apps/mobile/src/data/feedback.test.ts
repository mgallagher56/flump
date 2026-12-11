import { fail, fakeApi } from "./fakeApi";
import type { FeedbackNote } from "./feedback";
import { sendFeedback } from "./feedback";

const ID = "6f1c1f9e-3d0a-4c1e-9a52-2f8d6b1c7e01";

const note = (over: Partial<FeedbackNote> = {}): FeedbackNote => ({
  kind: "bug",
  message: "The chart does not load",
  source: "mobile.more",
  appVersion: "1.4.0",
  platform: "android",
  ...over,
});

describe("sendFeedback", () => {
  it("posts the note as typed with its source, version and platform, and one key per draft", async () => {
    const api = fakeApi({ "POST /feedback": () => ({ id: ID }) });
    expect(await sendFeedback(api.client, note(), "draft-1")).toEqual({ status: "sent", id: ID });
    expect(api.calls).toEqual([
      {
        method: "POST",
        path: "/feedback",
        body: {
          kind: "bug",
          message: "The chart does not load",
          source: "mobile.more",
          appVersion: "1.4.0",
          platform: "android",
        },
        idempotencyKey: "feedback:draft-1",
      },
    ]);
  });

  it("trims the message before it is sent", async () => {
    const api = fakeApi({ "POST /feedback": () => ({ id: ID }) });
    await sendFeedback(api.client, note({ message: "  Hello \n" }), "k");
    expect(api.calls[0]?.body).toMatchObject({ message: "Hello" });
  });

  it("sends nothing for a note the contract refuses (empty, or over 4,000 characters)", async () => {
    const api = fakeApi({ "POST /feedback": () => ({ id: ID }) });
    expect(await sendFeedback(api.client, note({ message: "   " }), "k")).toEqual({
      status: "invalid",
    });
    expect(await sendFeedback(api.client, note({ message: "a".repeat(4001) }), "k")).toEqual({
      status: "invalid",
    });
    expect(api.calls).toEqual([]);
    // 4,000 exactly is allowed.
    expect((await sendFeedback(api.client, note({ message: "a".repeat(4000) }), "k")).status).toBe(
      "sent",
    );
  });

  it("no answer at all is offline; an answer of 503 is a failure", async () => {
    const offline = fakeApi({ "POST /feedback": () => fail("unavailable") });
    expect(await sendFeedback(offline.client, note(), "k")).toEqual({ status: "offline" });
    const down = fakeApi({ "POST /feedback": () => fail("unavailable", 503) });
    expect(await sendFeedback(down.client, note(), "k")).toEqual({ status: "failed" });
  });

  it("with no client (restored offline), nothing is sent and it is offline", async () => {
    expect(await sendFeedback(null, note(), "k")).toEqual({ status: "offline" });
  });

  it.each([
    ["rate-limited", 429, "rateLimited"],
    ["client", 400, "invalid"],
    ["client", 409, "inProgress"],
    ["server", 500, "failed"],
    ["forbidden", 403, "failed"],
  ] as const)("%s (%i) is %s", async (kind, status, outcome) => {
    const api = fakeApi({ "POST /feedback": () => fail(kind, status) });
    expect(await sendFeedback(api.client, note(), "k")).toEqual({ status: outcome });
  });

  it("an error that is not the backend's is a failure", async () => {
    const api = fakeApi({
      "POST /feedback": () => {
        throw new TypeError("boom");
      },
    });
    expect(await sendFeedback(api.client, note(), "k")).toEqual({ status: "failed" });
  });
});
