import { CHECK_IN_REMINDER_CONSENT } from "@flump/api-contract";
import { BadRequestException, ConflictException, HttpException } from "@nestjs/common";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { checkInRemindersAvailable, checkInRemindersSwitchOn } from "./check-in-reminders.config";
import { CheckInRemindersService, newUnsubscribeToken } from "./check-in-reminders.service";

const ON = { CHECK_IN_REMINDERS_ENABLED: "true", WEB_ORIGIN: "https://app.example.invalid" };

describe("checkInRemindersAvailable", () => {
  it.each([
    ["mailer, switch and origin", true, ON, true],
    ["no mailer", false, ON, false],
    ["switch false", true, { ...ON, CHECK_IN_REMINDERS_ENABLED: "false" }, false],
    ["switch unset", true, { WEB_ORIGIN: ON.WEB_ORIGIN }, false],
    ["switch TRUE in capitals", true, { ...ON, CHECK_IN_REMINDERS_ENABLED: " TRUE " }, true],
    // Production with no web origin: no working unsubscribe link, so no reminders.
    [
      "production without an origin",
      true,
      { CHECK_IN_REMINDERS_ENABLED: "true", NODE_ENV: "production" },
      false,
    ],
  ])("%s: %s", (_case, configured, env, expected) => {
    expect(checkInRemindersAvailable({ configured }, env)).toBe(expected);
  });

  it("reads only exactly true as on", () => {
    expect(checkInRemindersSwitchOn({ CHECK_IN_REMINDERS_ENABLED: "yes" })).toBe(false);
    expect(checkInRemindersSwitchOn({ CHECK_IN_REMINDERS_ENABLED: "1" })).toBe(false);
  });
});

describe("newUnsubscribeToken", () => {
  it("is 32 random bytes as base64url, different each time", () => {
    const a = newUnsubscribeToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(a, "base64url")).toHaveLength(32);
    expect(newUnsubscribeToken()).not.toBe(a);
  });
});

function service(configured: boolean) {
  const transaction = vi.fn();
  const query = vi.fn();
  const getRepository = vi.fn();
  return {
    service: new CheckInRemindersService({ transaction, query, getRepository }, { configured }),
    transaction,
    query,
  };
}

/** The refusal a promise rejects with: its class and the body Nest would answer with. */
async function refusal(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    if (error instanceof HttpException) {
      return { kind: error.constructor.name, body: error.getResponse() };
    }
    throw error;
  }
  throw new Error("expected a refusal");
}

describe("CheckInRemindersService.update refusals", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it("refuses an opt-in while unavailable with 409 reminders_unavailable, writing nothing", async () => {
    Object.assign(process.env, ON);
    const { service: s, transaction } = service(false);
    const answer = await refusal(
      s.update("user_1", { optedIn: true, consentVersion: CHECK_IN_REMINDER_CONSENT.version }),
    );
    expect(answer).toMatchObject({
      kind: ConflictException.name,
      body: { code: "reminders_unavailable" },
    });
    expect(transaction).not.toHaveBeenCalled();
  });

  it("refuses another wording version with 409 consent_outdated, writing nothing", async () => {
    Object.assign(process.env, ON);
    const { service: s, transaction } = service(true);
    const answer = await refusal(
      s.update("user_1", { optedIn: true, consentVersion: "check-in-reminders-0" }),
    );
    expect(answer).toMatchObject({
      kind: ConflictException.name,
      body: { code: "consent_outdated" },
    });
    expect(transaction).not.toHaveBeenCalled();
  });

  it("refuses an opt-in with no version and an unknown key with 400", async () => {
    Object.assign(process.env, ON);
    const { service: s } = service(true);
    await expect(s.update("user_1", { optedIn: true })).rejects.toBeInstanceOf(BadRequestException);
    await expect(s.update("user_1", { optedIn: false, userId: "other" })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it("refuses a malformed unsubscribe body with 400, never quoting it", async () => {
    const { service: s } = service(true);
    const answer = await refusal(s.unsubscribe({ token: "" }));
    expect(answer.kind).toBe(BadRequestException.name);
    expect(JSON.stringify(answer.body)).not.toContain('token":"');
  });
});
