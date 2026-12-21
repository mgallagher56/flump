import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { fakeUmamiTracker } from "../testing/fakeUmami";
import {
  browserAsksNotToTrack,
  hasGlobalPrivacyControl,
  installUmamiBeforeSend,
  isVisitCountingOff,
  parseUmamiConfig,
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
