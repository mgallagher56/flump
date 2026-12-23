import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { fakeUmamiTracker } from "../testing/fakeUmami";
import {
  browserAsksNotToTrack,
  hasGlobalPrivacyControl,
  installUmamiBeforeSend,
  isVisitCountingOff,
  parseUmamiConfig,
  referrerOrigin,
  setVisitCountingOff,
  subscribeVisitCounting,
  trackUmamiEvent,
  trackUmamiPageView,
  UMAMI_BEFORE_SEND,
  umamiScriptAttributes,
  VISIT_COUNTING_STORAGE_KEY,
} from "./umami";

const ID = "b59e9c65-ae32-47f1-8400-119fcf4861c4";

describe("parseUmamiConfig", () => {
  it("accepts an https origin and a UUID, with or without a trailing slash", () => {
    expect(parseUmamiConfig("https://stats.flump.io", ID)).toEqual({
      origin: "https://stats.flump.io",
      websiteId: ID,
    });
    expect(parseUmamiConfig(" https://stats.flump.io/ ", ` ${ID.toUpperCase()} `)).toEqual({
      origin: "https://stats.flump.io",
      websiteId: ID,
    });
    expect(parseUmamiConfig("https://stats.flump.io:8443", ID)?.origin).toBe(
      "https://stats.flump.io:8443",
    );
  });

  it.each([
    ["unset url", undefined, ID],
    ["empty url", "  ", ID],
    ["unset id", "https://stats.flump.io", undefined],
    ["id not a UUID", "https://stats.flump.io", "site-1"],
    ["id with extra text", "https://stats.flump.io", `${ID}x`],
    ["id with text before it", "https://stats.flump.io", `x${ID}`],
    ["a URL written without its slashes", "https:stats.flump.io", ID],
    ["the default port spelled out", "https://stats.flump.io:443", ID],
    ["http", "http://stats.flump.io", ID],
    ["a path", "https://stats.flump.io/umami", ID],
    ["a query", "https://stats.flump.io/?a=1", ID],
    ["an empty query", "https://stats.flump.io?", ID],
    ["a hash", "https://stats.flump.io/#x", ID],
    ["credentials", "https://user:pw@stats.flump.io", ID],
    ["not a URL", "stats.flump.io", ID],
    ["a CSP breaker", "https://stats.flump.io;script-src", ID],
    ["javascript", "javascript:alert(1)", ID],
  ])("is off for %s", (_name, url, id) => {
    expect(parseUmamiConfig(url, id)).toBeNull();
  });
});

describe("umamiScriptAttributes", () => {
  const config = { origin: "https://stats.flump.io", websiteId: ID };

  it("lists the tracker options in order, with only plain host names", () => {
    expect(
      umamiScriptAttributes(config, ["flump.io", " WWW.flump.io ", "flump.io", "bad host<"]),
    ).toEqual([
      ["src", "https://stats.flump.io/script.js"],
      ["data-website-id", ID],
      ["data-host-url", "https://stats.flump.io"],
      ["data-domains", "flump.io,www.flump.io"],
      ["data-auto-track", "false"],
      ["data-exclude-search", "true"],
      ["data-exclude-hash", "true"],
      ["data-do-not-track", "true"],
      ["data-before-send", UMAMI_BEFORE_SEND],
    ]);
  });

  it("turns the tracker's own page views off, so only Flump's code sends (fail closed)", () => {
    expect(new Map(umamiScriptAttributes(config, ["flump.io"])).get("data-auto-track")).toBe(
      "false",
    );
  });

  it("refuses an empty host list, which would count every host", () => {
    expect(() => umamiScriptAttributes(config, ["<bad>"])).toThrow(/at least one host/);
  });
});

describe("browser signals", () => {
  it("reads Global Privacy Control only when it is exactly true", () => {
    expect(hasGlobalPrivacyControl({ globalPrivacyControl: true })).toBe(true);
    expect(hasGlobalPrivacyControl({ globalPrivacyControl: "true" })).toBe(false);
    expect(hasGlobalPrivacyControl({})).toBe(false);
    expect(hasGlobalPrivacyControl(undefined)).toBe(false);
  });

  it("reads Do Not Track as 1 or yes, and Global Privacy Control", () => {
    expect(browserAsksNotToTrack({ doNotTrack: "1" })).toBe(true);
    expect(browserAsksNotToTrack({ doNotTrack: "yes" })).toBe(true);
    expect(browserAsksNotToTrack({ doNotTrack: "0" })).toBe(false);
    expect(browserAsksNotToTrack({ doNotTrack: null })).toBe(false);
    expect(browserAsksNotToTrack({ globalPrivacyControl: true, doNotTrack: "0" })).toBe(true);
  });
});

