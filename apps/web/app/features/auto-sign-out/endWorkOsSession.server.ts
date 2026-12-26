import { backendFetch } from "~/services/backend-client.server";
import { safeErrorSummary } from "~/utils/safeErrorSummary";

const TIMEOUT_MS = 3000;
const REMEMBERED_MS = 60_000;
const ending = new Map<string, Promise<void>>();

export function endWorkOsSession(accessToken: string): Promise<void> {
  const known = ending.get(accessToken);
  if (known !== undefined) {
    return known;
  }
  const asked = askToEnd(accessToken);
  ending.set(accessToken, asked);
  setTimeout(() => ending.delete(accessToken), REMEMBERED_MS).unref();
  return asked;
}

async function askToEnd(accessToken: string): Promise<void> {
  try {
    await backendFetch("/session/sign-out", {
      accessToken,
      method: "POST",
      schema: null,
      allowEmpty: true,
      timeoutMs: TIMEOUT_MS,
    });
  } catch (error) {
    console.warn("Session not ended at WorkOS:", safeErrorSummary(error));
  }
}
