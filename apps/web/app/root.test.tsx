import { fireEvent, render, screen, within } from "@testing-library/react";
import mockUser from "__mocks__/user";
import { createRoutesStub, data, Link, Outlet, RouterContextProvider } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

// The global test setup stubs parts of react-router; the root boundary needs the real router.
vi.mock("react-router", async () => await vi.importActual("react-router"));
vi.mock("./utils/auth.server", () => ({ getAuthSession: vi.fn() }));
vi.mock("./services/beta-mode.server", () => ({ isInviteOnly: vi.fn() }));

import { jsonResponse, profileFixture } from "~/test/fixtures/contractResponses";
import { RouteErrorBoundary } from "./features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
import { resetRememberedRootUser, useRootUser } from "./hooks/useRootUser";
import { DEFAULT_PROFILE } from "./hooks/useUserProfile";
import App, { ErrorBoundary, loader } from "./root";
import * as splatRoute from "./routes/$";
import { isInviteOnly } from "./services/beta-mode.server";
import { forgetRootFeatures } from "./services/root-features.server";
import { getAuthSession } from "./utils/auth.server";
import { RUNWAY_STORAGE_KEY } from "./utils/runwayStorage";

const ENV = { SENTRY_DSN: "", SENTRY_ENVIRONMENT: "", SENTRY_RELEASE: "" };
const rootData = (user: unknown) => () => ({ locale: "en", user, userProfile: null, ENV });

const primaryNavHrefs = () =>
  Array.from(screen.getByRole("navigation", { name: "Primary" }).querySelectorAll("a")).map((a) =>
    a.getAttribute("href"),
  );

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

/** A page's own boundary, as the app routes export it. */
function ChildBoundary() {
  return <RouteErrorBoundary />;
}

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

  it("shows the one not-invited page with no header, nav or Sign up, and a Sign out", async () => {
    renderRootBoundary(data({ kind: "not-invited", endpoint: "/user-profile" }, { status: 403 }));
    expect(
      await screen.findByRole("heading", { name: "This account has not been invited yet" }),
    ).toBeDefined();
    expect(
      screen.getByText(
        "Flump is in a private test. If you were expecting an invitation, check you signed in with the address it was sent to. If you were sent an invite link, open it again while signed in.",
      ),
    ).toBeDefined();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByRole("banner")).toBeNull();
    expect(screen.queryByRole("link", { name: /sign ?up/i })).toBeNull();
    expect(screen.queryByText("Error 403")).toBeNull();
    const signOut = screen.getByRole("button", { name: "Sign out" });
    expect(signOut.closest("form")?.getAttribute("action")).toBe("/logout");
    expect(document.title).toBe("This account has not been invited yet | Flump");
  });

  it("passes a page's not-invited error up to the root page, without the signed-in chrome", async () => {
    const Stub = createRoutesStub([
      {
        id: "root",
        loader: rootData(mockUser),
        Component: ShellOutlet,
        ErrorBoundary,
        HydrateFallback: NullFallback,
        children: [
          {
            path: "/",
            loader: () => {
              throw data({ kind: "not-invited", endpoint: "/accounts" }, { status: 403 });
            },
            Component: RouteContent,
            ErrorBoundary: ChildBoundary,
          },
        ],
      },
    ]);
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<Stub initialEntries={["/"]} />, { container: document });
    expect(
      await screen.findByRole("heading", { name: "This account has not been invited yet" }),
    ).toBeDefined();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByText("Route content")).toBeNull();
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
    vi.mocked(isInviteOnly).mockResolvedValue(false);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("returns the beta mode for the chrome", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(jsonResponse(profileFixture));
    expect((await loader(args)).inviteOnly).toBe(false);
    vi.mocked(isInviteOnly).mockResolvedValue(true);
    args = { ...args, context: new RouterContextProvider() };
    expect((await loader(args)).inviteOnly).toBe(true);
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

  it.each(["/invite", "/split"])(
    "on %s, marks the person not invited instead of throwing, with no user",
    async (path) => {
      globalThis.fetch = vi
        .fn()
        .mockResolvedValue(new Response('{"error":"not_invited"}', { status: 403 }));
      args = loaderArgs(new Request(`http://localhost${path}`));
      const result = await loader(args);
      expect(result.notInvited).toBe(true);
      expect(result.user).toBeNull();
    },
  );

  it("throws the not-invited route error instead of keeping the shell up", async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(new Response('{"error":"not_invited"}', { status: 403 }));
    const thrown = await loader(args).catch((error: unknown) => error);
    expect(thrown).toMatchObject({ init: { status: 403 }, data: { kind: "not-invited" } });
  });

  it("on a client navigation, the not-invited page offers the download only when there is data", async () => {
    // The profile read is refused; the export summary says whether there is anything to download.
    const answer = (hasData: boolean) => {
      globalThis.fetch = vi.fn(async (url: RequestInfo | URL) =>
        String(url).endsWith("/user-profile/export/summary")
          ? new Response(JSON.stringify({ hasData }), {
              headers: { "Content-Type": "application/json" },
            })
          : new Response('{"error":"not_invited"}', { status: 403 }),
      ) as typeof fetch;
    };
    answer(false);
    const nothing = await loader({ ...args, context: new RouterContextProvider() }).catch(
      (error: unknown) => error,
    );
    expect(nothing).toMatchObject({ data: { kind: "not-invited", offerDataDownload: false } });
    answer(true);
    const some = await loader({ ...args, context: new RouterContextProvider() }).catch(
      (error: unknown) => error,
    );
    expect(some).toMatchObject({ data: { kind: "not-invited", offerDataDownload: true } });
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
});
