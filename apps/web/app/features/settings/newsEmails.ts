import type { NewsEmailsResponse } from "@flump/api-contract";

/** Settings route action intent for the news and offers email switch. */
export const NEWS_EMAILS_INTENT = "news-emails" as const;

export type NewsEmailsActionData =
  | { intent: typeof NEWS_EMAILS_INTENT; ok: true; news: NewsEmailsResponse }
  | { intent: typeof NEWS_EMAILS_INTENT; ok: false; reason: "unverified" | "failed" };
