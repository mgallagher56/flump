import { RequestNewsEmailsRequest } from "@flump/api-contract";
import { postPublicNews } from "./publicNews.server";

/** What the sign-up form shows after its button. `sent` says nothing about the address. */
export type NewsSignUpOutcome = "sent" | "invalid" | "failed";

/**
 * Asks the backend to email a confirm link. It adds nobody, and the backend answers the same
 * whether or not the address is on the list.
 */
export async function requestNewsLink(
  request: Request,
  form: FormData,
): Promise<NewsSignUpOutcome> {
  const email = form.get("email");
  const parsed = RequestNewsEmailsRequest.safeParse({
    email: typeof email === "string" ? email.trim() : email,
    consentVersion: form.get("consentVersion"),
  });
  if (!parsed.success) {
    return parsed.error.issues.some((issue) => issue.path[0] === "email") ? "invalid" : "failed";
  }
  try {
    await postPublicNews(request, "/news-emails/site-requests", parsed.data);
    return "sent";
  } catch {
    return "failed";
  }
}
