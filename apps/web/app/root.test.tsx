import { EXAMPLE_SWITCH } from "@flump/copy/example";
import { Dialog } from "@repo/ui";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import mockUser from "__mocks__/user";
import { useState } from "react";
import { createRoutesStub, data, Link, Outlet, RouterContextProvider } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

// The global test setup stubs parts of react-router; the root boundary needs the real router.
vi.mock("react-router", async () => await vi.importActual("react-router"));
vi.mock("./utils/auth.server", () => ({ getAuthSession: vi.fn() }));

import { jsonResponse, profileFixture } from "~/test/fixtures/contractResponses";
import { ACME } from "./features/business/business.fixtures";
import type { ExampleShown } from "./hooks/useExample";
import { resetRememberedRootUser, useRootUser } from "./hooks/useRootUser";
import { DEFAULT_PROFILE } from "./hooks/useUserProfile";
import App, { ErrorBoundary, loader, middleware } from "./root";
import * as splatRoute from "./routes/$";
import { forgetRootBusinesses } from "./services/root-business.server";
import { forgetRootFeatures } from "./services/root-features.server";
import { getAuthSession } from "./utils/auth.server";
import { RUNWAY_STORAGE_KEY } from "./utils/runwayStorage";

const ENV = { SENTRY_DSN: "", SENTRY_ENVIRONMENT: "", SENTRY_RELEASE: "" };
const rootData = (user: unknown) => () => ({ locale: "en", user, userProfile: null, ENV });

const primaryNavHrefs = () =>
  Array.from(screen.getByRole("navigation", { name: "Primary" }).querySelectorAll("a")).map((a) =>
    a.getAttribute("href"),
  );

const BUSINESS_ID = "3f0b8f6e-0000-4000-8000-000000000001";

const urlOf = (input: RequestInfo | URL): string =>
  input instanceof Request ? input.url : String(input);

const NullFallback = () => null;

function ThrowingPage(): never {
  throw new Error("render failed");
}

function RootOutlet() {
  return <Outlet />;
}

/** Like the app shell: reads the root user on every render, so the browser remembers it. */
function ShellOutlet() {
  useRootUser();
  return <Outlet />;
}

function GoSlowLink() {
  return <Link to="/slow">Go slow</Link>;
}

function SlowPage() {
  return <p>Slow page</p>;
}

const neverResolves = () => new Promise(() => {});

function RouteContent() {
  return <p>Route content</p>;
}

function renderRootBoundary(error: unknown) {
  const Stub = createRoutesStub([
    {
      path: "/",
      loader: () => {
        throw error;
      },
      Component: RouteContent,
      ErrorBoundary,
    },
  ]);
  return render(<Stub initialEntries={["/"]} />, { container: document });
}

/** A backend that answers the rollout flags read with two areas and every other read with a profile. */
const answerProfileAndFeatures: typeof fetch = async (url) =>
  String(url).endsWith("/features")
    ? jsonResponse({ features: ["pay", "budget"] })
    : jsonResponse(profileFixture);

