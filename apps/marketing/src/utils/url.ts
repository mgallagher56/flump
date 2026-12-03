declare global {
  interface Window {
    /** The app's address, when the page that loaded this script set one. */
    __FLUMP_APP_URL__?: string;
  }
}

const matchesDomain = (hostname: string, domain: string): boolean =>
  hostname === domain || hostname.endsWith(`.${domain}`);

export const isRailwayHost = (hostname: string): boolean => matchesDomain(hostname, "railway.app");

export const getAppUrl = (): string => {
  // 1. Injected global override (e.g. from SSR HTML template)
  const injected = typeof window === "undefined" ? undefined : window.__FLUMP_APP_URL__;
  if (injected) {
    return injected;
  }

  // 2. Explicit environment variable
  const env = typeof globalThis !== "undefined" ? (globalThis as any).process?.env : undefined;
  if (env?.VITE_APP_URL) {
    return env.VITE_APP_URL;
  }
  if (import.meta !== undefined && import.meta.env?.VITE_APP_URL) {
    return import.meta.env.VITE_APP_URL;
  }

  // 3. Client-side browser checks
  if (typeof window !== "undefined" && window.location) {
    const hostname = window.location.hostname;
    if (hostname === "localhost" || hostname === "127.0.0.1") {
      return "http://localhost:5173";
    }
    if (isRailwayHost(hostname)) {
      return "https://web-production-845e6c.up.railway.app";
    }
    return "https://web-production-845e6c.up.railway.app";
  }

  // 4. Server-side development & environment checks (Bun / Node / Vite SSR)
  if (env?.RAILWAY_SERVICE_WEB_URL) {
    return env.RAILWAY_SERVICE_WEB_URL.startsWith("http")
      ? env.RAILWAY_SERVICE_WEB_URL
      : `https://${env.RAILWAY_SERVICE_WEB_URL}`;
  }
  if (env?.RAILWAY_PUBLIC_DOMAIN) {
    return "https://web-production-845e6c.up.railway.app";
  }
  if (env?.NODE_ENV === "production" || (import.meta !== undefined && import.meta.env?.PROD)) {
    return "https://web-production-845e6c.up.railway.app";
  }

  return "http://localhost:5173";
};
