import { describe, expect, it } from "vite-plus/test";
import { ACCOUNT_EXPORT_SCHEMA_VERSION, AccountExportDocument } from "./account-export.js";
import {
  CreateFeedbackRequest,
  FEEDBACK_MESSAGE_MAX,
  FeedbackListQuery,
  GithubIssueUrl,
  TrelloCardUrl,
  UpdateFeedbackReportRequest,
} from "./feedback.js";

const valid = {
  kind: "bug",
  message: "The budget page does not load.",
  source: "app.budget",
  appVersion: "1.4.0",
  platform: "web",
} as const;

const accepts = (body: Record<string, string | number | null>) =>
  CreateFeedbackRequest.safeParse(body).success;

describe("CreateFeedbackRequest", () => {
  it("accepts a plain report and stores the message without surrounding spaces", () => {
    const parsed = CreateFeedbackRequest.parse({ ...valid, message: "  Line one\nLine two  " });
    expect(parsed.message).toBe("Line one\nLine two");
    expect(parsed).toMatchObject({ kind: "bug", source: "app.budget", platform: "web" });
  });

  it("takes only the three kinds and the three platforms", () => {
    for (const kind of ["bug", "problem", "idea"]) {
      expect(accepts({ ...valid, kind }), kind).toBe(true);
    }
    for (const platform of ["web", "ios", "android"]) {
      expect(accepts({ ...valid, platform }), platform).toBe(true);
    }
    expect(accepts({ ...valid, kind: "praise" })).toBe(false);
    expect(accepts({ ...valid, platform: "windows" })).toBe(false);
  });

  it("counts the message length after trimming: 4000 characters pass, 4001 fail, blank fails", () => {
    expect(accepts({ ...valid, message: "a".repeat(FEEDBACK_MESSAGE_MAX) })).toBe(true);
    expect(accepts({ ...valid, message: `  ${"a".repeat(FEEDBACK_MESSAGE_MAX)}  ` })).toBe(true);
    expect(accepts({ ...valid, message: "a".repeat(FEEDBACK_MESSAGE_MAX + 1) })).toBe(false);
    expect(accepts({ ...valid, message: "a" })).toBe(true);
    expect(accepts({ ...valid, message: "   \n  " })).toBe(false);
  });

  it("refuses control characters other than tab and line breaks", () => {
    expect(accepts({ ...valid, message: "a\tb\r\nc" })).toBe(true);
    expect(accepts({ ...valid, message: `a${String.fromCharCode(0)}b` })).toBe(false);
    expect(accepts({ ...valid, message: `a${String.fromCharCode(27)}b` })).toBe(false);
    expect(accepts({ ...valid, message: `a${String.fromCharCode(127)}b` })).toBe(false);
  });

  it("refuses a lone surrogate, which has no UTF-8 form, and keeps a paired one", () => {
    const high = String.fromCharCode(0xd8_3d);
    const low = String.fromCharCode(0xde_00);
    // A whole pair (U+1F600) is one character and passes, at the start, middle and end.
    expect(accepts({ ...valid, message: `${high}${low}` })).toBe(true);
    expect(accepts({ ...valid, message: `a${high}${low}b` })).toBe(true);
    // Each half alone fails, wherever it is, and so do the halves the wrong way round.
    for (const message of [`a${high}`, `${high}b`, `a${low}`, `${low}b`, `${low}${high}`]) {
      expect(accepts({ ...valid, message }), JSON.stringify(message)).toBe(false);
    }
    // The edges of each range: U+D7FF and U+E000 are ordinary characters.
    expect(accepts({ ...valid, message: `a${String.fromCharCode(0xd7_ff)}` })).toBe(true);
    expect(accepts({ ...valid, message: `a${String.fromCharCode(0xe0_00)}` })).toBe(true);
    expect(accepts({ ...valid, message: `a${String.fromCharCode(0xd8_00)}` })).toBe(false);
    expect(accepts({ ...valid, message: `a${String.fromCharCode(0xdf_ff)}` })).toBe(false);
    // The last high half is still a high half, and pairs with the first and the last low half.
    const lastHigh = String.fromCharCode(0xdb_ff);
    const [firstLow, lastLow] = [String.fromCharCode(0xdc_00), String.fromCharCode(0xdf_ff)];
    expect(accepts({ ...valid, message: `a${lastHigh}` })).toBe(false);
    expect(accepts({ ...valid, message: `a${firstLow}` })).toBe(false);
    expect(accepts({ ...valid, message: `${lastHigh}${firstLow}${high}${lastLow}` })).toBe(true);
    // A high half before the first ordinary character past the range is alone.
    expect(accepts({ ...valid, message: `${high}${String.fromCharCode(0xe0_00)}` })).toBe(false);
    // A lone surrogate sent as a JSON escape arrives the same way.
    const json = JSON.stringify({ ...valid, message: "MESSAGE" });
    const body: unknown = JSON.parse(json.replace("MESSAGE", String.raw`a\ud800b`));
    expect(CreateFeedbackRequest.safeParse(body).success).toBe(false);
  });

  it("takes a short source key of safe characters only", () => {
    expect(accepts({ ...valid, source: "mobile.more" })).toBe(true);
    expect(accepts({ ...valid, source: `a${"b".repeat(63)}` })).toBe(true);
    expect(accepts({ ...valid, source: `a${"b".repeat(64)}` })).toBe(false);
    for (const source of ["", "1app", "app/budget", "app budget", "<script>", ".app"]) {
      expect(accepts({ ...valid, source }), source).toBe(false);
    }
  });

  it("takes a short version string of safe characters only", () => {
    for (const appVersion of ["1.4.0", "1.4.0+812", "2026.12.11-rc.1"]) {
      expect(accepts({ ...valid, appVersion }), appVersion).toBe(true);
    }
    expect(accepts({ ...valid, appVersion: `1${"0".repeat(31)}` })).toBe(true);
    expect(accepts({ ...valid, appVersion: `1${"0".repeat(32)}` })).toBe(false);
    for (const appVersion of ["", "-1", "1.0 beta", "1.0;drop"]) {
      expect(accepts({ ...valid, appVersion }), appVersion).toBe(false);
    }
  });

  it("is strict: no user id, figures or other fields ride along", () => {
    expect(accepts({ ...valid, userId: "user_x" })).toBe(false);
    expect(accepts({ ...valid, screenshot: "data:" })).toBe(false);
    const { source: _source, ...missing } = valid;
    expect(accepts(missing)).toBe(false);
  });
});