describe("root ErrorBoundary", () => {
  afterEach(() => {
    resetRememberedRootUser();
    document.documentElement.className = "";
    document.documentElement.removeAttribute("data-theme");
  });

  it("renders the shared unavailable state as a single document without inline styles", async () => {
    renderRootBoundary(data({ kind: "unavailable" }, { status: 503 }));

    expect(await screen.findByRole("heading", { name: "We could not reach Flump" })).toBeDefined();
    expect(document.querySelectorAll("html")).toHaveLength(1);
    expect(document.querySelectorAll("[style]")).toHaveLength(0);
    expect(document.body.textContent).not.toMatch(/Uh oh/);
    expect(document.documentElement.getAttribute("data-theme")).toBeTruthy();
  });

  it("keeps the normal header, signed out, when the root loader itself failed", async () => {
    renderRootBoundary(data({ kind: "unavailable" }, { status: 503 }));
    await screen.findByRole("heading", { name: "We could not reach Flump" });
    expect(screen.getByRole("navigation", { name: "Primary" })).toBeDefined();
    expect(screen.getByRole("link", { name: "logIn" }).getAttribute("href")).toBe("/login");
    expect(document.documentElement.getAttribute("lang")).toBe("en-GB");
    expect(document.title).toBe("This page did not load | Flump");
  });

  it("keeps the signed-in header when the area gate refused the page before the root loader ran", async () => {
    renderRootBoundary(
      data(
        {
          kind: "not-found",
          comingSoon: "pension",
          rootData: {
            user: mockUser,
            userProfile: { ...DEFAULT_PROFILE, enabledPages: ["budget"] },
            features: ["pay", "budget"],
            isMobileClient: false,
            marketingUrl: "https://flump.test",
          },
        },
        { status: 404 },
      ),
    );
    await screen.findByRole("heading", { name: "Pension is coming soon" });
    expect(screen.getByRole("button", { name: "accountMenu" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "logIn" })).toBeNull();
    // The person's own menu, not the default one.
    expect(primaryNavHrefs()).toContain("/app/budget");
    expect(primaryNavHrefs()).not.toContain("/app/debt");
    expect(
      within(screen.getByRole("main")).getByRole("link", { name: "Back to home" }),
    ).toBeDefined();

    // Signing out from here clears what the browser keeps about the person, as from any page.
    localStorage.setItem(RUNWAY_STORAGE_KEY, "{}");
    const signOut = document.createElement("form");
    signOut.setAttribute("action", "/logout");
    document.body.append(signOut);
    fireEvent.submit(signOut);
    expect(localStorage.getItem(RUNWAY_STORAGE_KEY)).toBeNull();
    signOut.remove();
  });

  it("keeps the signed-in header when a page fails below the root loader", async () => {
    const Stub = createRoutesStub([
      {
        id: "root",
        path: "/",
        loader: rootData(mockUser),
        Component: ThrowingPage,
        ErrorBoundary,
        HydrateFallback: NullFallback,
      },
    ]);
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<Stub initialEntries={["/"]} />, { container: document });
    await screen.findByRole("heading", { name: "We could not load this page" });
    expect(primaryNavHrefs()).toContain("/app/budget");
    expect(screen.queryByRole("link", { name: "logIn" })).toBeNull();
  });

  it("keeps the signed-in header when a child route without its own boundary throws", async () => {
    const Stub = createRoutesStub([
      {
        id: "root",
        path: "/",
        loader: rootData(mockUser),
        Component: RootOutlet,
        ErrorBoundary,
        HydrateFallback: NullFallback,
        children: [{ path: "broken", Component: ThrowingPage }],
      },
    ]);
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<Stub initialEntries={["/broken"]} />, { container: document });
    await screen.findByRole("heading", { name: "We could not load this page" });
    expect(primaryNavHrefs()).toContain("/app/budget");
    expect(screen.queryByRole("link", { name: "logIn" })).toBeNull();
    expect(screen.getByRole("button", { name: "accountMenu" })).toBeDefined();
  });

  it("keeps the signed-in shell when a later data request fails and takes the root data with it (P17)", async () => {
    // First load: the root loader gives the user. Then a link's data request fails for every
    // route, the root too (a dropped connection), so React Router drops the root data.
    let rootCalls = 0;
    const Stub = createRoutesStub([
      {
        id: "root",
        path: "/",
        loader: () => {
          rootCalls += 1;
          if (rootCalls > 1) {
            throw new TypeError("Failed to fetch");
          }
          return rootData(mockUser)();
        },
        shouldRevalidate: () => true,
        Component: ShellOutlet,
        ErrorBoundary,
        HydrateFallback: NullFallback,
        children: [
          { index: true, Component: GoSlowLink },
          { path: "slow", Component: SlowPage },
        ],
      },
    ]);
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<Stub initialEntries={["/"]} />, { container: document });
    fireEvent.click(await screen.findByRole("link", { name: "Go slow" }));
    await screen.findByRole("heading", { name: "We could not reach Flump" });
    expect(primaryNavHrefs()).toContain("/app/budget");
    expect(screen.queryByRole("link", { name: "logIn" })).toBeNull();
    expect(screen.getByRole("button", { name: "accountMenu" })).toBeDefined();
  });

  it("renders the unknown state for a plain Error without leaking its message", async () => {
    renderRootBoundary(new Error("secret token abc123"));

    expect(
      await screen.findByRole("heading", { name: "We could not load this page" }),
    ).toBeDefined();
    expect(document.body.textContent).not.toMatch(/secret token/);
    expect(document.querySelectorAll("html")).toHaveLength(1);
    expect(document.querySelectorAll("[style]")).toHaveLength(0);
  });
});

