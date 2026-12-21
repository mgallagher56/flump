import {
  PHONE_APP_HOSTNAME,
  SEND_TIMEOUT_MS,
  createVisitCounter,
  deviceType,
  languageTag,
  phoneUserAgent,
  screenUrl,
} from "./visitCounting";
import type { VisitCounterDeps } from "./visitCounting";

const WEBSITE = "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b";
const CONFIG = { origin: "https://stats.example", websiteId: WEBSITE };
const IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) FlumpApp";

function counterWith(overrides: Partial<VisitCounterDeps> = {}) {
  const fetch = jest.fn((_url: string, _init: RequestInit) => Promise.resolve());
  const counter = createVisitCounter({
    config: CONFIG,
    isOff: () => false,
    fetch,
    platform: { os: "ios", version: "18.2", noun: "phone" },
    language: "en-GB",
    ...overrides,
  });
  /** Each request's address and parsed body. */
  const sent = () =>
    fetch.mock.calls.map(([url, init]) => ({ url, body: JSON.parse(String(init.body)) }));
  return { counter, fetch, sent };
}

describe("phoneUserAgent", () => {
  it.each([
    [{ os: "ios", version: "18.2", noun: "phone" } as const, IPHONE_UA],
    [
      { os: "ios", version: "26.0.1", noun: "iPad" } as const,
      "Mozilla/5.0 (iPad; CPU OS 26_0 like Mac OS X) FlumpApp",
    ],
    [
      { os: "android", version: "15", noun: "phone" } as const,
      "Mozilla/5.0 (Linux; Android 15) FlumpApp",
    ],
    [
      { os: "android", version: "14.0", noun: "device" } as const,
      "Mozilla/5.0 (Linux; Android 14) FlumpApp",
    ],
    // Nothing readable: a zero, never the raw value.
    [
      { os: "android", version: "UpsideDownCake beta", noun: "phone" } as const,
      "Mozilla/5.0 (Linux; Android 0) FlumpApp",
    ],
    [
      { os: "android", version: undefined, noun: "phone" } as const,
      "Mozilla/5.0 (Linux; Android 0) FlumpApp",
    ],
  ])("%p is %s: the platform and the major version only", (facts, expected) => {
    expect(phoneUserAgent(facts)).toBe(expected);
  });

  it("is the same string for every phone on the same system version (no build, model or id)", () => {
    expect(phoneUserAgent({ os: "ios", version: "18.0", noun: "phone" })).toBe(
      phoneUserAgent({ os: "ios", version: "18.6.1", noun: "phone" }),
    );
  });
});

describe("deviceType and languageTag", () => {
  it("files a phone as mobile and an iPad or large Android screen as tablet", () => {
    expect(deviceType("phone")).toBe("mobile");
    expect(deviceType("iPad")).toBe("tablet");
    expect(deviceType("device")).toBe("tablet");
  });

  it("keeps a plain language tag and drops anything else", () => {
    expect(languageTag("en-GB")).toBe("en-GB");
    expect(languageTag("cy")).toBe("cy");
    expect(languageTag(undefined)).toBeUndefined();
    expect(languageTag("en-GB-u-ca-gregory-nu-latn")).toBeUndefined();
    expect(languageTag("<script>")).toBeUndefined();
  });
});

describe("screenUrl", () => {
  it.each([
    [["(app)", "(tabs)", "budget"], "/budget"],
    [["(app)", "(tabs)"], "/"],
    [["(app)", "(tabs)", "index"], "/"],
    [["(app)", "accounts", "[id]"], "/accounts/:id"],
    [["(app)", "accounts", "[id]", "edit"], "/accounts/:id/edit"],
    [["(app)", "learn", "[slug]"], "/learn/:id"],
    [["(app)", "settings", "data"], "/settings/data"],
    [["(app)", "+not-found"], "/not-found"],
  ])("%p is %s: route names only, never a param", (segments, expected) => {
    expect(screenUrl(segments)).toBe(expected);
  });

  it("masks a segment that looks like an id, as web's", () => {
    expect(screenUrl(["imports", "42"])).toBe("/imports/:id");
  });

  it.each([
    [["(dev)", "gallery"]],
    [["(signed-out)", "tools", "[slug]"]],
    [["(signed-out)", "tools"]],
    [["auth", "callback"]],
  ])("never counts %p: a development or signed-out route", (segments) => {
    expect(screenUrl(segments)).toBeNull();
  });

  it("counts a signed-in route whose name only contains auth", () => {
    expect(screenUrl(["(app)", "settings", "auth"])).toBe("/settings/auth");
  });
});

