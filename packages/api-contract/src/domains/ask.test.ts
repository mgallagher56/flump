import { ASK_QUESTION_IDS as ENGINE_QUESTION_IDS } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { routes, UNCONDITIONAL_UPDATE_ROUTES } from "../manifest.js";
import {
  ASK_QUESTION_IDS,
  AskConsentRequest,
  AskRequest,
  AskResponse,
  AskSavedAnswer,
  AskStatusResponse,
} from "./ask.js";
import { FEATURE_KEYS } from "./features.js";
import { ACCOUNT_EXPORT_SCHEMA_VERSION, AccountExportDocument } from "./profile.js";

describe("ask request", () => {
  it("lists the same questions as finance-engine, in the same order", () => {
    expect([...ASK_QUESTION_IDS]).toEqual([...ENGINE_QUESTION_IDS]);
  });

  it("takes a preset question id and nothing else", () => {
    expect(AskRequest.safeParse({ questionId: "budget-look-over" }).success).toBe(true);
    expect(AskRequest.safeParse({ questionId: "how rich am I" }).success).toBe(false);
    // The figures are always read on the server: a body that sends any is refused.
    expect(
      AskRequest.safeParse({ questionId: "pay-explained", figures: { takeHome: 2000 } }).success,
    ).toBe(false);
  });

  it("takes a yes or no for the consent and nothing else", () => {
    expect(AskConsentRequest.safeParse({ enabled: false }).success).toBe(true);
    expect(AskConsentRequest.safeParse({ enabled: "yes" }).success).toBe(false);
    expect(AskConsentRequest.safeParse({}).success).toBe(false);
  });
});

describe("ask response", () => {
  it("reads each of the four outcomes", () => {
    const answer = AskResponse.parse({
      status: "answer",
      questionId: "pay-explained",
      blocks: [
        {
          kind: "paragraph",
          pieces: [
            { text: "Your take-home pay is " },
            { slot: "take_home", kind: "money", value: 2134.56 },
          ],
        },
        { kind: "list", items: [[{ slot: "tax_region", kind: "label", value: "England" }]] },
      ],
      saved: false,
      remaining: 2,
    });
    expect(answer.status).toBe("answer");
    expect(
      AskResponse.parse({
        status: "missing",
        questionId: "tax-estimate",
        missing: ["salary"],
        notice: null,
      }).status,
    ).toBe("missing");
    expect(
      AskResponse.parse({ status: "fallback", questionId: "tax-estimate", reason: "busy" }).status,
    ).toBe("fallback");
    expect(
      AskResponse.parse({
        status: "limit_reached",
        questionId: "tax-estimate",
        resetsOn: "2027-01-01",
      }).status,
    ).toBe("limit_reached");
  });

  it("refuses a fallback carrying model text, an unknown reason or a negative allowance", () => {
    expect(
      AskResponse.safeParse({
        status: "fallback",
        questionId: "tax-estimate",
        reason: "error",
        text: "I cannot help with that",
      }).success,
    ).toBe(false);
    expect(
      AskResponse.safeParse({ status: "fallback", questionId: "tax-estimate", reason: "nope" })
        .success,
    ).toBe(false);
    expect(
      AskResponse.safeParse({
        status: "answer",
        questionId: "tax-estimate",
        blocks: [],
        saved: true,
        remaining: -1,
      }).success,
    ).toBe(false);
  });

  it("reads the status with a London date for the reset", () => {
    const body = { enabled: true, optedIn: false, used: 0, limit: 3, resetsOn: "2027-01-01" };
    expect(AskStatusResponse.parse(body)).toEqual(body);
    expect(AskStatusResponse.safeParse({ ...body, resetsOn: "2027-13-01" }).success).toBe(false);
  });

  it("saves an answer as text and slot ids only, never a filled value", () => {
    expect(
      AskSavedAnswer.safeParse({ blocks: [{ kind: "heading", pieces: [{ slot: "a" }] }] }).success,
    ).toBe(true);
    expect(
      AskSavedAnswer.safeParse({
        blocks: [{ kind: "heading", pieces: [{ slot: "a", kind: "money", value: 10 }] }],
      }).success,
    ).toBe(false);
  });
});

describe("ask routes", () => {
  it("puts asking behind the ask flag, and leaves the status and the way out open", () => {
    expect(FEATURE_KEYS).toContain("ask");
    expect(routes.ask.ask.feature).toBe("ask");
    expect("feature" in routes.ask.status).toBe(false);
    expect("feature" in routes.ask.setConsent).toBe(false);
  });

  it("is signed-in only, and asking answers 200 without an idempotency key", () => {
    for (const route of Object.values(routes.ask)) {
      expect(route.auth, route.id).toBe("user");
    }
    expect(routes.ask.ask.status).toBe(200);
    expect(UNCONDITIONAL_UPDATE_ROUTES).toContain("ask.setConsent");
  });
});

describe("the export's ask sections", () => {
  it("read as empty from an older backend that does not send them", () => {
    const sections = Object.fromEntries(
      Object.keys(AccountExportDocument.shape)
        .filter((k) => !["schemaVersion", "exportedAt", "userId", "notes"].includes(k))
        .map((k) => [
          k,
          ["profile", "retirementPlan", "billingCustomer", "checkInReminderConsent"].includes(k)
            ? null
            : [],
        ]),
    );
    const { askAnswers: _answers, askUsage: _usage, ...older } = sections;
    const doc = AccountExportDocument.parse({
      schemaVersion: ACCOUNT_EXPORT_SCHEMA_VERSION,
      exportedAt: "2026-12-19T09:00:00.000Z",
      userId: "user_1",
      ...older,
    });
    expect(doc.askAnswers).toEqual([]);
    expect(doc.askUsage).toEqual([]);
  });
});
