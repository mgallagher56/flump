import { describe, expect, it } from "vite-plus/test";
import {
  CheckInRemindersResponse,
  UnsubscribeCheckInRemindersRequest,
  UpdateCheckInRemindersRequest,
} from "./check-in-reminders.js";
import {
  ConfirmNewsEmailsRequest,
  NewsEmailsResponse,
  RequestNewsEmailsRequest,
  ResendWebhookResponse,
  UpdateNewsEmailsRequest,
} from "./news-emails.js";

const takesReminders = (body: unknown) => UpdateCheckInRemindersRequest.safeParse(body).success;
const stops = (token: string) => UnsubscribeCheckInRemindersRequest.safeParse({ token }).success;
const takesNews = (body: unknown) => UpdateNewsEmailsRequest.safeParse(body).success;
const confirms = (token: string) => ConfirmNewsEmailsRequest.safeParse({ token }).success;

// PECR regulation 22: an email like these needs consent, and Flump records which wording was agreed
// to. So turning one on names the wording, and turning one off asks for nothing.
describe("the check-in reminder choice", () => {
  it("turns on with the wording agreed to, and off with nothing more", () => {
    const on = { optedIn: true, consentVersion: "check-in-reminders-1" };
    expect(UpdateCheckInRemindersRequest.parse(on)).toEqual(on);
    expect(UpdateCheckInRemindersRequest.parse({ optedIn: false })).toEqual({ optedIn: false });
    expect(takesReminders({ optedIn: true })).toBe(false);
    expect(takesReminders({ optedIn: true, consentVersion: "" })).toBe(false);
    expect(takesReminders({ consentVersion: "check-in-reminders-1" })).toBe(false);
  });

  it("stops by the token in the email alone", () => {
    expect(["", "t", "t".repeat(128), "t".repeat(129)].map(stops)).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });

  it("answers whether reminders can be sent and whether they are on", () => {
    const answer = { available: true, optedIn: false };
    expect(CheckInRemindersResponse.parse(answer)).toEqual(answer);
    expect(CheckInRemindersResponse.safeParse({}).success).toBe(false);
  });
});

describe("the news email choice", () => {
  it("joins with the wording agreed to, and leaves with nothing more", () => {
    const join = { subscribed: true, consentVersion: "news-emails-1", source: "sign_up" };
    expect(UpdateNewsEmailsRequest.parse(join)).toEqual(join);
    expect(UpdateNewsEmailsRequest.parse({ subscribed: false })).toEqual({
      subscribed: false,
      source: "settings",
    });
    expect(takesNews({ subscribed: true })).toBe(false);
    expect(takesNews({ subscribed: true, consentVersion: "" })).toBe(false);
  });

  it("never records a signed-in choice as made on the website", () => {
    expect(takesNews({ subscribed: false, source: "site" })).toBe(false);
  });

  it("signs up from the website by a real address and the wording, then by the emailed token", () => {
    const form = { email: "sam@example.com", consentVersion: "news-emails-1" };
    expect(RequestNewsEmailsRequest.parse(form)).toEqual(form);
    expect(RequestNewsEmailsRequest.safeParse({ ...form, email: "sam" }).success).toBe(false);
    expect(RequestNewsEmailsRequest.safeParse({ email: form.email }).success).toBe(false);
    expect(["", "t", "t".repeat(2048), "t".repeat(2049)].map(confirms)).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });

  it("answers the choice, and the sender's webhook, in full", () => {
    const answer = { available: true, subscribed: false };
    expect(NewsEmailsResponse.parse(answer)).toEqual(answer);
    expect(NewsEmailsResponse.safeParse({}).success).toBe(false);
    expect(ResendWebhookResponse.safeParse({ received: true }).success).toBe(true);
    expect(ResendWebhookResponse.safeParse({}).success).toBe(false);
  });
});
