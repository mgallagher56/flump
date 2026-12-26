import type { UmamiConfig } from "@repo/ui/analytics";
/**
 * Counting visits in the phone app with Flump's own Umami (privacy notice 0.11, cookies statement
 * "Counting visits", `docs/runbooks/umami.md`): one screen view each time the person moves to
 * another screen, and the same fixed named events as the web app where the phone has the feature
 * (`@repo/ui/analytics/app-events`). The phone has no tracker script, so this posts Umami's own
 * payload to its collector, `POST {origin}/api/send` (`src/app/api/send/route.ts` in Umami).
 *
 * What is sent, and nothing more: the phone app's website id, a fixed host name, the screen's route
 * name with any id masked (never its params), a blank title, no referrer, the phone's language, a
 * coarse device type, and a fixed user agent naming only the platform and the system's major
 * version. No install id, no app-made id, no cookie (`credentials: "omit"`) and no screen size.
 * Umami answers with a cache token for the next send (`x-umami-cache`); it is never read or kept.
 *
 * Off unless the build is configured (`loadUmamiConfig`) and the person has not switched off "Count
 * my visits". Nothing is sent while signed out (round 18 condition): `useCountScreenViews` passes a
 * null screen then, and on any signed-out or development route, and events wait for a counted
 * screen. Fire and forget: a send never blocks the screen, is given up after a short timeout,
 * never retried or queued, and every failure is swallowed.
 */
import { deviceNoun } from "@flump/copy/device";
import type { DeviceNoun } from "@flump/copy/device";
import { PHONE } from "@flump/product";
import { isFixedAppEvent, maskPath } from "@repo/ui/analytics/app-events";
import type { AppEvent } from "@repo/ui/analytics/app-events";
import { Platform } from "react-native";
import { loadUmamiConfig } from "../config";
import { visitCountingChoice } from "../device/visitCounting";

/**
 * The host name every phone view is filed under in Umami. A label, not an address: the phone app
 * is its own website in Umami, so its views never mix with the web app's.
 */
export const PHONE_APP_HOSTNAME = PHONE.analyticsHostname;

/** How long a send may take before it is given up. */
export const SEND_TIMEOUT_MS = 5000;

/** What the user agent and device type are made from. */
export interface PlatformFacts {
  readonly os: string;
  /** iOS: `Platform.Version` ("18.2"); Android: the release (`Platform.constants.Release`, "15"). */
  readonly version: string | number | undefined;
  readonly noun: DeviceNoun;
}

/** The system's major version ("18" from "18.2"), or null when it is not a plain number. */
function majorVersion(version: string | number | undefined): string | null {
  const major = String(version ?? "").split(".")[0] ?? "";
  return /^\d{1,3}$/.test(major) ? major : null;
}

/**
 * A fixed, generic user agent. React Native's own (okhttp on Android) is dropped by Umami's bot
 * check (`isbot`), and CFNetwork's on iOS names no system Umami can read. This one names only the
 * platform and the system's major version, the same for every phone on that version, so Umami can
 * count by system without telling one phone from another.
 */
export function phoneUserAgent({ os, version, noun }: PlatformFacts): string {
  const major = majorVersion(version) ?? "0";
  if (os === "ios") {
    return noun === "iPad"
      ? `Mozilla/5.0 (iPad; CPU OS ${major}_0 like Mac OS X) FlumpApp`
      : `Mozilla/5.0 (iPhone; CPU iPhone OS ${major}_0 like Mac OS X) FlumpApp`;
  }
  return `Mozilla/5.0 (Linux; Android ${major}) FlumpApp`;
}

/** Umami's device type: "tablet" for an iPad or a large Android screen, otherwise "mobile". */
export const deviceType = (noun: DeviceNoun): "mobile" | "tablet" =>
  noun === "phone" ? "mobile" : "tablet";

/** A language tag such as "en-GB", or undefined when the phone's is not one. */
export function languageTag(raw: string | undefined): string | undefined {
  return raw && /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}$/.test(raw) ? raw : undefined;
}

/**
 * The screen's address from Expo Router's segments (`useSegments`): route names only, so a param's
 * value never appears. Groups such as `(app)` and `index` are left out, a dynamic segment
 * (`[id]`, `[...rest]`) becomes `:id`, and the result passes through the web app's id mask too.
 * Null for a screen that is never counted: a development-only screen (`(dev)`, the gallery), and
 * the signed-out routes (`(signed-out)`, the tools before sign-in, and `auth/callback`).
 */
export function screenUrl(segments: ReadonlyArray<string>): string | null {
  if (segments.includes("(dev)") || segments.includes("(signed-out)") || segments[0] === "auth") {
    return null;
  }
  const parts = segments.flatMap((segment) => {
    if (/^\(.*\)$/.test(segment) || segment === "index" || segment === "") {
      return [];
    }
    if (/^\[.*\]$/.test(segment)) {
      return [":id"];
    }
    return [segment.replace(/^\+/, "")];
  });
  return maskPath(`/${parts.join("/")}`);
}