describe("the visit counting choice", () => {
  afterEach(() => window.localStorage.clear());

  it("stores nothing until the person says not to count, and removes it when they allow it", () => {
    expect(isVisitCountingOff()).toBe(false);
    expect(window.localStorage.getItem(VISIT_COUNTING_STORAGE_KEY)).toBeNull();

    setVisitCountingOff(true);
    expect(window.localStorage.getItem("umami.disabled")).toBe("1");
    expect(isVisitCountingOff()).toBe(true);

    setVisitCountingOff(false);
    expect(window.localStorage.getItem("umami.disabled")).toBeNull();
    expect(isVisitCountingOff()).toBe(false);
  });

  it("tells subscribers about a change here and in another tab, until unsubscribed", () => {
    const listener = vi.fn();
    const stop = subscribeVisitCounting(listener);
    setVisitCountingOff(true);
    expect(listener).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new StorageEvent("storage", { key: VISIT_COUNTING_STORAGE_KEY }));
    expect(listener).toHaveBeenCalledTimes(2);
    window.dispatchEvent(new StorageEvent("storage", { key: "flump-theme" }));
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    setVisitCountingOff(false);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe("trackUmamiEvent", () => {
  it("sends the name and data through the tracker", () => {
    const track = vi.fn();
    trackUmamiEvent("waitlist", { page: "/pricing" }, { umami: { track } });
    trackUmamiEvent("setup-done", undefined, { umami: { track } });
    expect(track.mock.calls).toEqual([["waitlist", { page: "/pricing" }], ["setup-done"]]);
  });

  it("does nothing when the tracker has not loaded, and never throws", () => {
    expect(() => trackUmamiEvent("waitlist", undefined, {})).not.toThrow();
    expect(() => trackUmamiEvent("waitlist", undefined, undefined)).not.toThrow();
    const track = vi.fn(() => {
      throw new Error("blocked");
    });
    trackUmamiEvent("waitlist", undefined, { umami: { track } });
    expect(track).toHaveBeenCalledTimes(1);
  });
});

const dropAll = () => null;

describe("installUmamiBeforeSend", () => {
  it("puts the hook under the name the script tag gives", () => {
    const win: { flumpUmamiBeforeSend?: typeof dropAll } = {};
    const hook = dropAll;
    installUmamiBeforeSend(hook, win);
    expect(UMAMI_BEFORE_SEND).toBe("flumpUmamiBeforeSend");
    expect(win.flumpUmamiBeforeSend).toBe(hook);
  });
});

describe("trackUmamiPageView", () => {
  const BASE = { website: ID, url: "https://flump.io/start", title: "Start", referrer: "" };

  it("sends one view for the address given, through the hook", () => {
    const win = { document: { readyState: "complete" } };
    const { sent } = fakeUmamiTracker(win, BASE);
    installUmamiBeforeSend((_type, payload) => ({ ...payload, title: "" }), win);
    trackUmamiPageView("https://flump.io/pricing", "", win);
    expect(sent).toEqual([{ ...BASE, url: "https://flump.io/pricing", title: "" }]);
  });

  it("keeps the tracker's referrer unless one is given", () => {
    const win = { document: { readyState: "complete" } };
    const { sent } = fakeUmamiTracker(win, { ...BASE, referrer: "https://search.example/" });
    trackUmamiPageView("https://flump.io/", undefined, win);
    expect(sent[0]?.referrer).toBe("https://search.example/");
  });

  it("sends nothing when the hook drops the view", () => {
    const win = { document: { readyState: "complete" } };
    const { sent } = fakeUmamiTracker(win, BASE);
    installUmamiBeforeSend(dropAll, win);
    trackUmamiPageView("https://flump.io/", undefined, win);
    expect(sent).toEqual([]);
  });

  it("waits for the window's load while the page is loading, then sends once", () => {
    const listeners: Array<() => void> = [];
    const win = {
      document: { readyState: "interactive" },
      addEventListener: (_type: "load", listener: () => void) => listeners.push(listener),
    };
    trackUmamiPageView("https://flump.io/", undefined, win);
    const { sent } = fakeUmamiTracker(win, BASE);
    expect(sent).toEqual([]);
    for (const listener of listeners) {
      listener();
    }
    expect(sent).toHaveLength(1);
  });

  it("sends nothing when the tracker never loads, and never throws", () => {
    expect(() =>
      trackUmamiPageView("/", undefined, { document: { readyState: "complete" } }),
    ).not.toThrow();
    expect(() => trackUmamiPageView("/", undefined, undefined)).not.toThrow();
    const track = vi.fn(() => {
      throw new Error("blocked");
    });
    trackUmamiPageView("/", undefined, { umami: { track } });
    expect(track).toHaveBeenCalledTimes(1);
  });
});

/**
 * A stand-in window whose storage throws, as in a browser that blocks it. A getter that throws on
 * the real one reads as undefined in the test VM.
 */
const blockStorage = () => {
  const blocked = Object.defineProperty(new EventTarget(), "localStorage", {
    get: () => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    },
  });
  vi.stubGlobal("window", blocked);
};

/** A window that can fire `load`, with the given document. */
const loadingWindow = (more: object) => Object.assign(new EventTarget(), more);

const firstHook = () => null;

const secondHook = () => null;

describe("umami edges", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    window.localStorage.clear();
    Reflect.deleteProperty(window, "umami");
  });

  it("drops a host name with a stray character at its start", () => {
    const config = { origin: "https://stats.flump.io", websiteId: ID };
    const attributes = new Map(umamiScriptAttributes(config, ["<flump.io", "app.flump.io"]));
    expect(attributes.get("data-domains")).toBe("app.flump.io");
  });

  it("reads no signal when there is no navigator", () => {
    expect(browserAsksNotToTrack(undefined)).toBe(false);
  });

  it("counts visits as not refused when storage is blocked, and still tells subscribers", () => {
    blockStorage();
    const listener = vi.fn();
    const stop = subscribeVisitCounting(listener);
    expect(isVisitCountingOff()).toBe(false);
    setVisitCountingOff(true);
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
  });

  it("tells subscribers when another tab clears all storage, and nobody after unsubscribe", () => {
    const listener = vi.fn();
    const stop = subscribeVisitCounting(listener);
    // A null key is what the browser sends for `localStorage.clear()`.
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("sends an event and a view through this window's tracker when no window is given", () => {
    const { sent } = fakeUmamiTracker(window, { website: ID });
    trackUmamiEvent("waitlist");
    trackUmamiPageView("https://flump.io/pricing");
    expect(sent).toEqual([
      { website: ID, name: "waitlist" },
      { website: ID, url: "https://flump.io/pricing" },
    ]);
  });

  it("does nothing when the tracker's global is null", () => {
    expect(() => trackUmamiEvent("waitlist", undefined, { umami: null })).not.toThrow();
  });

  it("handles a send that fails later, so it never becomes an unhandled error", () => {
    const failed = Promise.reject(new Error("offline"));
    const handled = vi.spyOn(failed, "catch");
    trackUmamiEvent("waitlist", undefined, { umami: { track: () => failed } });
    expect(handled).toHaveBeenCalledTimes(1);
    // Keeps the run itself quiet if the line above ever fails.
    failed.then(undefined, () => undefined);
  });

  it.each([
    ["https://search.example/results?q=flump#top", "https://search.example/"],
    ["http://old.example:8080/page", "http://old.example:8080/"],
    [undefined, ""],
    ["/start", ""],
    // An Android app's referrer: not a web address, even with one inside it.
    ["android-app://com.example/https://search.example/", ""],
    // The right start, but no host to read.
    ["https://", ""],
  ])("cuts the referrer %s to %j", (raw, expected) => {
    expect(referrerOrigin(raw)).toBe(expected);
  });

  it("lets a later install replace the hook, but not another script", () => {
    const win: { [UMAMI_BEFORE_SEND]?: unknown } = {};
    installUmamiBeforeSend(firstHook, win);
    installUmamiBeforeSend(secondHook, win);
    expect(win[UMAMI_BEFORE_SEND]).toBe(secondHook);
    expect(Reflect.set(win, UMAMI_BEFORE_SEND, firstHook)).toBe(false);
    expect(win[UMAMI_BEFORE_SEND]).toBe(secondHook);
  });

  it("clears the tracker's referrer when an empty one is given", () => {
    const win = {};
    const { sent } = fakeUmamiTracker(win, { referrer: "https://search.example/" });
    trackUmamiPageView("https://flump.io/", "", win);
    expect(sent).toEqual([{ url: "https://flump.io/", referrer: "" }]);
  });

  it.each([
    ["the page is loading", { document: { readyState: "loading" } }],
    ["there is no document yet", {}],
    ["the document is null", { document: null }],
    ["only half of the tracker is there", { umami: { track: "not ready" } }],
  ])("sends the view once, on the first load event, when %s", (_name, more) => {
    const win = loadingWindow(more);
    trackUmamiPageView("https://flump.io/", undefined, win);
    const { sent } = fakeUmamiTracker(win, {});
    expect(sent).toEqual([]);
    win.dispatchEvent(new Event("load"));
    win.dispatchEvent(new Event("load"));
    expect(sent).toEqual([{ url: "https://flump.io/" }]);
  });

  it("does not wait for a load event that has already been", () => {
    const win = loadingWindow({ document: { readyState: "complete" } });
    trackUmamiPageView("https://flump.io/", undefined, win);
    const { sent } = fakeUmamiTracker(win, {});
    win.dispatchEvent(new Event("load"));
    expect(sent).toEqual([]);
  });

  it.each([
    [{ document: { readyState: "loading" } }],
    [{ document: { readyState: "loading" }, addEventListener: "no" }],
  ])("does not throw when the window cannot be listened to: %j", (win) => {
    expect(() => trackUmamiPageView("/", undefined, win)).not.toThrow();
  });
});