const renderUnknownAppUrl = (user: unknown) => {
  const Stub = createRoutesStub([
    {
      id: "root",
      path: "/",
      loader: rootData(user),
      Component: App,
      HydrateFallback: NullFallback,
      children: [
        {
          path: "*",
          loader: splatRoute.loader,
          Component: splatRoute.default,
          ErrorBoundary: splatRoute.ErrorBoundary,
        },
      ],
    },
  ]);
  return render(<Stub initialEntries={["/app/not-a-page"]} />, { container: document });
};

describe("root App 404", () => {
  it("an unknown /app/* URL keeps the signed-in header and offers one way back", async () => {
    renderUnknownAppUrl(mockUser);
    expect(await screen.findByRole("heading", { name: "We cannot find that page" })).toBeDefined();
    expect(primaryNavHrefs()).toContain("/app/budget");
    const main = screen.getByRole("main");
    expect(within(main).getAllByRole("link")).toHaveLength(1);
    expect(within(main).getByRole("link", { name: "Back to home" }).getAttribute("href")).toBe("/");
    expect(document.documentElement.getAttribute("lang")).toBe("en-GB");
  });

  it("an unknown URL keeps the signed-out header for a visitor", async () => {
    renderUnknownAppUrl(null);
    expect(await screen.findByRole("heading", { name: "We cannot find that page" })).toBeDefined();
    expect(screen.getByRole("navigation", { name: "Primary" })).toBeDefined();
    expect(screen.getByRole("link", { name: "logIn" })).toBeDefined();
    expect(
      within(screen.getByRole("main")).getByRole("link", { name: "Go to the home page" }),
    ).toBeDefined();
  });
});

describe("root App loading state", () => {
  it("keeps the current page on screen while a slow navigation loads, with only the progress bar", async () => {
    const Stub = createRoutesStub([
      {
        id: "root",
        path: "/",
        loader: rootData(null),
        Component: App,
        HydrateFallback: NullFallback,
        children: [
          { index: true, Component: GoSlowLink },
          { path: "slow", loader: neverResolves, Component: SlowPage },
        ],
      },
    ]);
    render(<Stub initialEntries={["/"]} />, { container: document });
    fireEvent.click(await screen.findByRole("link", { name: "Go slow" }));
    // The progress bar appears after the shared delay; the old page is never swapped for a skeleton.
    expect(await screen.findByRole("progressbar", {}, { timeout: 2000 })).toBeDefined();
    expect(screen.queryByTestId("page-skeleton")).toBeNull();
    expect(screen.getByText("Go slow").closest("[style*='display: none']")).toBeNull();
  });
});

describe("root App landmarks", () => {
  it("skip link targets the main landmark", async () => {
    const Stub = createRoutesStub([
      {
        path: "/",
        loader: rootData(null),
        Component: App,
        HydrateFallback: NullFallback,
      },
    ]);
    render(<Stub initialEntries={["/"]} />, { container: document });

    const link = await screen.findByRole("link", { name: "Skip to content" });
    expect(link.getAttribute("href")).toBe("#main-content");
    const main = document.getElementById("main-content");
    expect(main?.tagName).toBe("MAIN");
    expect(main?.getAttribute("tabindex")).toBe("-1");
    // The shell owns the one gap above the footer, so a page without PageBody (which adds no
    // bottom padding inside this main) never sits flush against the footer line.
    expect(main?.className).toContain("pb_page.section");
  });

  it.each([
    ["the saved colour with Flump Plus", true, "sky"],
    ["mint once Plus has ended", false, null],
  ])("shows %s", async (_what, plusLook, shown) => {
    const userProfile = { ...DEFAULT_PROFILE, appColour: "sky", plusLook };
    const Stub = createRoutesStub([
      {
        id: "root",
        path: "/",
        loader: () => ({ ...rootData(mockUser)(), userProfile, appColoursHref: null }),
        Component: App,
        HydrateFallback: NullFallback,
      },
    ]);
    render(<Stub initialEntries={["/"]} />, { container: document });
    await screen.findByRole("link", { name: "Skip to content" });
    expect(document.documentElement.getAttribute("data-colour")).toBe(shown);
  });

  it("puts the Umami tag in the head only when the loader gives one", async () => {
    const attrs = [
      ["src", "https://stats.flump.example/script.js"],
      ["data-website-id", "b59e9c65-ae32-47f1-8400-119fcf4861c4"],
      ["data-auto-track", "false"],
      ["data-before-send", "flumpUmamiBeforeSend"],
    ];
    const Stub = createRoutesStub([
      {
        path: "/",
        loader: () => ({ ...rootData(null)(), umamiScript: attrs }),
        Component: App,
        HydrateFallback: NullFallback,
      },
    ]);
    render(<Stub initialEntries={["/"]} />, { container: document });
    await screen.findByRole("link", { name: "Skip to content" });
    const tag = document.head.querySelector('script[src="https://stats.flump.example/script.js"]');
    expect(tag?.getAttribute("data-before-send")).toBe("flumpUmamiBeforeSend");
    expect(tag?.getAttribute("data-auto-track")).toBe("false");
    expect(tag?.hasAttribute("defer")).toBe(true);
  });

  it("puts no Umami tag in the head without one", async () => {
    const Stub = createRoutesStub([
      { path: "/", loader: rootData(null), Component: App, HydrateFallback: NullFallback },
    ]);
    render(<Stub initialEntries={["/"]} />, { container: document });
    await screen.findByRole("link", { name: "Skip to content" });
    expect(document.querySelector("script[data-website-id]")).toBeNull();
  });

  it("renders AppFooter for signed-in users", async () => {
    const SignedInStub = createRoutesStub([
      {
        id: "root",
        path: "/",
        loader: rootData(mockUser),
        Component: App,
        HydrateFallback: NullFallback,
      },
    ]);
    render(<SignedInStub initialEntries={["/"]} />, { container: document });
    const footer = await screen.findByRole("contentinfo");
    // One line: the logo linked home and the company name.
    expect(within(footer).getByRole("link", { name: "Flump home" }).getAttribute("href")).toBe("/");
  });

  it("omits AppFooter when signed out", async () => {
    const SignedOutStub = createRoutesStub([
      {
        id: "root",
        path: "/",
        loader: rootData(null),
        Component: App,
        HydrateFallback: NullFallback,
      },
    ]);
    render(<SignedOutStub initialEntries={["/"]} />, { container: document });
    await screen.findByRole("main");
    expect(screen.queryByRole("contentinfo")).toBeNull();
  });
});

