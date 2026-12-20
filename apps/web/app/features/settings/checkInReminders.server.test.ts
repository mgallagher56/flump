// @vitest-environment node
import { randomBytes } from "node:crypto";
import { CHECK_IN_REMINDER_CONSENT } from "@flump/api-contract";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));

type FetchOptions = { accessToken?: string; method?: string; body?: unknown };
const backendFetch = vi.fn<(endpoint: string, opts?: FetchOptions) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));

import { BackendError } from "~/services/backend-error";
import { CHECK_IN_REMINDERS_INTENT } from "./checkInReminders";
import { checkInRemindersAction, readCheckInReminders } from "./checkInReminders.server";

function settled(res: unknown) {
  if (typeof res !== "object" || res === null || !("init" in res) || !("data" in res)) {
    throw new Error("expected a data() answer");
  }
  const init = res.init;
  const status =
    typeof init === "object" && init !== null && "status" in init && typeof init.status === "number"
      ? init.status
      : undefined;
  return { status, data: res.data };
}

const formWith = (fields: Record<string, string>) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    form.set(k, v);
  }
  return form;
};

describe("checkInRemindersAction", () => {
  const accessToken = `tok_${randomBytes(6).toString("hex")}`;
  beforeEach(() => vi.clearAllMocks());

  it("turns reminders on with the consent wording's version", async () => {
    backendFetch.mockResolvedValue({ available: true, optedIn: true });

    const res = settled(await checkInRemindersAction(accessToken, formWith({ optedIn: "true" })));

    expect(backendFetch).toHaveBeenCalledWith(
      "/check-in-reminders",
      expect.objectContaining({
        accessToken,
        method: "PUT",
        body: { optedIn: true, consentVersion: CHECK_IN_REMINDER_CONSENT.version },
      }),
    );
    expect(res.data).toEqual({
      intent: CHECK_IN_REMINDERS_INTENT,
      ok: true,
      reminders: { available: true, optedIn: true },
    });
  });

  it("turns reminders off with no consent version", async () => {
    backendFetch.mockResolvedValue({ available: true, optedIn: false });
    await checkInRemindersAction(accessToken, formWith({ optedIn: "false" }));
    expect(backendFetch.mock.calls[0]?.[1]?.body).toEqual({ optedIn: false });
  });

  it("refuses a malformed value with 400 and calls nothing", async () => {
    const res = settled(await checkInRemindersAction(accessToken, formWith({ optedIn: "yes" })));
    expect(res).toEqual({ status: 400, data: { intent: CHECK_IN_REMINDERS_INTENT, ok: false } });
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it("answers not ok with the backend's status when the save is refused", async () => {
    backendFetch.mockRejectedValue(new BackendError("client", "/check-in-reminders", 409));
    const res = settled(await checkInRemindersAction(accessToken, formWith({ optedIn: "true" })));
    expect(res).toEqual({ status: 409, data: { intent: CHECK_IN_REMINDERS_INTENT, ok: false } });
  });
});

describe("readCheckInReminders", () => {
  beforeEach(() => vi.clearAllMocks());

  it("answers the server's state", async () => {
    backendFetch.mockResolvedValue({ available: true, optedIn: false });
    await expect(readCheckInReminders("tok")).resolves.toEqual({ available: true, optedIn: false });
  });

  it("answers null on any failure (an older backend's 404), so no switch shows", async () => {
    backendFetch.mockRejectedValue(new BackendError("not-found", "/check-in-reminders", 404));
    await expect(readCheckInReminders("tok")).resolves.toBeNull();
  });
});
