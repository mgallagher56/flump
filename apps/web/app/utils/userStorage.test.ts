import { ONBOARDING_SEED_STORAGE_KEY, setStorageDriver } from "@flump/finance-engine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { FINANCIAL_BASELINE_STORAGE_KEY } from "~/state/baseline.store";
import { RUNWAY_STORAGE_KEY } from "./runwayStorage";
import {
  AI_SET_UP_VISIT_KEY,
  VIEW_ACCESS_DRAFT_KEY,
  clearUserStorage,
  USER_STORAGE_KEYS,
  watchLogoutForms,
  watchViewAccessDraft,
} from "./userStorage";

const submit = (id: string) =>
  document
    .getElementById(id)
    ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));

const kept = () => window.sessionStorage.getItem(VIEW_ACCESS_DRAFT_KEY);

describe("userStorage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem(FINANCIAL_BASELINE_STORAGE_KEY, '{"annualGrossSalary":50000}');
    window.localStorage.setItem("flump_financial_baseline_v1", "{}");
    window.localStorage.setItem(RUNWAY_STORAGE_KEY, "{}");
    window.localStorage.setItem("flump_setup_checklist_dismissed", "true");
    window.localStorage.setItem(ONBOARDING_SEED_STORAGE_KEY, "seed");
    window.localStorage.setItem("flump-theme", "dark");
    window.sessionStorage.setItem(AI_SET_UP_VISIT_KEY, "{}");
    window.sessionStorage.setItem(VIEW_ACCESS_DRAFT_KEY, "{}");
  });

  afterEach(() => {
    setStorageDriver(null);
    document.body.innerHTML = "";
  });

  it("clearUserStorage removes every per-user key and the seed but keeps the theme", () => {
    expect(USER_STORAGE_KEYS).toContain(FINANCIAL_BASELINE_STORAGE_KEY);
    clearUserStorage();
    for (const key of USER_STORAGE_KEYS) {
      expect(window.localStorage.getItem(key)).toBeNull();
    }
    expect(window.localStorage.getItem(ONBOARDING_SEED_STORAGE_KEY)).toBeNull();
    expect(window.sessionStorage.getItem(AI_SET_UP_VISIT_KEY)).toBeNull();
    expect(window.sessionStorage.getItem(VIEW_ACCESS_DRAFT_KEY)).toBeNull();
    expect(window.localStorage.getItem("flump-theme")).toBe("dark");
  });

  it("wipes on a logout form submit and leaves other forms alone", () => {
    const stop = watchLogoutForms();
    document.body.innerHTML =
      '<form id="other" action="/app/accounts"></form><form id="out" method="post" action="/logout"></form>';

    submit("other");
    expect(window.localStorage.getItem(RUNWAY_STORAGE_KEY)).not.toBeNull();

    submit("out");
    expect(window.localStorage.getItem(RUNWAY_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(FINANCIAL_BASELINE_STORAGE_KEY)).toBeNull();

    stop();
    window.localStorage.setItem(RUNWAY_STORAGE_KEY, "{}");
    submit("out");
    expect(window.localStorage.getItem(RUNWAY_STORAGE_KEY)).not.toBeNull();
  });
});

describe("the ticks kept for view-only access", () => {
  const MINUTES_15 = 15 * 60_000;
  const NOW = 1_800_000_000_000;

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    window.sessionStorage.clear();
  });

  afterEach(() => vi.useRealTimers());

  it("go 15 minutes after they were kept, on a page left open", () => {
    window.sessionStorage.setItem(VIEW_ACCESS_DRAFT_KEY, JSON.stringify({ at: NOW - 60_000 }));
    const stop = watchViewAccessDraft();
    vi.advanceTimersByTime(MINUTES_15 - 60_000);
    expect(kept()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(kept()).toBeNull();
    stop();
  });

  it.each([
    ["older than 15 minutes", JSON.stringify({ at: NOW - MINUTES_15 - 1 })],
    ["with no time", "{}"],
    ["that cannot be read", "not json"],
  ])("go as a page opens when they are %s", (_, saved) => {
    window.sessionStorage.setItem(VIEW_ACCESS_DRAFT_KEY, saved);
    watchViewAccessDraft()();
    expect(kept()).toBeNull();
  });

  it("leaves newer ticks kept meanwhile for their own 15 minutes", () => {
    window.sessionStorage.setItem(VIEW_ACCESS_DRAFT_KEY, JSON.stringify({ at: NOW }));
    const stop = watchViewAccessDraft();
    vi.advanceTimersByTime(60_000);
    window.sessionStorage.setItem(VIEW_ACCESS_DRAFT_KEY, JSON.stringify({ at: NOW + 60_000 }));
    vi.advanceTimersByTime(MINUTES_15);
    expect(kept()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(kept()).toBeNull();
    stop();
  });

  it.each([
    ["the tab is shown again", () => document.dispatchEvent(new Event("visibilitychange"))],
    ["the browser puts the page back", () => window.dispatchEvent(new Event("pageshow"))],
  ])("go when %s after the timer was held up", (_, comeBack) => {
    window.sessionStorage.setItem(VIEW_ACCESS_DRAFT_KEY, JSON.stringify({ at: NOW }));
    const stop = watchViewAccessDraft();
    // The clock moves on and no timer runs, as in a tab put to sleep.
    vi.setSystemTime(NOW + MINUTES_15 + 1);
    expect(kept()).not.toBeNull();
    comeBack();
    expect(kept()).toBeNull();
    stop();
  });

  it("go within 30 seconds of a computer waking with the page in front", () => {
    window.sessionStorage.setItem(VIEW_ACCESS_DRAFT_KEY, JSON.stringify({ at: NOW }));
    const stop = watchViewAccessDraft();
    vi.setSystemTime(NOW + MINUTES_15 + 1);
    vi.advanceTimersByTime(30_000);
    expect(kept()).toBeNull();
    stop();
  });

  it("are watched by one timer at a time, and by none once the watch stops", () => {
    window.sessionStorage.setItem(VIEW_ACCESS_DRAFT_KEY, JSON.stringify({ at: NOW }));
    const stop = watchViewAccessDraft();
    window.dispatchEvent(new Event("pageshow"));
    document.dispatchEvent(new Event("visibilitychange"));
    expect(vi.getTimerCount()).toBe(1);
    stop();
    window.dispatchEvent(new Event("pageshow"));
    expect(vi.getTimerCount()).toBe(0);
  });
});