describe("createVisitCounter", () => {
  it("posts a screen view to Umami's collector with only the fixed fields", () => {
    const { counter, fetch, sent } = counterWith();
    counter.screen("/budget");
    expect(sent()).toEqual([
      {
        url: "https://stats.example/api/send",
        body: {
          type: "event",
          payload: {
            website: WEBSITE,
            hostname: PHONE_APP_HOSTNAME,
            url: "/budget",
            title: "",
            referrer: "",
            language: "en-GB",
            userAgent: IPHONE_UA,
            device: "mobile",
          },
        },
      },
    ]);
    const init = fetch.mock.calls[0]?.[1];
    expect(init?.method).toBe("POST");
    expect(init?.credentials).toBe("omit");
    expect(init?.headers).toEqual({ "Content-Type": "application/json", "User-Agent": IPHONE_UA });
  });

  it("sends no id, screen size, cache token or anything beyond the fixed fields", () => {
    const { counter, fetch, sent } = counterWith();
    counter.screen("/accounts/:id");
    const payload = sent()[0]?.body.payload;
    expect(Object.keys(payload).sort()).toEqual(
      ["device", "hostname", "language", "referrer", "title", "url", "userAgent", "website"].sort(),
    );
    expect(Object.keys(fetch.mock.calls[0]?.[1].headers ?? {})).not.toContain("x-umami-cache");
  });

  it("masks an id that reaches it in a screen address", () => {
    const { counter, sent } = counterWith();
    counter.screen("/accounts/3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b");
    expect(sent()[0]?.body.payload.url).toBe("/accounts/:id");
  });

  it("leaves out a language that is not a plain tag", () => {
    const { counter, sent } = counterWith({ language: "x".repeat(40) });
    counter.screen("/budget");
    expect(Object.keys(sent()[0]?.body.payload ?? {})).not.toContain("language");
  });

  it("sends a named event with its fixed data, on the last screen counted", () => {
    const { counter, sent } = counterWith();
    counter.screen("/onboarding");
    counter.event({ name: "setup-step", data: { step: "housing" } });
    counter.event({ name: "check-in-done" });
    const [, step, done] = sent();
    expect(step?.body.payload).toMatchObject({
      url: "/onboarding",
      name: "setup-step",
      data: { step: "housing" },
      title: "",
    });
    expect(done?.body.payload.name).toBe("check-in-done");
    expect(Object.keys(done?.body.payload ?? {})).not.toContain("data");
  });

  it("refuses an event or data outside the fixed lists", () => {
    const { counter, fetch } = counterWith();
    // As untyped code could call it: a method's parameter is checked both ways, so this takes any
    // object, past the event types (web's analytics test does the same).
    interface LooseCounter {
      event(event: object): void;
    }
    const loose: LooseCounter["event"] = (counter satisfies LooseCounter).event;
    counter.screen("/budget");
    fetch.mockClear();
    loose({ name: "setup-step", data: { step: "salary £42,000" } });
    loose({ name: "learn-open", data: { guide: "My notes" } });
    loose({ name: "ask-open", data: { question: "x" } });
    loose({ name: "balance" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends nothing while the person has switched counting off, from that moment", () => {
    let off = false;
    const { counter, fetch } = counterWith({ isOff: () => off });
    counter.screen("/budget");
    off = true;
    counter.screen("/pay");
    counter.event({ name: "setup-done" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("sends nothing when the choice cannot be read", () => {
    const { counter, fetch } = counterWith({
      isOff: () => {
        throw new Error("locked");
      },
    });
    counter.screen("/budget");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends no event before a screen is counted, nor on a screen never counted (signed out, gallery)", () => {
    const { counter, fetch, sent } = counterWith();
    counter.event({ name: "setup-done" });
    counter.screen(null);
    counter.event({ name: "ask-open" });
    expect(fetch).not.toHaveBeenCalled();
    counter.screen("/onboarding");
    counter.event({ name: "setup-done" });
    const [view, done] = sent();
    expect(Object.keys(view?.body.payload ?? {})).not.toContain("name");
    expect(done?.body.payload.name).toBe("setup-done");
    expect(sent()).toHaveLength(2);
    // Signing out (or opening the gallery) stops events again until the next counted screen.
    counter.screen(null);
    counter.event({ name: "ask-open" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("sends nothing when the build is not configured", () => {
    const { counter, fetch } = counterWith({ config: null });
    counter.screen("/budget");
    counter.event({ name: "setup-done" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("swallows a failed or throwing send", async () => {
    const rejecting = jest.fn(() => Promise.reject(new Error("offline")));
    const throwing = jest.fn(() => {
      throw new Error("no network module");
    });
    createVisitCounter({
      config: CONFIG,
      isOff: () => false,
      fetch: rejecting,
      platform: { os: "android", version: "15", noun: "phone" },
      language: "en-GB",
    }).screen("/budget");
    createVisitCounter({
      config: CONFIG,
      isOff: () => false,
      fetch: throwing,
      platform: { os: "android", version: "15", noun: "phone" },
      language: "en-GB",
    }).screen("/budget");
    await Promise.resolve();
    expect(rejecting).toHaveBeenCalledTimes(1);
    expect(throwing).toHaveBeenCalledTimes(1);
  });

  it("gives a send up after the timeout, and never retries it", () => {
    jest.useFakeTimers();
    try {
      const fetch = jest.fn((_url: string, _init: RequestInit) => new Promise<void>(() => {}));
      const { counter } = counterWith({ fetch });
      counter.screen("/budget");
      const signal = fetch.mock.calls[0]?.[1].signal;
      jest.advanceTimersByTime(SEND_TIMEOUT_MS - 1);
      expect(signal?.aborted).toBe(false);
      jest.advanceTimersByTime(1);
      expect(signal?.aborted).toBe(true);
      jest.advanceTimersByTime(60_000);
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});
