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

/**
 * - VITE_API_URL is trimmed; when set it must be an http or https URL. Unset: an error in
 *   production, otherwise the local backend default.
 * - BACKEND_INTERNAL_URL is optional and server-only, validated the same way (plain http is
 *   allowed: Railway's private network has no TLS).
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
  return {
    apiBaseUrl: internal ? baseUrl("BACKEND_INTERNAL_URL", internal) : publicApiBaseUrl,
    publicApiBaseUrl,
  };
}

// Fail at server start (same pattern as utils/auth.server.ts), not on the first request.
export const apiConfig = loadApiConfig(process.env);