describe("feedback links", () => {
  it("takes a GitHub issue URL in exactly the https://github.com/<owner>/<repo>/issues/<n> form", () => {
    expect(GithubIssueUrl.safeParse("https://github.com/flump-app/flump/issues/42").success).toBe(
      true,
    );
    expect(GithubIssueUrl.safeParse(" https://github.com/a/b.c_d-e/issues/1 ").data).toBe(
      "https://github.com/a/b.c_d-e/issues/1",
    );
    for (const url of [
      "http://github.com/a/b/issues/1",
      "https://github.com.evil.example/a/b/issues/1",
      "https://github.com/a/b/issues/0",
      "https://github.com/a/b/pull/1",
      "https://github.com/a/b/issues/1#x",
      "https://github.com/a/b/issues/1/",
      "https://github.com/a/b/issues/new",
      "https://github.com/-a/b/issues/1",
      "javascript:alert(1)",
    ]) {
      expect(GithubIssueUrl.safeParse(url).success, url).toBe(false);
    }
  });

  it("takes a Trello card URL in the https://trello.com/c/<card> form", () => {
    expect(TrelloCardUrl.safeParse("https://trello.com/c/AbCd1234").success).toBe(true);
    expect(TrelloCardUrl.safeParse("https://trello.com/c/AbCd1234/12-fix-budget").success).toBe(
      true,
    );
    expect(TrelloCardUrl.safeParse(" https://trello.com/c/AbCd1234 ").data).toBe(
      "https://trello.com/c/AbCd1234",
    );
    for (const url of [
      "http://trello.com/c/AbCd1234",
      "https://trello.com/b/AbCd1234",
      "https://trello.com/c/AbCd123",
      "https://trello.com.evil.example/c/AbCd1234",
      "https://trello.com/c/AbCd1234/a b",
      "https://trello.com/c/AbCd1234?x=1",
    ]) {
      expect(TrelloCardUrl.safeParse(url).success, url).toBe(false);
    }
  });
});

describe("UpdateFeedbackReportRequest", () => {
  it("needs at least one field, and null removes a link", () => {
    expect(UpdateFeedbackReportRequest.safeParse({}).success).toBe(false);
    expect(UpdateFeedbackReportRequest.parse({ status: "accepted" })).toEqual({
      status: "accepted",
    });
    expect(UpdateFeedbackReportRequest.parse({ githubIssueUrl: null })).toEqual({
      githubIssueUrl: null,
    });
    expect(UpdateFeedbackReportRequest.parse({ trelloCardUrl: null })).toEqual({
      trelloCardUrl: null,
    });
    expect(UpdateFeedbackReportRequest.safeParse({ status: "closed" }).success).toBe(false);
    expect(UpdateFeedbackReportRequest.safeParse({ trelloCardUrl: "https://x.y" }).success).toBe(
      false,
    );
  });

  it("cannot change the message or the sender", () => {
    expect(UpdateFeedbackReportRequest.safeParse({ message: "edited" }).success).toBe(false);
    expect(UpdateFeedbackReportRequest.safeParse({ status: "new", userId: "user_x" }).success).toBe(
      false,
    );
  });
});

describe("FeedbackListQuery", () => {
  it("filters by a known status only", () => {
    expect(FeedbackListQuery.parse({})).toEqual({});
    expect(FeedbackListQuery.parse({ status: "dismissed" })).toEqual({ status: "dismissed" });
    expect(FeedbackListQuery.safeParse({ status: "all" }).success).toBe(false);
  });
});

describe("the export's feedbackReports section", () => {
  it("reads as empty from an older backend that does not send it", () => {
    const sections = Object.fromEntries(
      Object.keys(AccountExportDocument.shape)
        .filter((k) => !["schemaVersion", "exportedAt", "userId", "notes"].includes(k))
        .map((k) => [
          k,
          [
            "profile",
            "retirementPlan",
            "billingCustomer",
            "checkInReminderConsent",
            "newsEmails",
            "aiDataAccess",
          ].includes(k)
            ? null
            : [],
        ]),
    );
    const { feedbackReports: _dropped, ...older } = sections;
    const doc = AccountExportDocument.parse({
      schemaVersion: ACCOUNT_EXPORT_SCHEMA_VERSION,
      exportedAt: "2026-12-11T09:00:00.000Z",
      userId: "user_1",
      ...older,
    });
    expect(doc.feedbackReports).toEqual([]);
  });
});
