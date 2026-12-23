/**
 * Counting visits with Flump's own Umami (self-hosted on Railway, cookieless; runbook
 * `docs/runbooks/umami.md`). Shared by the marketing site and the web app: the setting that turns
 * it on, the script tag's attributes, the person's own "do not count me" choice, and the browser
 * signals that stop it. Pure and safe to import on a server: nothing here touches the DOM at import.
 *
 * Off unless both settings are valid: no script, no CSP change and nothing sent. PECR Schedule A1
 * paragraph 5 (statistical purposes) needs a simple, free way to object; that is
 * `setVisitCountingOff`, the browser's Do Not Track and Global Privacy Control.
 */

/**
 * Umami's own opt-out key (its tracker sends nothing while it holds any value). Written only when
 * the person says not to count their visits, removed when they say it may again. One per origin.
 */
export const VISIT_COUNTING_STORAGE_KEY = "umami.disabled";

/** The stored value. Any non-empty value stops Umami's tracker; this one is ours. */
const OFF = "1";

const EVENT = "product:visit-counting";

/** The global function name the script tag's `data-before-send` names. */
export const UMAMI_BEFORE_SEND = "flumpUmamiBeforeSend";

/** A valid Umami setting: the service's origin and the website's id. */
export interface UmamiConfig {
  /** `https://host[:port]`, no path. */
  readonly origin: string;
  /** The website's id in Umami, a UUID. */
  readonly websiteId: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** What may enter a CSP and an attribute: scheme, a plain host name and an optional port. */
const SAFE_ORIGIN = /^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/;

/**
 * The setting from its two raw values, or null (counting off) when either is missing or invalid:
 * the URL must be an https origin with no path, query, hash or credentials, and the id a UUID.
 */
export function parseUmamiConfig(
  rawUrl: string | undefined,
  rawId: string | undefined,
): UmamiConfig | null {
  const url = rawUrl?.trim();
  const id = rawId?.trim();
  if (!url || !id || !UUID.test(id)) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    (parsed.pathname !== "/" && parsed.pathname !== "") ||
    /[?#]/.test(url)
  ) {
    return null;
  }
  // Only an origin, written as one: a trailing slash is the one extra allowed.
  if (url.replace(/\/$/, "").toLowerCase() !== parsed.origin) {
    return null;
  }
  return SAFE_ORIGIN.test(parsed.origin)
    ? { origin: parsed.origin, websiteId: id.toLowerCase() }
    : null;
}

/** A host name that may go in `data-domains`: letters, digits, dots and hyphens only. */
const HOST_NAME = /^[a-z0-9.-]+$/;

/**
 * The Umami script tag's attributes, in a fixed order: its own page views off, query strings and
 * hashes left out of every address, Do Not Track respected, only the listed host names counted,
 * and every payload passed through `window[UMAMI_BEFORE_SEND]` first. Host names that are not
 * plain are dropped; with none left the tracker would count any host, so the list must not be empty.
 *
 * Fail closed: with `data-auto-track="false"` the tracker sends nothing by itself. Every page view
 * comes from the app's own bundle (`trackUmamiPageView`), after it has installed the hook, so a
 * page whose bundle never loads sends nothing at all.
 */
export function umamiScriptAttributes(
  config: UmamiConfig,
  domains: ReadonlyArray<string>,
): Array<readonly [name: string, value: string]> {
  const hosts = domains.flatMap((d) => {
    const host = d.trim().toLowerCase();
    return HOST_NAME.test(host) ? [host] : [];
  });
  if (hosts.length === 0) {
    throw new Error("Umami needs at least one host name to count");
  }
  return [
    ["src", `${config.origin}/script.js`],
    ["data-website-id", config.websiteId],
    ["data-host-url", config.origin],
    ["data-domains", [...new Set(hosts)].join(",")],
    ["data-auto-track", "false"],
    ["data-exclude-search", "true"],
    ["data-exclude-hash", "true"],
    ["data-do-not-track", "true"],
    ["data-before-send", UMAMI_BEFORE_SEND],
  ];
}

/** The navigator fields the browser signals are read from. */
export interface PrivacySignals {
  readonly globalPrivacyControl?: unknown;
  readonly doNotTrack?: unknown;
}

/** True when the browser sends Global Privacy Control. Umami's tracker does not read it. */
export const hasGlobalPrivacyControl = (nav: PrivacySignals | undefined): boolean =>
  nav?.globalPrivacyControl === true;

/** True when the browser asks not to be tracked (Global Privacy Control or Do Not Track). */
export const browserAsksNotToTrack = (nav: PrivacySignals | undefined): boolean =>
  hasGlobalPrivacyControl(nav) || nav?.doNotTrack === "1" || nav?.doNotTrack === "yes";

/** True when the person said not to count their visits, in this browser, on this site. */
export function isVisitCountingOff(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    return Boolean(window.localStorage.getItem(VISIT_COUNTING_STORAGE_KEY));
  } catch {
    return false;
  }
}