/** The request body Umami's collector takes, for a view (no name) or a named event. */
interface UmamiSendBody {
  readonly type: "event";
  readonly payload: {
    readonly website: string;
    readonly hostname: string;
    readonly url: string;
    readonly title: "";
    readonly referrer: "";
    readonly language?: string;
    readonly userAgent: string;
    readonly device: "mobile" | "tablet";
    readonly name?: string;
    readonly data?: Readonly<Record<string, string>>;
  };
}

interface SendFacts {
  readonly config: UmamiConfig;
  readonly userAgent: string;
  readonly device: "mobile" | "tablet";
  readonly language: string | undefined;
}

/** A screen view's body: `url` is the screen's masked route. */
function viewBody(facts: SendFacts, url: string): UmamiSendBody {
  return {
    type: "event",
    payload: {
      website: facts.config.websiteId,
      hostname: PHONE_APP_HOSTNAME,
      url: maskPath(url),
      title: "",
      referrer: "",
      ...(facts.language ? { language: facts.language } : null),
      userAgent: facts.userAgent,
      device: facts.device,
    },
  };
}

/** A named event's body, on the screen it happened on, or null for an event not on the list. */
function eventBody(facts: SendFacts, url: string, event: AppEvent): UmamiSendBody | null {
  if (!isFixedAppEvent(event)) {
    return null;
  }
  const view = viewBody(facts, url);
  return {
    type: "event",
    payload: {
      ...view.payload,
      name: event.name,
      ...("data" in event ? { data: { ...event.data } } : null),
    },
  };
}

/** `fetch`, reduced to what a send needs: the answer is never read. */
type FetchLike = (url: string, init: RequestInit) => Promise<void>;

export interface VisitCounterDeps {
  /** The build's setting; null means counting is off. */
  readonly config: UmamiConfig | null;
  /** True while the person has switched counting off. Read before every send. */
  readonly isOff: () => boolean;
  readonly fetch: FetchLike;
  readonly platform: PlatformFacts;
  readonly language: string | undefined;
  readonly timeoutMs?: number;
}

export interface VisitCounter {
  /**
   * Counts a view of the screen at `url` (from `screenUrl`), and remembers it for events. Null
   * means a screen that is never counted (signed out, or a development screen): nothing is sent,
   * and events stay unsent until the next counted screen.
   */
  screen(url: string | null): void;
  /** Counts one named event from the fixed list, on the last screen counted; none before one. */
  event(event: AppEvent): void;
}

export function createVisitCounter(deps: VisitCounterDeps): VisitCounter {
  const { config } = deps;
  // Null until a screen is counted, and again on a screen that is never counted.
  let lastScreen: string | null = null;
  const facts: SendFacts | null = config
    ? {
        config,
        userAgent: phoneUserAgent(deps.platform),
        device: deviceType(deps.platform.noun),
        language: languageTag(deps.language),
      }
    : null;
  const endpoint = config ? `${config.origin}/api/send` : null;

  const send = (body: UmamiSendBody | null) => {
    if (!facts || !endpoint || !body) {
      return;
    }
    let off = true;
    try {
      off = deps.isOff();
    } catch {
      // Unknown: count nothing.
    }
    if (off) {
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? SEND_TIMEOUT_MS);
    try {
      deps
        .fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", "User-Agent": facts.userAgent },
          body: JSON.stringify(body),
          credentials: "omit",
          signal: controller.signal,
        })
        .catch(() => undefined)
        .finally(() => clearTimeout(timer));
    } catch {
      clearTimeout(timer);
    }
  };

  return {
    screen(url) {
      lastScreen = url;
      send(facts && url !== null ? viewBody(facts, url) : null);
    },
    event(event) {
      send(facts && lastScreen !== null ? eventBody(facts, lastScreen, event) : null);
    },
  };
}

/** The phone's language, as the system reports it to JavaScript. */
function phoneLanguage(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {
    return undefined;
  }
}

/** The system's version: iOS reports it as `Platform.Version`, Android as its release. */
function systemVersion(): string | number | undefined {
  if (Platform.OS === "android") {
    const constants: { Release?: unknown } = Platform.constants;
    return typeof constants.Release === "string" ? constants.Release : undefined;
  }
  return Platform.Version;
}

let appCounter: VisitCounter | null = null;

/**
 * The app's one counter, made when first used, on this build's setting and this phone. Under Jest
 * it is never configured, so no test can reach the network through it.
 */
function counter(): VisitCounter {
  appCounter ??= createVisitCounter({
    config: process.env.NODE_ENV === "test" ? null : loadUmamiConfig(),
    isOff: () => visitCountingChoice().isOff(),
    fetch: (url, init) => fetch(url, init).then(() => undefined),
    platform: { os: Platform.OS, version: systemVersion(), noun: deviceNoun() },
    language: phoneLanguage(),
  });
  return appCounter;
}

/**
 * Counts a view of the screen at `url`, or with null marks a screen that is never counted (signed
 * out, development). Does nothing when counting is off. Never throws.
 */
export function countScreenView(url: string | null): void {
  try {
    counter().screen(url);
  } catch {
    // Counting must never get in the way.
  }
}

/** Counts one named event from the fixed list. Does nothing when counting is off. Never throws. */
export function trackAppEvent(event: AppEvent): void {
  try {
    counter().event(event);
  } catch {
    // Counting must never get in the way.
  }
}
