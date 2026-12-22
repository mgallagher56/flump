import { assertSafeOptions, PRIVATE_DATA_COLLECTION, scrubBreadcrumb } from "@flump/observability";
import { setFigureWorkingHiddenReporter } from "@repo/ui";
import * as Sentry from "@sentry/react";
import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vite-plus/test";
import { captureClientError, captureFigureWorkingHidden, DENY_URLS, init } from "./sentry.client";
import { WITHHELD } from "./withhold";

vi.mock("@sentry/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@sentry/react")>();
  return {
    ...actual,
    init: vi.fn(),
    captureException: vi.fn(),
    breadcrumbsIntegration: vi.fn(actual.breadcrumbsIntegration),
  };
});

vi.mock("@repo/ui", () => ({ setFigureWorkingHiddenReporter: vi.fn() }));

const DSN = "http://public@127.0.0.1:9/1";

function initArgs() {
  return vi.mocked(Sentry.init).mock.calls[0]?.[0] as unknown as Record<string, unknown> & {
    integrations: Array<{ name: string }>;
    beforeSend: (e: unknown) => { exception: { values: Array<{ value: string }> } } | null;
    beforeBreadcrumb: (b: unknown) => { data: Record<string, string> } | null;
  };
}

describe("sentry.client init", () => {
  beforeEach(() => vi.clearAllMocks());

  it("does nothing without a DSN", () => {
    expect(init(undefined)).toBe(false);
    expect(init({})).toBe(false);
    expect(init({ SENTRY_DSN: "  " })).toBe(false);
    expect(Sentry.init).not.toHaveBeenCalled();
  });

  it("passes options that satisfy assertSafeOptions", () => {
    expect(init({ SENTRY_DSN: DSN, SENTRY_RELEASE: "abc1234" })).toBe(true);
    const opts = initArgs();
    expect(() => assertSafeOptions(opts)).not.toThrow();
    expect(opts).toMatchObject({
      dsn: DSN,
      release: "abc1234",
      environment: "unknown",
      dataCollection: PRIVATE_DATA_COLLECTION,
      tracesSampleRate: 0,
      traceLifecycle: "static",
      defaultIntegrations: false,
      denyUrls: DENY_URLS,
    });
  });

  it("uses only the allow-listed integrations: no tracing, replay, feedback or session", () => {
    init({ SENTRY_DSN: DSN });
    const names = initArgs().integrations.map((i) => i.name);
    expect(names).toEqual(
      expect.arrayContaining(["GlobalHandlers", "Breadcrumbs", "LinkedErrors", "Dedupe"]),
    );
    for (const banned of [
      "HttpContext",
      "CultureContext",
      "Console",
      "BrowserSession",
      "BrowserTracing",
      "Replay",
      "Feedback",
    ]) {
      expect(names).not.toContain(banned);
    }
  });

  it("collects only fetch, xhr and history breadcrumbs", () => {
    init({ SENTRY_DSN: DSN });
    expect(Sentry.breadcrumbsIntegration).toHaveBeenCalledExactlyOnceWith({
      dom: false,
      sentry: false,
      fetch: true,
      xhr: true,
      history: true,
    });
  });

  it("denies browser extension scripts", () => {
    const denied = (url: string) => DENY_URLS.some((re) => re.test(url));
    expect(denied("chrome-extension://abc/content.js")).toBe(true);
    expect(denied("moz-extension://abc/content.js")).toBe(true);
    expect(denied("safari-web-extension://abc/content.js")).toBe(true);
    expect(denied("https://app.flump.test/assets/entry.js")).toBe(false);
  });

  it("scrubs a navigation breadcrumb down to the path", () => {
    init({ SENTRY_DSN: DSN });
    const crumb = initArgs().beforeBreadcrumb({
      category: "navigation",
      data: { from: "/dashboard", to: "/callback?code=X&state=Y" },
    });
    expect(crumb?.data.to).toBe("/callback");
    expect(JSON.stringify(crumb)).not.toMatch(/code=|state=/);
  });

  it("uses the shared scrubBreadcrumb and drops console and dom crumbs", () => {
    init({ SENTRY_DSN: DSN });
    expect(initArgs().beforeBreadcrumb).toBe(scrubBreadcrumb);
    expect(initArgs().beforeBreadcrumb({ category: "console", message: "token=abc" })).toBeNull();
    expect(initArgs().beforeBreadcrumb({ category: "ui.click", message: "button" })).toBeNull();
  });

  it("withholds exception messages before sending", () => {
    init({ SENTRY_DSN: DSN });
    const out = initArgs().beforeSend({
      exception: { values: [{ type: "TypeError", value: "ada@example.com is not valid" }] },
    });
    expect(out?.exception.values[0]?.value).toBe(WITHHELD);
  });
});