/**
 * Records the choice: off stores Umami's opt-out key, on removes it, so nothing is stored about a
 * person who never objected. Takes effect at once: the tracker reads the key before every send.
 */
export function setVisitCountingOff(off: boolean): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    if (off) {
      window.localStorage.setItem(VISIT_COUNTING_STORAGE_KEY, OFF);
    } else {
      window.localStorage.removeItem(VISIT_COUNTING_STORAGE_KEY);
    }
  } catch {
    // Storage blocked: the choice cannot be kept, and the tracker cannot read one either.
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Calls `listener` when the choice changes in this tab or another one. Returns the unsubscribe. */
export function subscribeVisitCounting(listener: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === VISIT_COUNTING_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener(EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** An event's data: short fixed words only, never a figure, an id, an email or an address. */
export type UmamiEventData = Readonly<Record<string, string>>;

/** The tracker's `track`, bound to it, when its script has loaded on this window. */
function trackOf(win: object | undefined): ((...args: Array<unknown>) => void) | null {
  const umami: unknown = win && "umami" in win ? win.umami : undefined;
  if (typeof umami !== "object" || umami === null || !("track" in umami)) {
    return null;
  }
  const { track } = umami;
  if (typeof track !== "function") {
    return null;
  }
  return (...args) => {
    const sent: unknown = track.apply(umami, args);
    if (sent instanceof Promise) {
      sent.catch(() => undefined);
    }
  };
}

/**
 * Sends one named event through the tracker, when it has loaded; otherwise does nothing. Never
 * throws: counting must never get in the way of what the person is doing.
 */
export function trackUmamiEvent(
  name: string,
  data?: UmamiEventData,
  win: object | undefined = typeof window === "undefined" ? undefined : window,
): void {
  const track = trackOf(win);
  if (!track) {
    return;
  }
  try {
    if (data === undefined) {
      track(name);
    } else {
      track(name, data);
    }
  } catch {
    // The tracker failed: nothing to do.
  }
}

/**
 * A payload as Umami's tracker builds it (`getPayload` in its `src/tracker/index.ts`). Fields the
 * hooks change are typed; any others pass through the spread unchanged.
 */
export interface UmamiPayload {
  readonly website?: string;
  readonly hostname?: string;
  readonly screen?: string;
  readonly language?: string;
  readonly title?: string;
  readonly url?: string;
  readonly referrer?: string;
  readonly tag?: string;
  readonly name?: string;
  readonly data?: UmamiEventData;
}

/**
 * A referrer cut to the site it came from: another site's origin with a slash (`https://a.b/`),
 * never its path or query. A page on the same site (the tracker passes those as a bare path) and
 * anything unreadable become "".
 */
export function referrerOrigin(raw: string | undefined): string {
  if (raw === undefined || !/^https?:\/\//i.test(raw)) {
    return "";
  }
  try {
    return `${new URL(raw).origin}/`;
  } catch {
    return "";
  }
}

/** The hook's signature: a changed payload, or null to send nothing. */
export type UmamiBeforeSend = (type: string, payload: UmamiPayload) => UmamiPayload | null;

/**
 * Puts the hook where the tracker looks for it (`window[UMAMI_BEFORE_SEND]`). Called from each
 * app's own bundle before the page finishes loading, which is when the tracker first sends.
 */
export function installUmamiBeforeSend(hook: UmamiBeforeSend, win: object = window): void {
  Object.defineProperty(win, UMAMI_BEFORE_SEND, {
    value: hook,
    configurable: true,
    writable: false,
  });
}

/** True when the window's page has finished loading (its `load` event has fired). */
function hasLoaded(win: object): boolean {
  const doc: unknown = "document" in win ? win.document : undefined;
  return typeof doc === "object" && doc !== null && "readyState" in doc
    ? doc.readyState === "complete"
    : false;
}

/**
 * Sends one page view for `url`, through the tracker, which passes it to the before-send hook
 * like every other payload. With `data-auto-track="false"` this is the only way a view is sent, so
 * call it only after `installUmamiBeforeSend`. `url` is the page's address with no query or hash;
 * `referrer`, when given, replaces the tracker's (`""` for a move inside the app).
 *
 * The tracker is a deferred script: when it is not on the window yet and the page is still
 * loading, the view waits for the window's `load` event, by which time the tracker has run. If it
 * still is not there (not configured, blocked or failed), nothing is sent. Never throws.
 */
export function trackUmamiPageView(
  url: string,
  referrer?: string,
  win: object | undefined = typeof window === "undefined" ? undefined : window,
): void {
  const send = () => {
    const track = trackOf(win);
    if (!track) {
      return;
    }
    try {
      track((payload: UmamiPayload): UmamiPayload =>
        referrer === undefined ? { ...payload, url } : { ...payload, url, referrer },
      );
    } catch {
      // The tracker failed: nothing to do.
    }
  };
  if (!win || trackOf(win) || hasLoaded(win)) {
    send();
    return;
  }
  if ("addEventListener" in win && typeof win.addEventListener === "function") {
    win.addEventListener.call(win, "load", send, { once: true });
  }
}
