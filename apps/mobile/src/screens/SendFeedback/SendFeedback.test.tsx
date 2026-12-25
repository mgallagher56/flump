import { FEEDBACK } from "@flump/copy/feedback";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import type { ApiClient } from "../../data/apiClient";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import { onPlatform } from "../../testing/platformOs";
import { SendFeedback } from "./SendFeedback";

const ID = "6f1c1f9e-3d0a-4c1e-9a52-2f8d6b1c7e01";

async function open(client: ApiClient | null, props: { from?: string; offline?: boolean } = {}) {
  const onClose = jest.fn();
  let n = 0;
  const newKey = jest.fn(() => `key-${++n}`);
  const { ui } = withApi(
    <SendFeedback from="more" onClose={onClose} newKey={newKey} {...props} />,
    client,
  );
  await render(ui);
  return { onClose, newKey };
}

async function fill(kind: "bug" | "problem" | "idea", message: string) {
  await fireEvent.press(screen.getByTestId(`send-feedback-form-kind-${kind}`));
  await fireEvent.changeText(screen.getByLabelText(FEEDBACK.messageLabel), message);
}

async function pressSend() {
  await act(async () => {
    await fireEvent.press(screen.getByTestId("send-feedback-form-send"));
  });
}

describe("SendFeedback", () => {
  beforeEach(() => {
    jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ["ios", "ios"],
    ["android", "android"],
  ] as const)(
    "%s: sends the note with mobile.more, this build's version and the platform, then says it was sent",
    async (os, platform) => {
      await onPlatform(os, async () => {
        const api = fakeApi({ "POST /feedback": () => ({ id: ID }) });
        const { onClose } = await open(api.client);
        await fill("bug", "  The chart does not load ");
        await pressSend();
        expect(api.calls).toEqual([
          {
            method: "POST",
            path: "/feedback",
            body: {
              kind: "bug",
              message: "The chart does not load",
              source: "mobile.more",
              // Jest has no app config, so this is appVersion's fallback.
              appVersion: "0.0.0",
              platform,
            },
            idempotencyKey: "feedback:key-1",
          },
        ]);
        expect(screen.getByTestId("send-feedback-form-sent-text")).toHaveTextContent(
          `${FEEDBACK.sentTitle}. ${FEEDBACK.sent}`,
        );
        await fireEvent.press(screen.getByRole("button", { name: "Close" }));
        expect(onClose).toHaveBeenCalledTimes(1);
      });
    },
  );

  it("offline on send: says it was not sent, keeps the words, and a retry of the same words reuses the key", async () => {
    let online = false;
    const api = fakeApi({ "POST /feedback": () => (online ? { id: ID } : fail("unavailable")) });
    const { newKey } = await open(api.client);
    await fill("idea", "Name my goals");
    await pressSend();
    expect(screen.getByTestId("send-feedback-form-error")).toHaveTextContent(
      FEEDBACK.offlineFailed,
    );
    expect(screen.getByLabelText(FEEDBACK.messageLabel).props.value).toBe("Name my goals");
    online = true;
    await pressSend();
    expect(api.calls.map((c) => c.idempotencyKey)).toEqual(["feedback:key-1", "feedback:key-1"]);
    expect(newKey).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("send-feedback-form-sent-text")).toBeOnTheScreen();
  });

  it("changed words after a failure are a new note with a new key", async () => {
    const api = fakeApi({ "POST /feedback": () => fail("server", 500) });
    await open(api.client);
    await fill("bug", "First words");
    await pressSend();
    expect(screen.getByTestId("send-feedback-form-error")).toHaveTextContent(FEEDBACK.failed);
    await fireEvent.changeText(screen.getByLabelText(FEEDBACK.messageLabel), "Other words");
    await pressSend();
    expect(api.calls.map((c) => c.idempotencyKey)).toEqual(["feedback:key-1", "feedback:key-2"]);
  });

  it("words edited from A to B and back to A retry with A's first key", async () => {
    const api = fakeApi({ "POST /feedback": () => fail("server", 500) });
    const { newKey } = await open(api.client);
    await fill("bug", "Words A");
    await pressSend();
    await fireEvent.changeText(screen.getByLabelText(FEEDBACK.messageLabel), "Words B");
    await pressSend();
    await fireEvent.changeText(screen.getByLabelText(FEEDBACK.messageLabel), "Words A");
    await pressSend();
    expect(api.calls.map((c) => c.idempotencyKey)).toEqual([
      "feedback:key-1",
      "feedback:key-2",
      "feedback:key-1",
    ]);
    expect(newKey).toHaveBeenCalledTimes(2);
  });

  it("editing the message or the kind after a failure clears the error alert", async () => {
    const api = fakeApi({ "POST /feedback": () => fail("server", 500) });
    await open(api.client);
    await fill("bug", "Words");
    await pressSend();
    expect(screen.getByTestId("send-feedback-form-error")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText(FEEDBACK.messageLabel), "Words!");
    expect(screen.queryByTestId("send-feedback-form-error")).toBeNull();
    await pressSend();
    expect(screen.getByTestId("send-feedback-form-error")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("send-feedback-form-kind-idea"));
    expect(screen.queryByTestId("send-feedback-form-error")).toBeNull();
  });

  it.each([
    ["client", 409, FEEDBACK.inProgress],
    ["rate-limited", 429, FEEDBACK.rateLimited],
    ["client", 400, FEEDBACK.invalid],
  ] as const)("%s (%i) says %s", async (kind, status, words) => {
    const api = fakeApi({ "POST /feedback": () => fail(kind, status) });
    await open(api.client);
    await fill("problem", "Hard to find");
    await pressSend();
    expect(screen.getByTestId("send-feedback-form-error")).toHaveTextContent(words);
  });

  it("restored offline: says so up front, Send is off and nothing is sent or queued", async () => {
    const api = fakeApi({ "POST /feedback": () => ({ id: ID }) });
    await open(api.client, { offline: true });
    expect(screen.getByTestId("send-feedback-form-offline")).toHaveTextContent(
      FEEDBACK.offlineNote,
    );
    await fill("bug", "Words");
    await pressSend();
    expect(api.calls).toEqual([]);
  });

  it("with no client, a send is offline and the words stay", async () => {
    await open(null);
    await fill("bug", "Words");
    await pressSend();
    expect(screen.getByTestId("send-feedback-form-error")).toHaveTextContent(
      FEEDBACK.offlineFailed,
    );
    expect(screen.getByLabelText(FEEDBACK.messageLabel).props.value).toBe("Words");
  });

  it("an odd screen name is cleaned before it is sent", async () => {
    const api = fakeApi({ "POST /feedback": () => ({ id: ID }) });
    await open(api.client, { from: "page/../budget" });
    await fill("idea", "Words");
    await pressSend();
    expect(api.calls[0]?.body).toMatchObject({ source: "mobile.page..budget" });
  });
});
