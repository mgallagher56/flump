import type { ResendContactsConfig } from "./resend-contacts";

type Env = Record<string, string | undefined>;

/** The list at Resend, or null unless both variables are set. */
export function resendContactsConfig(env: Env): ResendContactsConfig | null {
  const apiKey = env.RESEND_CONTACTS_API_KEY?.trim() ?? "";
  const segmentId = env.RESEND_NEWS_SEGMENT_ID?.trim() ?? "";
  return apiKey && segmentId ? { apiKey, segmentId } : null;
}

export function resendWebhookSecret(env: Env): string | null {
  return env.RESEND_WEBHOOK_SECRET?.trim() || null;
}
