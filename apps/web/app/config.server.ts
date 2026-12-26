/** Matches the backend default port in apps/backend/src/main.ts. */
const DEV_API_BASE_URL = "http://localhost:4000";

/**
 * The backend base URLs for the web server.
 *
 * - `apiBaseUrl` is where the web server itself calls the backend (loaders, actions, the `/api`
 *   proxy). It is `BACKEND_INTERNAL_URL` when set, otherwise `VITE_API_URL`. On Railway the
 *   internal one is the private network (`http://<service>.railway.internal:<port>`): the call
 *   stays inside the project instead of leaving through the public edge and coming back in.
 * - `publicApiBaseUrl` is always `VITE_API_URL`: the only one that may reach a browser or a
 *   person (the MCP server address on the settings page). Never show `apiBaseUrl`.
 */
export interface ApiConfig {
  apiBaseUrl: string;
  publicApiBaseUrl: string;
}

/** The trimmed value as a base URL without trailing slashes, or an error naming the variable. */
function baseUrl(name: string, raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`${name} must be a valid http or https URL`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`${name} must be a valid http or https URL`);
  }
  return raw.replace(/\/+$/, "");
}

/** Hosts where plain http stays off the public internet: Railway's private network and loopback. */
function isPrivateHttpHost(hostname: string): boolean {
  return (
    hostname.endsWith(".railway.internal") ||
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]"
  );
}

/**
 * - VITE_API_URL is trimmed; when set it must be an http or https URL. Unset: an error in
 *   production, otherwise the local backend default.
 * - BACKEND_INTERNAL_URL is optional and server-only, validated the same way.
 * - In production the one the server calls may be plain http only for a `*.railway.internal` host
 *   (Railway's private network has no TLS) or loopback; any other host must be https, since the
 *   call carries the user's bearer token.
 * - Trailing slashes are stripped.
 */
export function loadApiConfig(env: Record<string, string | undefined>): ApiConfig {
  const raw = env.VITE_API_URL?.trim();
  let publicApiBaseUrl: string;
  if (raw) {
    publicApiBaseUrl = baseUrl("VITE_API_URL", raw);
  } else if (env.NODE_ENV === "production") {
    throw new Error("VITE_API_URL must be set in production");
  } else {
    publicApiBaseUrl = DEV_API_BASE_URL;
  }
  const internal = env.BACKEND_INTERNAL_URL?.trim();
  const internalBaseUrl = internal ? baseUrl("BACKEND_INTERNAL_URL", internal) : undefined;
  const apiBaseUrl = internalBaseUrl ?? publicApiBaseUrl;
  if (env.NODE_ENV === "production") {
    const url = new URL(apiBaseUrl);
    if (url.protocol === "http:" && !isPrivateHttpHost(url.hostname)) {
      const name = internalBaseUrl ? "BACKEND_INTERNAL_URL" : "VITE_API_URL";
      throw new Error(
        `${name} must use https in production unless its host ends with .railway.internal or is loopback`,
      );
    }
  }
  return { apiBaseUrl, publicApiBaseUrl };
}

// Fail at server start (same pattern as utils/auth.server.ts), not on the first request.
export const apiConfig = loadApiConfig(process.env);
