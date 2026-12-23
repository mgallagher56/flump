import { UserEmailResponse } from "@flump/api-contract";
import { backendFetch } from "~/services/backend-client.server";

/**
 * The email the person signs in with, read from the sign-in provider through the backend. Any failure (a 404 from an older backend too)
 * gives null, so the page still renders and says the email cannot be shown.
 */
export const readAccountEmail = async (
  accessToken: string,
  signal: AbortSignal,
): Promise<string | null> => {
  try {
    const res = await backendFetch("/user-profile/email", {
      accessToken,
      signal,
      schema: UserEmailResponse,
    });
    return res.email ?? null;
  } catch {
    return null;
  }
};