/** Root loader arguments for a request, with a fresh router context as React Router gives each one. */
const loaderArgs = (request: Request): LoaderFunctionArgs => ({
  request,
  url: new URL(request.url),
  pattern: "/",
  params: {},
  context: new RouterContextProvider(),
});

/** A backend for a person with these areas open and these pages on, whose business this is. */
const answerAs = (features: Array<string>, enabledPages: Array<string>, business: unknown) => {
  const asked = vi.fn(async (input: RequestInfo | URL) => {
    const url = urlOf(input);
    if (url.endsWith("/features")) {
      return jsonResponse({ features });
    }
    if (url.endsWith("/business")) {
      return business === undefined
        ? new Response("x", { status: 503 })
        : jsonResponse({ business, costs: [], payments: [] });
    }
    return jsonResponse({ ...profileFixture, enabledPages });
  });
  globalThis.fetch = asked;
  forgetRootFeatures();
  forgetRootBusinesses();
  return asked;
};

/** The root loader's answer for that person. */
const read = (
  features: Array<string>,
  enabledPages: Array<string>,
  business: unknown,
  path = "/",
) => {
  const asked = answerAs(features, enabledPages, business);
  return { asked, result: loader(loaderArgs(new Request(`http://localhost${path}`))) };
};

/** Runs the last gate for that person on a page that is not open yet, which it refuses by throwing. */
const askForClosedPage = async (business: unknown, features = ["business"]): Promise<void> => {
  answerAs(features, ["business"], business);
  const args = loaderArgs(new Request("http://localhost/app/pension"));
  await middleware.at(-1)?.(args, async () => new Response("page"));
};

