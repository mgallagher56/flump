import { parseUmamiConfig, umamiScriptAttributes } from "@repo/ui/analytics";
import type { UmamiConfig } from "@repo/ui/analytics";

type Env = Record<string, string | undefined>;

/**
 * Counting visits in the app with Flump's own Umami (runbook `docs/runbooks/umami.md`). Off unless
 * `UMAMI_URL` is an https origin and `UMAMI_APP_ID` a UUID: then no script tag, no CSP change and
 * nothing sent. Read per request, like the app's other server settings.
 */
export const appUmamiConfig = (env: Env = process.env): UmamiConfig | null =>
  parseUmamiConfig(env.UMAMI_URL, env.UMAMI_APP_ID);

/** The script tag's attributes for the root document, or null when counting is off. */
export type UmamiScript = ReadonlyArray<readonly [name: string, value: string]>;

/**
 * The tag for this request: Umami counts only the app's own host (the request's, so staging and
 * production each count themselves), and every payload passes through the app's hook
 * (`services/analytics.ts`) first. Null when counting is off or the host is not a plain name.
 */
export function appUmamiScript(requestUrl: string, env: Env = process.env): UmamiScript | null {
  const config = appUmamiConfig(env);
  if (!config) {
    return null;
  }
  try {
    return umamiScriptAttributes(config, [new URL(requestUrl).hostname]);
  } catch {
    return null;
  }
}
