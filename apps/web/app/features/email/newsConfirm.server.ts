import { BackendError } from "@flump/api-client";
import { ConfirmNewsEmailsRequest } from "@flump/api-contract";
import type { ErrorCode } from "@flump/api-contract";
import { postPublicNews } from "./publicNews.server";

/** What the confirm page shows after its button. */
export type NewsConfirmOutcome = "done" | "invalid" | "failed";

const LINK_INVALID: ErrorCode = "link_invalid";

/** The confirm link's token, or null when there is none the backend would take. */
export function newsConfirmToken(value: FormDataEntryValue | null): string | null {
  const parsed = ConfirmNewsEmailsRequest.safeParse({ token: value });
  return parsed.success ? parsed.data.token : null;
}

/** Posts the token to the backend's public confirm. */
export async function confirmNews(request: Request, token: string): Promise<NewsConfirmOutcome> {
  try {
    await postPublicNews(request, "/news-emails/confirm", { token });
    return "done";
  } catch (error) {
    return error instanceof BackendError && error.code === LINK_INVALID ? "invalid" : "failed";
  }
}
