// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { APP_EVENT_NAMES, appBeforeSend, isIdSegment, maskPath, trackAppEvent } from "./analytics";

const UUID = "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b";

describe("isIdSegment", () => {
  it.each([
    [UUID, true],
    [UUID.toUpperCase(), true],
    ["42", true],
    ["0", true],
    // 25 characters of base64url with a digit: a token.
    ["aB3dE5gH7jK9mN1pQ3sT5vX7z", true],
    // 25 characters, both cases, no digit.
    ["abcdefghijklmnopqrstuvwxY", true],
    // 24 characters is not long enough.
    ["aB3dE5gH7jK9mN1pQ3sT5vX7", false],
    // The app's own long words, all lower case with no digit.
    ["understanding-mortgages-and-more", false],
    ["self-assessment", false],
    ["accounts", false],
    ["v2", false],
    ["", false],
  ])("%s is an id: %s", (segment, expected) => {
    expect(isIdSegment(segment)).toBe(expected);
  });
});

describe("maskPath", () => {
  it("replaces each id segment with :id and keeps the rest", () => {
    expect(maskPath(`/app/accounts/${UUID}`)).toBe("/app/accounts/:id");
    expect(maskPath("/app/imports/17/review")).toBe("/app/imports/:id/review");
    expect(maskPath("/invite/aB3dE5gH7jK9mN1pQ3sT5vX7zQ")).toBe("/invite/:id");
    expect(maskPath("/learn/understanding-mortgages")).toBe("/learn/understanding-mortgages");
    expect(maskPath("/")).toBe("/");
  });

  it("judges an escaped segment by its decoded text", () => {
    expect(maskPath("/x/%34%32")).toBe("/x/:id");
  });
});

describe("appBeforeSend", () => {
  const payload = {
    website: "w",
    hostname: "app.flump.io",
    url: `https://app.flump.io/app/accounts/${UUID}`,
    title: "Barclays ISA | Flump",
    referrer: "https://www.search.example/results?q=my+salary",
    language: "en-GB",
  };

  it("masks ids, blanks the title and keeps only the referring site's origin", () => {
    expect(appBeforeSend("event", payload, {})).toEqual({
      website: "w",
      hostname: "app.flump.io",
      url: "https://app.flump.io/app/accounts/:id",
      title: "",
      referrer: "https://www.search.example/",
      language: "en-GB",
    });
  });

  it("drops a referrer inside the app, which the tracker passes as a bare path", () => {
    expect(
      appBeforeSend("event", { ...payload, referrer: `/app/accounts/${UUID}` }, {}),
    ).toMatchObject({ referrer: "" });
    expect(appBeforeSend("event", { ...payload, referrer: undefined }, {})).toMatchObject({
      referrer: "",
    });
  });

  it("masks a bare path as a path", () => {
    expect(appBeforeSend("event", { ...payload, url: "/app/imports/9" }, {})).toMatchObject({
      url: "/app/imports/:id",
    });
  });

  it("sends nothing under Global Privacy Control, or for anything but page views and events", () => {
    expect(appBeforeSend("event", payload, { globalPrivacyControl: true })).toBeNull();
    expect(appBeforeSend("identify", payload, {})).toBeNull();
    expect(appBeforeSend("error", payload, {})).toBeNull();
  });
});

/** A tracker on a stand-in window; returns its `track`. */
const tracker = () => {
  const track = vi.fn();
  vi.stubGlobal("window", { umami: { track } });
  return track;
};

describe("trackAppEvent", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends each fixed event with its fixed data", () => {
    const track = tracker();
    trackAppEvent({ name: "setup-step", data: { step: "housing" } });
    trackAppEvent({ name: "setup-done" });
    trackAppEvent({ name: "learn-open", data: { guide: "understanding-debt" } });
    expect(track.mock.calls).toEqual([
      ["setup-step", { step: "housing" }],
      ["setup-done"],
      ["learn-open", { guide: "understanding-debt" }],
    ]);
  });

  it("refuses data outside the fixed lists and names outside the list", () => {
    const track = tracker();
    // As untyped code could call it: a method's parameter is checked both ways, so this takes any
    // object, past the event types, as a caller without them would.
    interface LooseTracker {
      send(event: object): void;
    }
    const loose: LooseTracker["send"] = ({ send: trackAppEvent } satisfies LooseTracker).send;
    loose({ name: "setup-step", data: { step: "salary" } });
    loose({ name: "learn-open", data: { guide: "My notes" } });
    loose({ name: "learn-open", data: { guide: "a".repeat(41) } });
    // Shaped like a slug, but not one of the guides.
    loose({ name: "learn-open", data: { guide: "not-a-guide" } });
    loose({ name: "ask-open", data: { q: "x" } });
    loose({ name: "balance" });
    expect(track).not.toHaveBeenCalled();
  });

  it("lists the six event names", () => {
    expect([...APP_EVENT_NAMES].sort()).toEqual([
      "ask-open",
      "check-in-done",
      "connect-ai-open",
      "learn-open",
      "setup-done",
      "setup-step",
    ]);
  });
});
