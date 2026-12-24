import { fireEvent, render, screen, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { ThemeProvider } from "../../context/ThemeContext";
import { Header, MAIN_ID } from "./Header";

/** The HTML element a query found, or a clear failure when it found none. */
function htmlElement(found: EventTarget | null | undefined): HTMLElement {
  if (!(found instanceof HTMLElement)) {
    throw new Error("Expected an HTML element");
  }
  return found;
}

describe("Header", () => {
  beforeEach(() => {
    // oxlint-disable-next-line unicorn/no-document-cookie -- Cookie testing helper
    document.cookie = "flump_has_session=; path=/; max-age=0";
  });

  it("shows the Flump name beside the logo in the bar and the phone menu (owner, 9 Dec 2026)", () => {
    render(
      <HelmetProvider>
        <ThemeProvider>
          <MemoryRouter>
            <Header />
          </MemoryRouter>
        </ThemeProvider>
      </HelmetProvider>,
    );
    const inBar = screen.getAllByTestId("home-logo-name");
    expect(inBar.map((el) => el.textContent)).toEqual(["Flump"]);
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    const names = screen.getAllByTestId("home-logo-name");
    expect(names.map((el) => el.textContent)).toEqual(["Flump", "Flump"]);
    // Hidden from assistive technology and inside the home link, so the link's name is read once.
    const homeLinks = screen.getAllByRole("link", { name: "Flump home" });
    for (const name of names) {
      expect(name.getAttribute("aria-hidden")).toBe("true");
      expect(homeLinks.some((link) => link.contains(name))).toBe(true);
    }
  });

  it("starts with a skip link and lists the Features group first in the menu, then each page with a hint", () => {
    render(
      <HelmetProvider>
        <ThemeProvider>
          <MemoryRouter>
            <Header />
          </MemoryRouter>
        </ThemeProvider>
      </HelmetProvider>,
    );
    const skip = screen.getByRole("link", { name: "Skip to main content" });
    expect(skip.getAttribute("href")).toBe(`#${MAIN_ID}`);
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    const drawer = screen.getByRole("navigation", { name: "Mobile navigation" });
    // E42 S4: the five areas under the "Features" heading, as in the app, then the AI connection
    // and Security and privacy.
    const group = within(drawer).getByRole("list", { name: "Features" });
    expect(
      within(group)
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["Accounts", "/features/accounts"],
      ["Budget", "/features/budget"],
      ["Income", "/features/pay"],
      ["Savings and retirement", "/features/savings-and-pension"],
      ["Debt and borrowing", "/features/debt-and-borrowing"],
      ["Connect AI", "/features/ai-connection"],
      ["All features", "/features"],
      ["Mobile app", "/mobile-app"],
      ["Security and privacy", "/security"],
    ]);
    // A divider sets Security and privacy apart (the approved features prototype); only there.
    const items = within(group).getAllByRole("listitem");
    expect(items.map((item) => item.className !== "")).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
    expect(within(drawer).queryByRole("link", { name: /calculators/i })).toBeNull();
    // Each hint adds meaning rather than repeating its label (P71).
    for (const [label, hint] of [
      ["Pricing", "Free to use"],
      ["Contact", "Email us"],
    ]) {
      const link = within(drawer).getByRole("link", { name: new RegExp(`^${label}`) });
      expect(link.textContent).toBe(`${label}${hint}`);
    }
    // P71: the menu offers Contact; the top bar does not.
    expect(
      within(drawer)
        .getByRole("link", { name: /^Contact/ })
        .getAttribute("href"),
    ).toBe("/contact");
    const primary = screen.getByRole("navigation", { name: "Primary" });
    expect(within(primary).queryByRole("link", { name: /Contact/ })).toBeNull();
  });

  it("renders two top links (a Features menu and Pricing), 'Sign in' as the only action, Reduce motion and the theme toggle when no session", () => {
    render(
      <HelmetProvider>
        <ThemeProvider>
          <MemoryRouter>
            <Header />
          </MemoryRouter>
        </ThemeProvider>
      </HelmetProvider>,
    );

    const primary = screen.getByRole("navigation", { name: "Primary" });
    expect(
      within(primary)
        .getAllByRole("listitem")
        .filter((li) => li.parentElement?.parentElement === primary)
        .map((li) => li.textContent),
    ).toEqual(["Features", "Pricing"]);
    expect(screen.queryByRole("link", { name: /calculators/i })).toBeNull();
    expect(within(primary).queryByRole("link", { name: "Connect AI" })).toBeNull();
    // The Features menu opens on press and lists the areas, the AI connection and Security.
    const features = within(primary).getByRole("button", { name: "Features" });
    expect(features.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(features);
    expect(features.getAttribute("aria-expanded")).toBe("true");
    for (const [name, href] of [
      ["All features", "/features"],
      ["Debt and borrowing", "/features/debt-and-borrowing"],
      ["Connect AI", "/features/ai-connection"],
      ["Security and privacy", "/security"],
    ]) {
      expect(
        within(primary)
          .getByRole("link", { name: new RegExp(`^${name}`) })
          .getAttribute("href"),
      ).toBe(href);
    }
    // The interactive preview page was dropped (owner, 20 Dec 2026): no Preview link.
    expect(screen.queryByRole("link", { name: "Preview" })).toBeNull();
    expect(document.querySelector('a[href^="/preview"]')).toBeNull();
    expect(document.querySelector('a[href*="/sandbox"]')).toBeNull();
    expect(document.querySelector('a[href^="/mcp"], a[href^="/tools"]')).toBeNull();

    expect(screen.getAllByText("Sign in").length).toBeGreaterThan(0);
    // Owner, 28 Nov 2026: no call to action in the header, bar or menu; Sign in is its only action.
    expect(screen.queryByText("Request an invite")).toBeNull();
    expect(document.querySelector('header a[href="/contact#beta"]')).toBeNull();
    // "Reduce motion" beside the theme switch, off until pressed (MK14).
    expect(screen.getByRole("button", { name: "Reduce motion" }).getAttribute("aria-pressed")).toBe(
      "false",
    );
    expect(screen.getAllByRole("group", { name: "Colour theme" })).toHaveLength(1);
    expect(screen.queryByText("Go to dashboard")).toBeNull();
  });

  it("uses the shared logo linked home, with no text wordmark", () => {
    render(
      <HelmetProvider>
        <ThemeProvider>
          <MemoryRouter>
            <Header />
          </MemoryRouter>
        </ThemeProvider>
      </HelmetProvider>,
    );
    const home = screen.getByRole("link", { name: "Flump home" });
    expect(home.getAttribute("href")).toBe("/");
    expect(home.querySelector("svg")).not.toBeNull();
  });

  it("marks the current section with aria-current", () => {
    render(
      <HelmetProvider>
        <ThemeProvider>
          <MemoryRouter initialEntries={["/pricing"]}>
            <Header />
          </MemoryRouter>
        </ThemeProvider>
      </HelmetProvider>,
    );
    expect(screen.getByRole("link", { name: "Pricing" }).getAttribute("aria-current")).toBe("page");
  });

  it.each([
    ["/features/budget", "Budget"],
    ["/features/ai-connection/", "Connect AI"],
    ["/security", "Security and privacy"],
  ])("on %s marks the Features menu and, in the phone menu, the page's own link", (path, label) => {
    render(
      <HelmetProvider>
        <ThemeProvider>
          <MemoryRouter initialEntries={[path]}>
            <Header />
          </MemoryRouter>
        </ThemeProvider>
      </HelmetProvider>,
    );
    const primary = screen.getByRole("navigation", { name: "Primary" });
    expect(
      within(primary).getByRole("button", { name: "Features" }).getAttribute("aria-current"),
    ).toBe("page");
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    const group = screen.getByRole("list", { name: "Features" });
    expect(within(group).getByRole("link", { current: "page" }).textContent).toBe(label);
  });

  it("renders 'Go to dashboard' when flump_has_session=1 cookie is present", () => {
    // oxlint-disable-next-line unicorn/no-document-cookie -- Cookie testing helper
    document.cookie = "flump_has_session=1; path=/";

    render(
      <HelmetProvider>
        <ThemeProvider>
          <MemoryRouter>
            <Header />
          </MemoryRouter>
        </ThemeProvider>
      </HelmetProvider>,
    );

    expect(screen.getByText("Go to dashboard")).toBeDefined();
    expect(screen.queryByText("Sign in")).toBeNull();
    expect(screen.queryByText("Request an invite")).toBeNull();
    expect(screen.getAllByRole("group", { name: "Colour theme" })).toHaveLength(1);
  });

  it("toggles the mobile navigation drawer when clicking the mobile menu button", () => {
    render(
      <HelmetProvider>
        <ThemeProvider>
          <MemoryRouter>
            <Header />
          </MemoryRouter>
        </ThemeProvider>
      </HelmetProvider>,
    );

    const toggleButton = screen.getByRole("button", { name: /open navigation menu/i });
    expect(toggleButton).toBeDefined();
    expect(toggleButton.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("navigation", { name: /mobile navigation/i })).toBeNull();

    // Open mobile menu
    fireEvent.click(toggleButton);

    expect(toggleButton.getAttribute("aria-expanded")).toBe("true");
    const mobileNav = screen.getByRole("navigation", { name: /mobile navigation/i });
    expect(mobileNav).toBeDefined();
    expect(within(mobileNav).getByRole("link", { name: /pricing/i })).toBeDefined();
    // The menu opens with Sign in alone: no call to action (owner, 28 Nov 2026).
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByRole("link", { name: "Sign in" })).toBeDefined();
    expect(dialog.queryByText("Request an invite")).toBeNull();

    // Close mobile menu from the drawer's close button
    fireEvent.click(screen.getByRole("button", { name: /close navigation menu/i }));
    expect(toggleButton.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("navigation", { name: /mobile navigation/i })).toBeNull();
  });

  it("closes the mobile drawer when clicking a mobile nav link", () => {
    render(
      <HelmetProvider>
        <ThemeProvider>
          <MemoryRouter>
            <Header />
          </MemoryRouter>
        </ThemeProvider>
      </HelmetProvider>,
    );

    const toggleButton = screen.getByRole("button", { name: /open navigation menu/i });
    fireEvent.click(toggleButton);

    const mobilePricingLink = screen
      .getByRole("navigation", { name: /mobile navigation/i })
      .querySelector('a[href="/pricing"]');
    expect(mobilePricingLink).not.toBeNull();

    if (mobilePricingLink) {
      fireEvent.click(mobilePricingLink);
    }

    expect(screen.queryByRole("navigation", { name: /mobile navigation/i })).toBeNull();
  });

  it("renders mobile drawer with dashboard link when session is present", () => {
    // oxlint-disable-next-line unicorn/no-document-cookie -- Cookie testing helper
    document.cookie = "flump_has_session=1; path=/";

    render(
      <HelmetProvider>
        <ThemeProvider>
          <MemoryRouter>
            <Header />
          </MemoryRouter>
        </ThemeProvider>
      </HelmetProvider>,
    );

    const toggleButton = screen.getByRole("button", { name: /open navigation menu/i });
    fireEvent.click(toggleButton);

    const mobileNav = screen.getByRole("navigation", { name: /mobile navigation/i });
    expect(mobileNav).toBeDefined();
    expect(screen.getAllByText("Go to dashboard").length).toBeGreaterThan(0);
  });

  it("links Security and privacy in the mobile drawer without FCA wording", () => {
    render(
      <HelmetProvider>
        <ThemeProvider>
          <MemoryRouter>
            <Header />
          </MemoryRouter>
        </ThemeProvider>
      </HelmetProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    const drawer = screen.getByRole("navigation", { name: "Mobile navigation" });
    expect(
      within(drawer).getByRole("link", { name: "Security and privacy" }).getAttribute("href"),
    ).toBe("/security");
    expect(screen.queryByText("FCA AISP")).toBeNull();
  });

  it("on a cramped bar (a phone at large text) keeps only the logo, motion, theme and menu buttons", () => {
    render(
      <HelmetProvider>
        <ThemeProvider>
          <MemoryRouter>
            <Header />
          </MemoryRouter>
        </ThemeProvider>
      </HelmetProvider>,
    );
    // The TopBar is a container queried in rem, so a 200% root font size reaches it (phone sweep
    // 4: the invite button and menu ran to 461px on a 375px screen).
    expect(document.querySelector("header")?.className).toContain("cq-n_top-bar");
    const signIn = screen.getAllByRole("link", { name: /Sign in/ })[0];
    const auth = signIn?.closest("div")?.className ?? "";
    expect(auth).toContain("[@container_top-bar_(max-width:_17rem)]:d_none");
    // Sign in stays reachable in the menu.
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    const drawer = htmlElement(document.getElementById("mobile-nav-drawer"));
    expect(within(drawer).getByRole("link", { name: "Sign in" })).toBeDefined();
  });

  it("below 1024px shows the menu button and no inline links, and one theme button", () => {
    render(
      <HelmetProvider>
        <ThemeProvider>
          <MemoryRouter>
            <Header />
          </MemoryRouter>
        </ThemeProvider>
      </HelmetProvider>,
    );
    const primary = screen.getByRole("navigation", { name: "Primary" });
    // P72: one switch at navWide (1024px). Below it the bar hides its inline nav and shows the
    // menu button; from it the reverse, so the navigation never appears twice. TopBar's
    // linksFrom="wide" hides the nav itself below navWide.
    expect(primary.className).toContain("navInline:d_none");
    expect(primary.className).toContain("navWide:d_block");
    expect(within(primary).getByRole("link", { name: /^Pricing$/ })).toBeDefined();
    expect(screen.getAllByRole("link", { name: /Sign in/ })[0]?.parentElement?.className).toContain(
      "navWide:d_inline-flex",
    );
    expect(screen.getByRole("button", { name: /open navigation menu/i }).className).toContain(
      "navWide:d_none",
    );
    expect(screen.getByRole("button", { name: /^Colour theme: / })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    const drawer = screen.getByRole("dialog");
    expect(within(drawer).getByRole("link", { name: /Connect AI/ })).toBeDefined();
    expect(within(drawer).getByRole("link", { name: /Sign in/ })).toBeDefined();
    const menuNav = within(drawer).getByRole("navigation", { name: /mobile navigation/i });
    const menuLinks = within(menuNav);
    expect(menuLinks.getAllByRole("link")[0]?.textContent).toBe("Sign in");
    // The theme switch lives in the top bar at every width, so the drawer leaves it out.
    expect(within(drawer).queryByRole("group", { name: "Colour theme" })).toBeNull();
    // So does "Reduce motion": it fits in the bar down to 320px (measured), so it is never in the
    // menu and never hidden at any width ("In the navbar if it fits, and in the menu otherwise").
    expect(within(drawer).queryByRole("button", { name: "Reduce motion" })).toBeNull();
    const reduce = document.querySelector("header [data-motion-toggle]");
    // Hidden at no width (a bare or breakpoint `d_none`); only the no-script page hides it, through
    // its `[html:not([data-theme])_&]:d_none` condition.
    const hiddenByWidth = /(^|\s)([a-zA-Z]+:)?d_none(\s|$)/;
    expect(reduce?.className).not.toMatch(hiddenByWidth);
    expect(reduce?.className).toContain("[html:not([data-theme])_&]:d_none");
    expect(reduce?.parentElement?.className ?? "").not.toMatch(hiddenByWidth);
  });
});

describe("Header whatever is open to everyone (rollout flags)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists every area with no tag, in both menus, while every area is closed (owner, 24 Dec 2026)", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", []);
    render(
      <HelmetProvider>
        <ThemeProvider>
          <MemoryRouter>
            <Header />
          </MemoryRouter>
        </ThemeProvider>
      </HelmetProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Features" }));
    expect(screen.getAllByRole("link", { name: /^Accounts/ }).length).toBeGreaterThan(0);
    // Only the mobile app, which is not in the stores yet.
    expect(
      screen
        .getAllByRole("link", { name: /coming soon/i })
        .map((link) => link.getAttribute("href")),
    ).toEqual(["/mobile-app"]);
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    const drawer = screen.getByRole("navigation", { name: "Mobile navigation" });
    for (const name of [
      "Accounts",
      "Budget",
      "Income",
      "Savings and retirement",
      "Debt and borrowing",
      "Connect AI",
    ]) {
      expect(within(drawer).getByRole("link", { name })).toBeDefined();
    }
    expect(within(drawer).queryAllByText("Coming soon")).toHaveLength(0);
  });
});
