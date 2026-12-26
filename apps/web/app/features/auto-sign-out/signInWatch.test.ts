import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { hearWatchStart, watchSignIn } from "./signInWatch";
import type { SignOutWarningKind } from "./signInWatch";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

class FakeChannel extends EventTarget {
  static last: FakeChannel;
  said: Array<unknown> = [];
  constructor() {
    super();
    FakeChannel.last = this;
  }
  postMessage(message: unknown) {
    this.said.push(message);
  }
  close() {
    this.said.push("closed");
  }
  hear(data: unknown) {
    this.dispatchEvent(new MessageEvent("message", { data }));
  }
}

const asked = vi.fn<(fields: Record<string, string>) => object>();
const OPENED = { type: "started", at: expect.any(Number) };
const warnings: Array<SignOutWarningKind | null> = [];
const written: Array<string> = [];
let jar = "";
let watching: ReturnType<typeof watchSignIn> | undefined;

const watch = (endsInMs = 12 * HOUR) => {
  watching = watchSignIn({
    endsAt: Date.now() + endsInMs,
    onWarning: (warning) => warnings.push(warning),
    onEnd: forget,
  });
  return watching;
};
const press = () => window.dispatchEvent(new Event("pointerdown"));
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const intents = () => asked.mock.calls.map(([fields]) => [fields.intent, fields.why]);

const forget = vi.fn<() => void>();
const replace = vi.fn<(to: string | URL) => void>();
const reload = vi.fn<() => void>();