describe("root loader", () => {
  // A fresh router context per call, as React Router gives each request (the profile read is
  // shared per context).
  let args: LoaderFunctionArgs;

  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  beforeEach(() => {
    args = loaderArgs(new Request("http://localhost/"));
    vi.mocked(getAuthSession).mockResolvedValue({
      user: { id: "u" },
      accessToken: "tok",
      headers: undefined,
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("gives the share image as an absolute URL on the request's own origin", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(jsonResponse(profileFixture));
    args = { ...args, request: new Request("https://app.flump.example/app/budget?x=1") };
    expect((await loader(args)).shareImage).toBe("https://app.flump.example/share-image.png");
  });

  it("gives the Umami tag for the request's host only when counting visits is configured", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(jsonResponse(profileFixture));
    args = { ...args, request: new Request("https://app.flump.example/app/budget") };
    vi.stubEnv("UMAMI_URL", "https://stats.flump.example");
    vi.stubEnv("UMAMI_APP_ID", "b59e9c65-ae32-47f1-8400-119fcf4861c4");
    try {
      const on = new Map((await loader(args)).umamiScript);
      expect(on.get("src")).toBe("https://stats.flump.example/script.js");
      expect(on.get("data-domains")).toBe("app.flump.example");
      vi.stubEnv("UMAMI_URL", "");
      args = { ...args, context: new RouterContextProvider() };
      expect((await loader(args)).umamiScript).toBeNull();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("reads the business's name only for a person whose Business is open and on", async () => {
    const named = {
      id: BUSINESS_ID,
      name: "Acme Ltd",
      createdAt: "2026-12-20T12:00:00.000Z",
      updatedAt: "2026-12-20T12:00:00.000Z",
    };
    const on = read(["business"], ["business"], named);
    expect((await on.result).businessName).toBe("Acme Ltd");
    expect(on.asked.mock.calls.filter(([url]) => urlOf(url).endsWith("/business"))).toHaveLength(1);
    expect((await read(["business"], ["business"], null).result).businessName).toBeNull();
    // Not known is not the same as none: the switch stays through one failed read.
    expect((await read(["business"], ["business"], undefined).result).businessName).toBeUndefined();
    // Switched off in Settings, its own pages still link to each other.
    const page = read(["business"], ["budget"], named, "/app/business/costs");
    expect((await page.result).businessName).toBe("Acme Ltd");
    const closed = read([], ["budget"], named, "/app/business/costs");
    expect((await closed.result).businessName).toBeNull();
    for (const off of [read(["business"], ["budget"], named), read([], ["business"], named)]) {
      expect((await off.result).businessName).toBeNull();
      expect(off.asked.mock.calls.some(([url]) => urlOf(url).endsWith("/business"))).toBe(false);
    }
  });

  it("gives a page refused as coming soon the same business name", async () => {
    // No business set up: null, so no switch. Left out, it would read as a name not known.
    await expect(askForClosedPage(null)).rejects.toMatchObject({
      data: { rootData: { businessName: null } },
    });
    await expect(askForClosedPage(ACME.business)).rejects.toMatchObject({
      data: { comingSoon: "pension", rootData: { businessName: "Acme Ltd" } },
    });
  });

  it("gives a page refused as coming soon the colours too, where they are open", async () => {
    await expect(askForClosedPage(null)).rejects.toMatchObject({
      data: { rootData: { appColoursHref: null } },
    });
    await expect(askForClosedPage(null, ["business", "appColours", "plus"])).rejects.toMatchObject({
      data: { rootData: { appColoursHref: expect.any(String) } },
    });
  });

  it("keeps the shell up with a null profile when the backend is 503", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error("down"));
    const result = await loader(args);
    expect(result.userProfile).toBeNull();
    expect(Object.keys(result.ENV).sort()).toEqual([
      "SENTRY_DSN",
      "SENTRY_ENVIRONMENT",
      "SENTRY_RELEASE",
    ]);
    expect(result).not.toHaveProperty("accessToken");
  });

  it("keeps the shell up with a null profile when the backend is 401", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response("x", { status: 401 }));
    const result = await loader(args);
    expect(result.userProfile).toBeNull();
    expect(result.user).toEqual({ id: "u" });
  });

  it("sends an erased account (410) to finish the deletion", async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(new Response('{"error":"account_deleted"}', { status: 410 }));
    const thrown = await loader(args).catch((error: unknown) => error);
    expect(thrown).toBeInstanceOf(Response);
    if (!(thrown instanceof Response)) {
      throw thrown;
    }
    expect(thrown.status).toBe(302);
    expect(thrown.headers.get("Location")).toBe("/account-deleted?state=pending");
  });

  it("does not redirect a 410 while already on the account-deleted page", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response("{}", { status: 410 }));
    const onPage = loaderArgs(new Request("http://localhost/account-deleted?state=pending"));
    const result = await loader(onPage);
    expect(result.userProfile).toBeNull();
  });

  it("logs only the kind and endpoint, never the token", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response("x", { status: 500 }));
    await loader(args);
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).toContain("/user-profile");
    expect(logged).not.toContain("tok");
  });

  it("carries the rollout flags read beside the profile", async () => {
    forgetRootFeatures();
    globalThis.fetch = vi.fn(answerProfileAndFeatures);
    const result = await loader({ ...args, context: new RouterContextProvider() });
    expect(result.features).toEqual(["pay", "budget"]);
    expect(result.userProfile).toEqual(profileFixture);
  });

  it("loads the profile on success", async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(jsonResponse({ ...profileFixture, annualSalary: 5 }));
    const result = await loader(args);
    expect(result.userProfile).toEqual({ ...profileFixture, annualSalary: 5 });
  });

  it("lets a redirect Response from the auth session pass through", async () => {
    const r = new Response(null, { status: 302, headers: { Location: "/x" } });
    vi.mocked(getAuthSession).mockRejectedValue(r);
    await expect(loader(args)).rejects.toBe(r);
  });

  it("counts waiting imports only for someone Imports is open to", async () => {
    const reads: Array<string> = [];
    const answerWith = (features: Array<string>) =>
      vi.fn(async (url: RequestInfo | URL) => {
        reads.push(String(url));
        return String(url).endsWith("/features")
          ? jsonResponse({ features })
          : String(url).endsWith("/imports")
            ? jsonResponse([])
            : jsonResponse(profileFixture);
      });
    forgetRootFeatures();
    globalThis.fetch = answerWith(["budget"]);
    expect((await loader(args)).waitingImports).toBe(0);
    expect(reads.some((url) => url.endsWith("/imports"))).toBe(false);
    forgetRootFeatures();
    globalThis.fetch = answerWith(["budget", "imports"]);
    await loader(args);
    expect(reads.some((url) => url.endsWith("/imports"))).toBe(true);
  });
});

