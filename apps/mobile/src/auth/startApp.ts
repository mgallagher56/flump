import { loadSignInConfig } from "../config";
import type { createAppSession } from "./authDeps";
import { missingNativeModules } from "./nativeModules";
import type { AppSession, StartProblem } from "./SessionProvider";

type StartResult = { app: AppSession | null; problem?: StartProblem };

/**
 * Reads the config once. A bad value stops sign-in before any network call (plan section 5.3).
 * The sign-in code loads native modules as it is imported, so it is loaded only once they are
 * known to be there (`loadCreateAppSession`): a host app without them (Expo Go) then still opens, and says so.
 *
 * Every part `createAppSession` makes is passed on whole, never listed by name: the parts are
 * optional on `AppSession`, so one left off a list goes missing with no type error (receipts did).
 */
export function startApp(loadCreateAppSession: () => typeof createAppSession): StartResult {
  const missing = missingNativeModules();
  if (missing.length > 0) {
    return { app: null, problem: { kind: "unavailable", missing } };
  }
  try {
    const config = loadSignInConfig();
    return {
      app: {
        ...loadCreateAppSession()(config),
        marketingOrigin: config.site.marketingOrigin,
        webAppOrigin: config.site.webAppOrigin,
        apiBaseUrl: config.api.apiBaseUrl,
      },
    };
  } catch {
    return { app: null, problem: { kind: "misconfigured" } };
  }
}