beforeEach(() => {
  vi.useFakeTimers();
  warnings.length = 0;
  written.length = 0;
  jar = "flump_open=1";
  asked.mockReset().mockReturnValue({ to: null });
  replace.mockReset();
  forget.mockReset();
  reload.mockReset();
  vi.stubGlobal("BroadcastChannel", FakeChannel);
  vi.stubGlobal("fetch", async (_url: string, init: { body: URLSearchParams }) =>
    Response.json(asked(Object.fromEntries(init.body))),
  );
  vi.spyOn(document, "cookie", "get").mockImplementation(() => jar);
  vi.spyOn(document, "cookie", "set").mockImplementation((cookie) => {
    written.push(cookie);
  });
  vi.spyOn(window.location, "replace").mockImplementation(replace);
  vi.spyOn(window.location, "reload").mockImplementation(reload);
});
afterEach(() => {
  watching?.stop();
  document.body.hidden = false;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("a page nobody uses", () => {
  it("warns at 14 minutes and signs out at 15", async () => {
    asked.mockReturnValue({ to: "/sign-in?ended=unused" });
    watch();
    await wait(14 * MINUTE - 1);
    expect(warnings).toEqual([]);
    await wait(1);
    expect(warnings).toEqual(["unused"]);
    await wait(MINUTE - 1);
    expect(asked).not.toHaveBeenCalled();
    await wait(1);
    expect(intents()).toEqual([["end", "unused"]]);
    expect(document.body.hidden).toBe(true);
    expect(forget).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledExactlyOnceWith("/sign-in?ended=unused");
  });

  it("signs out at once when a computer wakes after the time is up, whatever is pressed", async () => {
    watch();
    vi.setSystemTime(Date.now() + HOUR);
    press();
    await wait(0);
    expect(intents()).toEqual([["end", "unused"]]);
  });

  it("goes to sign in even when the server cannot be reached", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("offline")));
    watch();
    await wait(15 * MINUTE);
    expect(replace).toHaveBeenCalledExactlyOnceWith("/login");
    expect(written.at(-1)).toContain("Max-Age=0");
  });

  it("carries on where the server says that another tab was used, or signed in, since", async () => {
    asked.mockReturnValue({ to: null, left: { usedAgoMs: 5 * MINUTE, endsInMs: 12 * HOUR } });
    watch(15 * MINUTE);
    await wait(15 * MINUTE);
    expect(document.body.hidden).toBe(false);
    expect(replace).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    await wait(9 * MINUTE - 1);
    expect(asked).toHaveBeenCalledTimes(1);
    expect(warnings.at(-1)).toBeNull();
    await wait(1);
    expect(warnings.at(-1)).toBe("unused");
  });

  it("loads again instead where another tab has chosen to stay signed in", async () => {
    watch();
    await wait(15 * MINUTE);
    expect(replace).not.toHaveBeenCalled();
    expect(forget).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe("a page in use", () => {
  it("starts the 15 minutes again, and tells the server and the other tabs", async () => {
    watch();
    await wait(10 * MINUTE);
    press();
    await wait(13 * MINUTE);
    expect(warnings).toEqual([]);
    expect(intents()).toEqual([["used", undefined]]);
    expect(FakeChannel.last.said).toEqual([OPENED, { type: "used", at: expect.any(Number) }]);
  });

  it("tells the server once a minute at most", async () => {
    watch();
    for (let second = 0; second < 150; second += 1) {
      await wait(1000);
      press();
    }
    expect(asked).toHaveBeenCalledTimes(3);
  });

  it("tells the server of the first press, however soon after the page opened", async () => {
    watch();
    await wait(1000);
    press();
    expect(intents()).toEqual([["used", undefined]]);
  });

  it("goes to sign in when the server says the sign-in has ended", async () => {
    asked.mockReturnValue({ to: "/sign-in?ended=closed" });
    watch();
    await wait(2 * MINUTE);
    press();
    await wait(0);
    expect(replace).toHaveBeenCalledExactlyOnceWith("/sign-in?ended=closed");
  });

  it("does not take a stray press for an answer to the warning, and does take Stay signed in", async () => {
    const { stay } = watch();
    await wait(14 * MINUTE);
    press();
    expect(warnings).toEqual(["unused"]);
    stay();
    expect(warnings).toEqual(["unused", null]);
    await wait(13 * MINUTE);
    expect(intents()).toEqual([["used", undefined]]);
  });

  it("counts use in another tab, which also takes the warning away", async () => {
    watch();
    await wait(14 * MINUTE);
    FakeChannel.last.hear({ type: "used", at: Date.now() });
    expect(warnings).toEqual(["unused", null]);
    await wait(2 * MINUTE);
    expect(asked).not.toHaveBeenCalled();
  });

  it("still ends 12 hours after signing in, with a warning that can be put away once", async () => {
    const { stay } = watch(5 * MINUTE);
    await wait(4 * MINUTE);
    expect(warnings).toEqual(["longest"]);
    stay();
    press();
    expect(warnings).toEqual(["longest", null]);
    await wait(MINUTE);
    expect(intents().at(-1)).toEqual(["end", "longest"]);
  });
});

describe("a tab opened while the browser was kept signed in", () => {
  it("hears a tab start its limits, not each use of it, until it stops listening", () => {
    const heard = vi.fn<() => void>();
    const stop = hearWatchStart(heard);
    FakeChannel.last.hear({ type: "used", at: 1 });
    FakeChannel.last.hear({ type: "closed" });
    expect(heard).not.toHaveBeenCalled();
    FakeChannel.last.hear({ type: "started", at: 1 });
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
    expect(FakeChannel.last.said).toEqual(["closed"]);
  });
});

const navigation = new EventTarget();
const leave = () => window.dispatchEvent(new Event("pagehide"));

const navigate = (sameDocument: boolean, downloadRequest: string | null = null) => {
  const event = Object.assign(new Event("navigate"), {
    destination: { sameDocument },
    downloadRequest,
  });
  navigation.dispatchEvent(event);
};

describe("the open tab cookie", () => {
  beforeEach(() => vi.stubGlobal("navigation", navigation));

  it("has no end while the page is open, and a minute once it closes", () => {
    watch();
    leave();
    expect(written).toEqual([
      "flump_open=1; Path=/; SameSite=Lax",
      "flump_open=1; Path=/; SameSite=Lax; Max-Age=60",
    ]);
    expect(FakeChannel.last.said).toEqual([OPENED, { type: "closed" }]);
  });

  it("has 15 minutes when the page itself goes to another site, such as a payment page", () => {
    watch();
    navigate(false);
    leave();
    expect(written.at(-1)).toContain("Max-Age=900");
  });

  it.each([
    ["a move inside the app", () => navigate(true)],
    ["a download", () => navigate(false, "export.csv")],
    [
      "a download only the server knew of",
      () => {
        navigate(false);
        vi.setSystemTime(Date.now() + 31_000);
      },
    ],
  ])("has a minute after %s", (_name, before) => {
    watch();
    before();
    leave();
    expect(written.at(-1)).toContain("Max-Age=60");
  });

  it("is written again by a tab that stays open when another closes", () => {
    watch();
    FakeChannel.last.hear({ type: "closed" });
    expect(written).toHaveLength(2);
    expect(written[1]).not.toContain("Max-Age");
  });

  it("signs out a tab that comes back after it has gone", async () => {
    watch();
    jar = "";
    document.dispatchEvent(new Event("visibilitychange"));
    await wait(0);
    expect(intents()).toEqual([["end", "closed"]]);
    expect(written).toHaveLength(1);
  });
});