function FormPage() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Add account
      </button>
      <Dialog id="add" open={open} title="Add an account" onOpenChange={setOpen}>
        <input aria-label="Name" />
      </Dialog>
    </>
  );
}
const showApp = (example: ExampleShown | null) => {
  const Stub = createRoutesStub([
    {
      id: "root",
      path: "/",
      loader: () => ({ ...rootData(mockUser)(), example }),
      Component: App,
      HydrateFallback: NullFallback,
      children: [{ index: true, Component: FormPage }],
    },
  ]);
  render(<Stub initialEntries={["/"]} />, { container: document });
};

/** Says nothing about a size until the test runs what it holds. */
class HeldResizeObserver {
  static measured: Array<() => void> = [];
  private readonly onResize: () => void;
  constructor(onResize: () => void) {
    this.onResize = onResize;
  }
  observe = () => HeldResizeObserver.measured.push(this.onResize);
  unobserve = vi.fn<() => void>();
  disconnect = vi.fn<() => void>();
}

describe("root App in an example", () => {
  it("puts the bar over the page, and the notice in place of a form", async () => {
    showApp({ id: "renting", offered: ["renting", "mortgage"], details: [] });
    expect(await screen.findByRole("region", { name: "Example figures" })).toBeDefined();
    expect(await screen.findByRole("group", { name: EXAMPLE_SWITCH.label })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Add account" }));
    expect(await screen.findByRole("dialog", { name: "This is an example" })).toBeDefined();
    expect(screen.queryByLabelText("Name")).toBeNull();
  });

  it("leaves room for the bar and the switch, from before either can be measured", async () => {
    vi.stubGlobal("ResizeObserver", HeldResizeObserver);
    showApp({ id: "renting", offered: ["renting", "mortgage"], details: [] });
    const page = await screen.findByRole("main");
    const shell = page.closest<HTMLElement>("[data-app-shell]");
    expect(shell?.className).toContain("115px");
    await screen.findByRole("region", { name: "Example figures" });
    await screen.findByRole("group", { name: EXAMPLE_SWITCH.label });
    // Nothing has a height in these tests, so each writes only its own gap.
    act(() => {
      for (const run of HeldResizeObserver.measured) {
        run();
      }
    });
    expect(shell?.style.getPropertyValue("--app-header-offset")).toBe("0px");
    expect(shell?.style.paddingBottom).toBe("12px");
    vi.unstubAllGlobals();
  });

  it("has neither for anybody signed in, whose form opens", async () => {
    showApp(null);
    const shell = (await screen.findByRole("main")).closest("[data-app-shell]");
    expect(shell?.getAttribute("style")).toBeNull();
    expect(shell?.className).toContain("67px");
    fireEvent.click(await screen.findByRole("button", { name: "Add account" }));
    expect(screen.getByLabelText("Name")).toBeDefined();
    expect(screen.queryByRole("region", { name: "Example figures" })).toBeNull();
    expect(screen.queryByRole("group", { name: EXAMPLE_SWITCH.label })).toBeNull();
  });
});