/** A thrown `data()` as the browser holds it, with the person's details in its payload. */
const refusal = (status: number, internal = false) => ({
  status,
  statusText: "",
  internal,
  data: { kind: "not-found", rootData: { user: { email: "ada@example.com" } } },
});

describe("captureClientError", () => {
  beforeEach(() => vi.clearAllMocks());

  it("ignores a refused or missing page, as the server does", () => {
    captureClientError(refusal(404));
    captureClientError(refusal(404, true));
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  it.each([
    ["a failed one", refusal(503), "503"],
    ["React Router's own refusal of a post with no action", refusal(405, true), "405"],
  ])("reports only the status of %s, never its payload", (_case, error, status) => {
    captureClientError(error);
    expect(Sentry.captureException).toHaveBeenCalledExactlyOnceWith(new Error("Thrown Response"), {
      tags: { response_status: status },
    });
  });

  it("keeps the status tag through the scrubber, which withholds the message", () => {
    init({ SENTRY_DSN: DSN });
    const event = {
      exception: { values: [{ type: "Error", value: "Thrown Response" }] },
      tags: { response_status: "503" },
    };
    expect(initArgs().beforeSend(event)).toMatchObject({ tags: { response_status: "503" } });
  });

  it("reports any other error as it is", () => {
    const error = new TypeError("boom");
    captureClientError(error);
    expect(Sentry.captureException).toHaveBeenCalledExactlyOnceWith(error);
  });
});

describe("hidden figure workings", () => {
  beforeEach(() => vi.clearAllMocks());

  it("registers the reporter only once Sentry is initialised", () => {
    init(undefined);
    expect(setFigureWorkingHiddenReporter).not.toHaveBeenCalled();
    init({ SENTRY_DSN: DSN });
    expect(setFigureWorkingHiddenReporter).toHaveBeenCalledExactlyOnceWith(
      captureFigureWorkingHidden,
    );
  });

  it("types the reported id as a working id: one ending in -working, or unnamed", () => {
    expectTypeOf<Parameters<typeof captureFigureWorkingHidden>[0]["workingId"]>().toEqualTypeOf<
      `${string}-working` | "unnamed"
    >();
    // @ts-expect-error a working id is named for its figure and ends in "-working"
    captureFigureWorkingHidden({ workingId: "budget-left-over", gap: "pounds" });
    captureFigureWorkingHidden({ workingId: "unnamed", gap: "pence" });
    expect(vi.mocked(Sentry.captureException).mock.calls.map(([, hint]) => hint)).toEqual([
      { tags: { figure_working: "budget-left-over", figure_working_gap: "pounds" } },
      { tags: { figure_working: "unnamed", figure_working_gap: "pence" } },
    ]);
  });

  it("reports the working id and gap size as tags, which survive scrubbing, and no amounts", () => {
    init({ SENTRY_DSN: DSN });
    captureFigureWorkingHidden({ workingId: "budget-left-over-working", gap: "pounds" });
    expect(Sentry.captureException).toHaveBeenCalledOnce();
    const tags = { figure_working: "budget-left-over-working", figure_working_gap: "pounds" };
    const [error, hint] = vi.mocked(Sentry.captureException).mock.calls[0] ?? [];
    if (!(error instanceof Error)) {
      throw new Error("expected an Error to be captured");
    }
    expect(error.name).toBe("FigureWorkingHidden");
    expect(hint).toEqual({ tags });
    // The event as Sentry builds it from that error and hint, through the app's beforeSend.
    const sent = initArgs().beforeSend({
      exception: { values: [{ type: error.name, value: error.message }] },
      tags,
    });
    expect(sent !== null && "tags" in sent ? sent.tags : undefined).toEqual(tags);
    const payload = JSON.stringify(sent);
    expect(payload).not.toMatch(/\d/);
    expect(payload).not.toContain("£");
  });
});
