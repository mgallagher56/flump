/**
 * The seed and session cookies' storage drivers, on their own so a caller that only reads a cookie
 * (the marketing header) does not pull in the profile and tax-year code `persistence.ts` needs.
 * `persistence.ts` re-exports this module, so the package root is unchanged and the driver state
 * stays one instance.
 */

/** Cookies are Secure on https pages, so the seed never travels over plain http. */
function secureAttr(): string {
  try {
    return typeof window !== "undefined" && window.location?.protocol === "https:"
      ? "; Secure"
      : "";
  } catch {
    return "";
  }
}

/**
 * Storage driver interface decoupling persistence mechanics from browser globals.
 */
export interface SeedStorageDriver {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  getCookie(name: string): string | null;
  setCookie(name: string, value: string, maxAgeSeconds: number, domain?: string): void;
  removeCookie(name: string, domain?: string): void;
}

/**
 * In-memory storage driver for pure calculation tests and server-side execution.
 */
export class InMemoryStorageDriver implements SeedStorageDriver {
  private items = new Map<string, string>();
  private cookies = new Map<string, string>();

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
  removeItem(key: string): void {
    this.items.delete(key);
  }
  getCookie(name: string): string | null {
    return this.cookies.get(name) ?? null;
  }
  setCookie(name: string, value: string): void {
    this.cookies.set(name, value);
  }
  removeCookie(name: string): void {
    this.cookies.delete(name);
  }
  clear(): void {
    this.items.clear();
    this.cookies.clear();
  }
}

/**
 * Browser storage driver accessing localStorage and document.cookie safely. Where the browser
 * blocks storage, reading `window.localStorage` itself throws, so it is only read inside a try.
 */
export class BrowserStorageDriver implements SeedStorageDriver {
  getItem(key: string): string | null {
    if (typeof window === "undefined") {
      return null;
    }
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  setItem(key: string, value: string): void {
    if (typeof window === "undefined") {
      return;
    }
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore storage write quota or security errors
    }
  }

  removeItem(key: string): void {
    if (typeof window === "undefined") {
      return;
    }
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore
    }
  }

  getCookie(name: string): string | null {
    if (typeof document === "undefined") {
      return null;
    }
    try {
      return parseCookieValue(document.cookie, name);
    } catch {
      // Broken percent-encoding reads as no cookie, as on the header path.
      return null;
    }
  }

  setCookie(name: string, value: string, maxAgeSeconds: number, domain?: string): void {
    if (typeof document === "undefined") {
      return;
    }
    try {
      const domainAttr = domain ? `; domain=${domain}` : "";
      document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax${domainAttr}${secureAttr()}`;
    } catch {
      // Ignore
    }
  }

  removeCookie(name: string, domain?: string): void {
    if (typeof document === "undefined") {
      return;
    }
    try {
      const domainAttr = domain ? `; domain=${domain}` : "";
      document.cookie = `${name}=; path=/; max-age=0; SameSite=Lax${domainAttr}${secureAttr()}`;
    } catch {
      // Ignore
    }
  }
}

const defaultBrowserDriver = new BrowserStorageDriver();
const defaultMemoryDriver = new InMemoryStorageDriver();
let customStorageDriver: SeedStorageDriver | null = null;

/**
 * Sets the active storage driver (pass null or undefined to reset to automatic environment detection).
 */
export function setStorageDriver(driver: SeedStorageDriver | null = null): void {
  customStorageDriver = driver;
}

/**
 * Gets the current storage driver, automatically selecting BrowserStorageDriver when browser globals exist.
 */
export function getStorageDriver(): SeedStorageDriver {
  if (customStorageDriver) {
    return customStorageDriver;
  }
  if (typeof window !== "undefined" || typeof document !== "undefined") {
    return defaultBrowserDriver;
  }
  return defaultMemoryDriver;
}

/**
 * Extracts a cookie value by name from a raw cookie string (e.g. document.cookie or Request header).
 */
export function parseCookieValue(
  rawCookie: string | null | undefined,
  name: string,
): string | null {
  if (!rawCookie) {
    return null;
  }
  const match = rawCookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  const val = match?.[1];
  return val ? decodeURIComponent(val) : null;
}
