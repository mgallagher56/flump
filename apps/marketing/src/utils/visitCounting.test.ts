import { fakeUmamiTracker } from "@repo/ui/testing";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { WAITLIST_LABEL, waitlistHref } from "./site";
import {
  marketingBeforeSend,
  pageKey,
  startVisitCounting,
  watchWaitlistPresses,
} from "./visitCounting";

const PAYLOAD = {
  website: "id",
  url: "https://flump.io/pricing",
  title: "Pricing | Flump",
  referrer: "https://search.example/results?q=my+salary",
};

describe("pageKey", () => {
  it("is the canonical path of a real page, and other for anything else", () => {
    expect(pageKey("/Pricing/")).toBe("/pricing");
    expect(pageKey("/")).toBe("/");
    expect(pageKey("/no-such-page")).toBe("other");
  });
});

describe("marketingBeforeSend", () => {
  it("blanks the title, keeps only the referring site's origin and keeps everything else", () => {
    expect(marketingBeforeSend("event", PAYLOAD, {})).toEqual({
      ...PAYLOAD,
      title: "",
      referrer: "https://search.example/",
    });
  });

  it("drops a referrer on the site itself, which the tracker passes as a bare path", () => {
    expect(marketingBeforeSend("event", { ...PAYLOAD, referrer: "/pricing" }, {})).toMatchObject({
      referrer: "",
    });
  });

  it("sends nothing under Global Privacy Control", () => {
    expect(marketingBeforeSend("event", PAYLOAD, { globalPrivacyControl: true })).toBeNull();
  });

  it("sends nothing but page views and events (no identify, error or performance)", () => {
    expect(marketingBeforeSend("identify", PAYLOAD, {})).toBeNull();
    expect(marketingBeforeSend("performance", PAYLOAD, {})).toBeNull();
  });
});

const noop = () => {};

/** A link on the page that goes nowhere when pressed. */
const link = (href: string, label: string) => {
  const a = document.createElement("a");
  a.setAttribute("href", href);
  a.textContent = label;
  a.addEventListener("click", (event) => event.preventDefault());
  document.body.append(a);
  return a;
};

describe("watchWaitlistPresses", () => {
  let stop: () => void = noop;
  afterEach(() => {
    stop();
    document.body.innerHTML = "";
    Reflect.deleteProperty(window, "umami");
    window.history.replaceState(null, "", "/");
  });

  it("counts a waitlist press with the page it was on", () => {
    const track = vi.fn();
    Object.assign(window, { umami: { track } });
    window.history.replaceState(null, "", "/features/budget?x=1");
    stop = watchWaitlistPresses();
    link(waitlistHref(), WAITLIST_LABEL).click();
    expect(track.mock.calls).toEqual([["waitlist", { page: "/features/budget" }]]);
  });

  it("does not count the sign-in link, which goes to the same address with other words", () => {
    const track = vi.fn();
    Object.assign(window, { umami: { track } });
    stop = watchWaitlistPresses();
    link(waitlistHref(), "Sign in").click();
    link("/pricing", WAITLIST_LABEL).click();
    expect(track).not.toHaveBeenCalled();
  });

  it("does nothing when the tracker is not on the page", () => {
    stop = watchWaitlistPresses();
    expect(() => link(waitlistHref(), WAITLIST_LABEL).click()).not.toThrow();
  });
});

describe("startVisitCounting", () => {
  afterEach(() => {
    Reflect.deleteProperty(window, "umami");
    Reflect.deleteProperty(window, "flumpUmamiBeforeSend");
    Reflect.deleteProperty(navigator, "globalPrivacyControl");
    window.history.replaceState(null, "", "/");
  });

  it("sends this page's one view through the hook, title blank and referrer cut to its site", () => {
    const { sent } = fakeUmamiTracker(window, PAYLOAD);
    window.history.replaceState(null, "", "/pricing?ref=x#plans");
    startVisitCounting();
    expect(sent).toEqual([
      {
        ...PAYLOAD,
        url: `${window.location.origin}/pricing`,
        title: "",
        referrer: "https://search.example/",
      },
    ]);
  });

  it("sends nothing under Global Privacy Control", () => {
    Object.defineProperty(navigator, "globalPrivacyControl", { value: true, configurable: true });
    const { sent } = fakeUmamiTracker(window, PAYLOAD);
    startVisitCounting();
    expect(sent).toEqual([]);
  });
});
