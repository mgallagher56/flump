import { COOKIES } from "@flump/product";
import {
  AWAY_SECONDS,
  CLOSED_SECONDS,
  TELL_EVERY_MS,
  UNUSED_MS,
  WARNING_MS,
  WEB_SESSION_PATH,
} from "./signInLimits";
import type { SignInEnd, SignInLeft } from "./signInLimits";

export type SignOutWarningKind = Exclude<SignInEnd, "closed">;

const LOOK_MS = 30_000;
const LEAVING_MS = 30_000;
const RETRY_MS = 10_000;
const ANSWER_MS = 5000;

const USE_EVENTS = ["pointerdown", "keydown", "wheel", "touchmove"] as const;

type TabMessage = { type: "started" | "used"; at: number } | { type: "closed" };

const openTabsChannel = () =>
  typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("web-session");

export function hearWatchStart(onStart: () => void): () => void {
  const tabs = openTabsChannel();
  tabs?.addEventListener("message", ({ data }: MessageEvent<TabMessage>) => {
    if (data.type === "started") {
      onStart();
    }
  });
  return () => tabs?.close();
}

const isTabOpen = () => document.cookie.split("; ").includes(`${COOKIES.openTab}=1`);

function writeOpenTab(seconds?: number): void {
  const lifetime = seconds === undefined ? "" : `; Max-Age=${seconds}`;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${COOKIES.openTab}=1; Path=/; SameSite=Lax${lifetime}${secure}`;
}

type Answer = { to: string | null; left?: SignInLeft };

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

function leftFrom(value: unknown): SignInLeft | undefined {
  if (isObject(value) && "usedAgoMs" in value && "endsInMs" in value) {
    const { usedAgoMs, endsInMs } = value;
    if (typeof usedAgoMs === "number" && typeof endsInMs === "number") {
      return { usedAgoMs, endsInMs };
    }
  }
  return undefined;
}

async function tellServer(fields: Record<string, string>): Promise<Answer> {
  const { pathname, search } = window.location;
  const answer = await fetch(WEB_SESSION_PATH, {
    method: "POST",
    body: new URLSearchParams({ ...fields, returnTo: `${pathname}${search}` }),
    signal: AbortSignal.timeout(ANSWER_MS),
  });
  const body: unknown = await answer.json();
  const to = isObject(body) && "to" in body ? body.to : undefined;
  if (typeof to === "string") {
    return { to };
  }
  if (to === null) {
    return { to: null, left: isObject(body) && "left" in body ? leftFrom(body.left) : undefined };
  }
  throw new Error("The website gave no answer about this sign-in");
}

interface PageNavigation {
  navigation?: EventTarget;
}
interface NavigateEventLike extends Event {
  destination?: { sameDocument: boolean };
  downloadRequest?: string | null;
}

export function watchSignIn({
  endsAt: firstEndsAt,
  onWarning,
  onEnd,
}: {
  endsAt: number;
  onWarning: (warning: SignOutWarningKind | null) => void;
  onEnd: () => void;
}): { stay: () => void; stop: () => void } {
  let usedAt = Date.now();
  let isEnding = false;
  let toldAt = 0;
  let leavingAt = 0;
  let endsAt = firstEndsAt;
  let isLongestSeen = false;
  let warning: SignOutWarningKind | null = null;
  let timer: number | undefined;
  const listening = new AbortController();
  const tabs = openTabsChannel();
  const post = (message: TabMessage) => tabs?.postMessage(message);

  const stop = () => {
    window.clearTimeout(timer);
    listening.abort();
    tabs?.close();
  };
  const leave = (to: string) => {
    stop();
    document.body.hidden = true;
    onEnd();
    window.location.replace(to);
  };
  const end = async (why: SignInEnd) => {
    if (isEnding) {
      return;
    }
    isEnding = true;
    window.clearTimeout(timer);
    document.body.hidden = true;
    let answer: Answer;
    try {
      answer = await tellServer({ intent: "end", why });
    } catch {
      writeOpenTab(0);
      answer = { to: "/login" };
    }
    if (answer.to !== null) {
      leave(answer.to);
    } else if (answer.left) {
      isEnding = false;
      usedAt = Math.max(usedAt, Date.now() - answer.left.usedAgoMs);
      endsAt = Date.now() + answer.left.endsInMs;
      document.body.hidden = false;
      check();
    } else {
      stop();
      window.location.reload();
    }
  };

  const check = () => {
    if (isEnding) {
      return;
    }
    window.clearTimeout(timer);
    const now = Date.now();
    const unusedAt = usedAt + UNUSED_MS;
    const next: SignOutWarningKind = endsAt <= unusedAt ? "longest" : "unused";
    const left = Math.min(endsAt, unusedAt) - now;
    if (left <= 0) {
      void end(next);
      return;
    }
    const isNear = left <= WARNING_MS && !(next === "longest" && isLongestSeen);
    const shown = isNear ? next : null;
    if (shown !== warning) {
      warning = shown;
      onWarning(shown);
    }
    timer = window.setTimeout(
      check,
      Math.min(left > WARNING_MS ? left - WARNING_MS : left, LOOK_MS),
    );
  };

  const tell = async () => {
    toldAt = Date.now();
    try {
      const { to } = await tellServer({ intent: "used" });
      if (to !== null && !listening.signal.aborted) {
        leave(to);
      }
    } catch {
      toldAt = Date.now() - TELL_EVERY_MS + RETRY_MS;
    }
  };

  const markUsed = () => {
    usedAt = Date.now();
    post({ type: "used", at: usedAt });
  };
  const onUse = () => {
    const now = Date.now();
    if (now >= Math.min(endsAt, usedAt + UNUSED_MS)) {
      check();
    } else if (warning !== "unused" && now - usedAt >= 1000) {
      markUsed();
      if (now - toldAt >= TELL_EVERY_MS) {
        void tell();
      }
    }
  };

  const onBack = () => {
    if (!isTabOpen()) {
      void end("closed");
      return;
    }
    writeOpenTab();
    check();
  };
  const onLeave = () => {
    writeOpenTab(Date.now() - leavingAt < LEAVING_MS ? AWAY_SECONDS : CLOSED_SECONDS);
    post({ type: "closed" });
  };
  const onNavigate = (event: NavigateEventLike) => {
    if (event.destination?.sameDocument === false && !event.downloadRequest) {
      leavingAt = Date.now();
    }
  };
  const onTabMessage = ({ data }: MessageEvent<TabMessage>) => {
    if (data.type !== "closed") {
      usedAt = Math.max(usedAt, data.at);
      check();
    } else if (isTabOpen()) {
      writeOpenTab();
    }
  };

  const { signal } = listening;
  for (const name of USE_EVENTS) {
    window.addEventListener(name, onUse, { capture: true, passive: true, signal });
  }
  window.addEventListener("pagehide", onLeave, { signal });
  window.addEventListener("pageshow", (event) => event.persisted && onBack(), { signal });
  document.addEventListener("visibilitychange", () => !document.hidden && onBack(), { signal });
  const { navigation }: PageNavigation = window;
  navigation?.addEventListener("navigate", onNavigate, { signal });
  tabs?.addEventListener("message", onTabMessage);

  writeOpenTab();
  post({ type: "started", at: usedAt });
  check();

  return {
    stay: () => {
      isLongestSeen = warning === "longest";
      markUsed();
      void tell();
      check();
    },
    stop,
  };
}
