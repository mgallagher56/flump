import { z } from "zod";
import { IsoDateTime, Uuid } from "../primitives.js";

/**
 * "Send feedback" (spec 11 Dec 2026): a signed-in person sends a short note from the web or phone
 * app; the owner reads it in a private admin inbox (BETA_ADMIN_USER_IDS) and may link it to a
 * GitHub issue and a Trello card. Only what the person types plus kind, source, app version and
 * platform is sent: never figures, screenshots, app state or device ids.
 */

/** The longest message, counted after trimming. */
export const FEEDBACK_MESSAGE_MAX = 4000;

/** The longest source key (a route key or screen name such as `app.budget` or `mobile.more`). */
export const FEEDBACK_SOURCE_MAX = 64;

/** The longest app version string (`1.4.0`, `1.4.0+812`, `2026.12.11-rc.1`). */
export const FEEDBACK_APP_VERSION_MAX = 32;

/** The longest GitHub issue or Trello card URL stored. */
export const FEEDBACK_LINK_MAX = 300;

/** The most reports the admin list returns, newest first. */
export const FEEDBACK_ADMIN_LIST_MAX = 500;

export const FeedbackKind = z.enum(["bug", "problem", "idea"]);
export type FeedbackKind = z.infer<typeof FeedbackKind>;

export const FeedbackPlatform = z.enum(["web", "ios", "android"]);
export type FeedbackPlatform = z.infer<typeof FeedbackPlatform>;

export const FeedbackStatus = z.enum(["new", "accepted", "dismissed"]);
export type FeedbackStatus = z.infer<typeof FeedbackStatus>;

/** Tab, line feed and carriage return: the only control characters a message may hold. */
const ALLOWED_CONTROL_CODES = new Set([9, 10, 13]);

/** Whether the text holds a C0 control character (other than the three above) or DEL. */
const hasControlCharacter = (text: string): boolean => {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if ((code < 32 && !ALLOWED_CONTROL_CODES.has(code)) || code === 127) {
      return true;
    }
  }
  return false;
};

/**
 * Whether the text holds a lone UTF-16 surrogate: half of a pair with no other half, which JSON
 * can carry as an escape (`"\ud800"`). It is not a character and has no UTF-8 form, so the
 * Postgres driver would store U+FFFD in its place and the owner would read a note other than the
 * one sent. (NUL, which Postgres refuses in a text column and which would fail the insert with a
 * 500, is caught by the control character check above.)
 */
const hasLoneSurrogate = (text: string): boolean => {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0xd8_00 && code <= 0xdb_ff) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc_00 && next <= 0xdf_ff) {
        i++;
        continue;
      }
      return true;
    }
    if (code >= 0xdc_00 && code <= 0xdf_ff) {
      return true;
    }
  }
  return false;
};

/**
 * 1 to 4,000 characters after trimming, line breaks allowed, no other control characters and no
 * lone surrogates, so every message that passes can be stored as sent.
 */
export const FeedbackMessage = z
  .string()
  .trim()
  .min(1, "must not be empty")
  .max(FEEDBACK_MESSAGE_MAX, `must be ${FEEDBACK_MESSAGE_MAX} characters or fewer`)
  .refine((v) => !hasControlCharacter(v), "must not contain control characters")
  .refine((v) => !hasLoneSurrogate(v), "must be valid Unicode text");

/** A route key or screen name: a letter, then letters, digits, dots, underscores or hyphens. */
export const FeedbackSource = z
  .string()
  .regex(
    new RegExp(`^[A-Za-z][A-Za-z0-9._-]{0,${FEEDBACK_SOURCE_MAX - 1}}$`),
    "must be a route key or screen name",
  );

/** A version string: a letter or digit, then letters, digits, dots, plus signs or hyphens. */
export const FeedbackAppVersion = z
  .string()
  .regex(
    new RegExp(`^[A-Za-z0-9][A-Za-z0-9.+-]{0,${FEEDBACK_APP_VERSION_MAX - 1}}$`),
    "must be a version string",
  );

/** `https://github.com/<owner>/<repo>/issues/<n>`, nothing before or after. */
export const GITHUB_ISSUE_URL_PATTERN =
  /^https:\/\/github\.com\/[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}\/issues\/[1-9][0-9]{0,9}$/;

/** `https://trello.com/c/<8-character card id>`, optionally followed by `/<card slug>`. */
export const TRELLO_CARD_URL_PATTERN =
  /^https:\/\/trello\.com\/c\/[A-Za-z0-9]{8}(?:\/[A-Za-z0-9._~%-]{1,200})?$/;

export const GithubIssueUrl = z
  .string()
  .trim()
  .max(FEEDBACK_LINK_MAX)
  .regex(GITHUB_ISSUE_URL_PATTERN, "must be https://github.com/<owner>/<repo>/issues/<number>");

export const TrelloCardUrl = z
  .string()
  .trim()
  .max(FEEDBACK_LINK_MAX)
  .regex(TRELLO_CARD_URL_PATTERN, "must be https://trello.com/c/<card>");

/** POST /feedback */
export const CreateFeedbackRequest = z.strictObject({
  kind: FeedbackKind,
  message: FeedbackMessage,
  source: FeedbackSource,
  appVersion: FeedbackAppVersion,
  platform: FeedbackPlatform,
});
export type CreateFeedbackRequest = z.infer<typeof CreateFeedbackRequest>;

/** POST /feedback: the new report's id only. */
export const CreateFeedbackResponse = z.strictObject({
  id: Uuid,
});
export type CreateFeedbackResponse = z.infer<typeof CreateFeedbackResponse>;

/** GET /beta/admin/feedback: an optional status filter. */
export const FeedbackListQuery = z.strictObject({
  status: FeedbackStatus.optional(),
});
export type FeedbackListQuery = z.infer<typeof FeedbackListQuery>;

/**
 * One report in the admin inbox. `senderEmail` is the sender's sign-in email, read from the
 * sign-in provider at request time for the admin only (so the owner can reply by email himself),
 * never stored by Flump; null when the provider has none or could not answer. `updatedAt` is the
 * version a PATCH sends back as `If-Match`.
 */
export const FeedbackReportDto = z.strictObject({
  id: Uuid,
  kind: FeedbackKind,
  message: z.string(),
  source: z.string(),
  appVersion: z.string(),
  platform: FeedbackPlatform,
  status: FeedbackStatus,
  githubIssueUrl: z.string().nullable(),
  trelloCardUrl: z.string().nullable(),
  senderEmail: z.string().nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type FeedbackReportDto = z.infer<typeof FeedbackReportDto>;

/** GET /beta/admin/feedback: newest first, at most FEEDBACK_ADMIN_LIST_MAX. */
export const FeedbackReportListResponse = z.strictObject({
  reports: z.array(FeedbackReportDto),
});
export type FeedbackReportListResponse = z.infer<typeof FeedbackReportListResponse>;

/**
 * PATCH /beta/admin/feedback/:id: at least one field. A link set to null is removed. The message
 * and the sender's fields are never changed.
 */
export const UpdateFeedbackReportRequest = z
  .strictObject({
    status: FeedbackStatus.optional(),
    githubIssueUrl: GithubIssueUrl.nullable().optional(),
    trelloCardUrl: TrelloCardUrl.nullable().optional(),
  })
  .refine(
    (body) =>
      body.status !== undefined ||
      body.githubIssueUrl !== undefined ||
      body.trelloCardUrl !== undefined,
    { message: "send at least one of status, githubIssueUrl or trelloCardUrl" },
  );
export type UpdateFeedbackReportRequest = z.infer<typeof UpdateFeedbackReportRequest>;
