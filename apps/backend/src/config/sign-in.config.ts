type Env = Record<string, string | undefined>;

/** Cloudflare's published test secrets. The one starting `1x` lets everyone through. */
const TURNSTILE_TEST_SECRET = /^[123]x0+AA$/;

export const isTurnstileTestSecret = (secret: string): boolean =>
  TURNSTILE_TEST_SECRET.test(secret);

/** What Flump's own sign-in needs besides the switch. */
const NEEDED = [
  "TURNSTILE_SECRET_KEY",
  // Without it every web visitor would share the web server's own limits.
  "WEB_CLIENT_IP_HMAC_KEY",
  "WEB_ORIGIN",
  "WORKOS_API_KEY",
  "WORKOS_CLIENT_ID",
] as const;

export interface SignInConfig {
  turnstileSecret: string;
  webOrigin: URL;
  workosApiKey: string;
  workosClientId: string;
}

/** `OWN_SIGN_IN=true`. Off, people sign in on WorkOS's hosted page. */
function isOwnSignInOn(env: Env): boolean {
  return env.OWN_SIGN_IN?.trim().toLowerCase() === "true";
}

/** The variables that are missing while the switch is on. */
export function missingSignInVariables(env: Env): Array<string> {
  return isOwnSignInOn(env) ? NEEDED.filter((name) => !env[name]?.trim()) : [];
}

/** Null when off. The boot guard has already refused a switch with anything missing. */
export function signInConfig(env: Env): SignInConfig | null {
  if (!isOwnSignInOn(env) || missingSignInVariables(env).length > 0) {
    return null;
  }
  const value = (name: (typeof NEEDED)[number]) => env[name]?.trim() ?? "";
  return {
    turnstileSecret: value("TURNSTILE_SECRET_KEY"),
    webOrigin: new URL(value("WEB_ORIGIN")),
    workosApiKey: value("WORKOS_API_KEY"),
    workosClientId: value("WORKOS_CLIENT_ID"),
  };
}
