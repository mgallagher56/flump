import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import mockUser from "__mocks__/user";
import type { ReactNode } from "react";

import { afterEach, beforeEach, vi } from "vite-plus/test";
import { AppBottomBar } from "~/components/navigation/AppBottomBar/AppBottomBar";
import { AreaPages } from "~/components/navigation/AreaPages/AreaPages";
import { renderHomeLogoLink } from "~/components/navigation/renderHomeLogoLink";
import { ResponsiveProvider } from "~/context/ResponsiveContext";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { resetRememberedRootUser } from "~/hooks/useRootUser";
import { BusinessSpaceContext } from "~/hooks/useSpaces";
import customRender from "~/testUtils/customRender";
import type { RolloutFeatures } from "~/utils/rollout";

import Header from "./Header";
// The header loads its menus after first paint; here they are ready before the first test.
import "./MobileNavDrawer/MobileNavDrawer";
import "~/components/navigation/AllFeatures/AllFeatures";

const mocks = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
  pathname: "/",
}));

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useRouteLoaderData: mocks.mockUseLoaderData,
    // No data router here: saved writes reload through an inert stub (audit slice 8).
    useRevalidator: () => ({ revalidate: vi.fn(), state: "idle" }),
    useNavigate: () => vi.fn(),
    useLocation: () => ({ pathname: mocks.pathname }),
    Link: ({ children, to }: any) => <a href={to}>{children}</a>,
    NavLink: ({ children, to }: { children?: ReactNode; to: string }) => (
      <a href={to}>{children}</a>
    ),
    // The drawer's sign-out form; a plain form outside a data router.
    Form: ({ children, action, method }: any) => (
      <form action={action} method={method}>
        {children}
      </form>
    ),
  };
});

vi.mock("app/components/ColorModeSwitch", () => ({
  default: () => <div>ColorModeSwitch</div>,
}));

vi.mock("app/components/navigation/AvatarMenu/AvatarMenu", () => ({
  default: () => <div>AvatarMenu</div>,
}));

vi.mock("app/components/navigation/UserLogin/UserLogin", () => ({
  default: () => <div>UserLogin</div>,
}));

vi.mock("app/components/navigation/NavMenu/NavMenu", () => ({
  default: ({ routes }) => routes.map(({ key }) => <div key={key}>{key}</div>),
}));

vi.mock("app/components/navigation/renderHomeLogoLink", () => ({
  renderHomeLogoLink: vi.fn(() => <div>HomeLogo</div>),
  renderHomeLogoPlusLink: vi.fn(() => <div>HomeLogoPlus</div>),
}));

const renderPhoneChrome = () =>
  customRender(
    <ResponsiveProvider initialIsMobile>
      <Header />
      <AppBottomBar user={mockUser} />
    </ResponsiveProvider>,
  );

const renderWith = (features: RolloutFeatures) =>
  customRender(
    <RolloutFeaturesContext.Provider value={features}>
      <ResponsiveProvider initialIsMobile>
        <Header />
      </ResponsiveProvider>
    </RolloutFeaturesContext.Provider>,
  );

describe("<Header />", () => {
  // The header remembers the last signed-in user in the browser (P17); each test starts fresh.
  beforeEach(() => {
    resetRememberedRootUser();
    mocks.pathname = "/";
  });
  test("renders as expected by default", () => {
    mocks.mockUseLoaderData.mockReturnValue({ user: undefined });
    const { baseElement } = customRender(<Header />);
    expect(baseElement).toMatchSnapshot();
  });
  test("renders without ColorModeSwitch", () => {
    mocks.mockUseLoaderData.mockReturnValue({ user: undefined });
    const { baseElement } = customRender(<Header />);
    expect(baseElement).toMatchSnapshot();
  });

  test("renders correctly when user logged in", () => {
    mocks.mockUseLoaderData.mockReturnValue({ user: mockUser });
    const { baseElement } = customRender(<Header />);
    expect(baseElement).toMatchSnapshot();
  });

  test("somebody on Flump Plus has the tag by the logo, and nobody else", () => {
    mocks.mockUseLoaderData.mockReturnValue({ user: mockUser, userProfile: { plusLook: true } });
    const { unmount } = customRender(<Header />);
    expect(screen.getByTestId("plus-tag").textContent).toBe("Plus");
    unmount();
    mocks.mockUseLoaderData.mockReturnValue({ user: mockUser, userProfile: { plusLook: false } });
    customRender(<Header />);
    expect(screen.queryByTestId("plus-tag")).toBeNull();
  });

  test("primary nav is labelled", () => {
    mocks.mockUseLoaderData.mockReturnValue({ user: undefined });
    customRender(<Header />);
    expect(screen.getByRole("navigation", { name: "Primary" })).not.toBeNull();
  });

  test("applies sticky navigation styles", () => {
    mocks.mockUseLoaderData.mockReturnValue({ user: undefined });
    const { container } = customRender(<Header />);
    const header = container.querySelector("header");
    expect(container.querySelector("nav")).not.toBeNull();
    expect(header?.className).toContain("pos_sticky");
    expect(header?.className).toContain("top_0");
  });

  test("signed-in header lists the primary destinations as links", () => {
    mocks.mockUseLoaderData.mockReturnValue({ user: mockUser });
    customRender(<Header />);
    const nav = screen.getByRole("navigation", { name: "Primary" });
    const hrefs = Array.from(nav.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/app/budget");
    // Accounts is not a menu area (owner, 12 Dec 2026): the top bar links it beside the account
    // menu instead.
    expect(hrefs).not.toContain("/app/accounts");
    expect(screen.getByRole("link", { name: "accounts" }).getAttribute("href")).toBe(
      "/app/accounts",
    );
  });

  test("signed out, the top bar has no Accounts link", () => {
    mocks.mockUseLoaderData.mockReturnValue({ user: undefined });
    customRender(<Header />);
    expect(screen.queryByRole("link", { name: "accounts" })).toBeNull();
  });

  test("signed-in header shows Work log and invoicing only with the invoicing switch on", () => {
    // Switch off: Pay has one page left, so there is no row of pages under the bar.
    mocks.pathname = "/app/take-home";
    mocks.mockUseLoaderData.mockReturnValue({
      user: mockUser,
      userProfile: { employmentType: "self-employed" },
    });
    const { unmount } = customRender(
      <>
        <Header />
        <AreaPages />
      </>,
    );
    let nav = screen.getByRole("navigation", { name: "Primary" });
    // This harness shows nav labels as their keys: "taxAndPay" is Pay.
    expect(within(nav).getByRole("link", { name: "taxAndPay" }).getAttribute("href")).toBe(
      "/app/take-home",
    );
    expect(screen.queryByRole("navigation", { name: "taxAndPay pages" })).toBeNull();
    unmount();

    // Switch on: the row of Pay's pages holds Work log and invoicing.
    resetRememberedRootUser();
    mocks.mockUseLoaderData.mockReturnValue({
      user: mockUser,
      userProfile: {
        employmentType: "employed",
        enabledPages: ["accounts", "budget", "invoicing"],
      },
    });
    const selfEmployed = customRender(
      <>
        <Header />
        <AreaPages />
      </>,
    );
    nav = screen.getByRole("navigation", { name: "taxAndPay pages" });
    let hrefs = Array.from(nav.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/app/take-home");
    expect(hrefs).toContain("/app/invoicing");
    selfEmployed.unmount();

    // Self Assessment on without the switch no longer brings Work log (owner, 16 Dec 2026).
    resetRememberedRootUser();
    mocks.mockUseLoaderData.mockReturnValue({
      user: mockUser,
      userProfile: { employmentType: "self-employed", enabledPages: ["accounts", "budget", "tax"] },
    });
    customRender(
      <>
        <Header />
        <AreaPages />
      </>,
    );
    nav = screen.getByRole("navigation", { name: "taxAndPay pages" });
    hrefs = Array.from(nav.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/app/self-assessment");
    expect(hrefs).not.toContain("/app/invoicing");
  });

  test("links the pages of a business that is switched off, on those pages only", () => {
    mocks.mockUseLoaderData.mockReturnValue({
      user: mockUser,
      userProfile: { enabledPages: ["budget"] },
    });
    const show = (pathname: string, businessName: string | null) => {
      mocks.pathname = pathname;
      const { unmount } = customRender(
        <BusinessSpaceContext.Provider value={{ canSwitch: false, businessName }}>
          <AreaPages />
        </BusinessSpaceContext.Provider>,
      );
      const row = screen.queryByRole("navigation", { name: "business pages" });
      const hrefs = row && Array.from(row.querySelectorAll("a")).map((a) => a.getAttribute("href"));
      unmount();
      return hrefs;
    };
    expect(show("/app/business/costs", "Acme Ltd")).toEqual([
      "/app/business",
      "/app/business/costs",
      "/app/business/payments",
      "/app/business/money-in",
      "/app/business/dates",
      "/app/business/people",
    ]);
    expect(show("/app/business", null)).toBeNull();
    expect(show("/app/budget", "Acme Ltd")).toBeNull();
  });

  test("the top bar links each area and opens no menu; the area's row marks the page in view", () => {
    mocks.pathname = "/app/pension";
    mocks.mockUseLoaderData.mockReturnValue({
      user: mockUser,
      userProfile: { enabledPages: ["budget", "savings", "pension"] },
    });
    customRender(
      <>
        <Header />
        <AreaPages />
      </>,
    );
    const bar = screen.getByRole("navigation", { name: "Primary" });
    expect(within(bar).queryAllByRole("button")).toEqual([]);
    expect(within(bar).getByRole("link", { name: "savingsAndPension" }).getAttribute("href")).toBe(
      "/app/savings",
    );
    const row = screen.getByRole("navigation", { name: "savingsAndPension pages" });
    expect(Array.from(row.querySelectorAll("a")).map((a) => a.getAttribute("href"))).toEqual([
      "/app/savings",
      "/app/pension",
      // Retirement shows whenever Pension does: they share a switch.
      "/app/retirement",
    ]);
  });

  test("signed in on Home, the logo link carries no current-page mark (P46)", () => {
    mocks.mockUseLoaderData.mockReturnValue({ user: mockUser });
    vi.mocked(renderHomeLogoLink).mockClear();
    customRender(<Header />);
    const props = vi.mocked(renderHomeLogoLink).mock.calls.map(([p]) => p);
    expect(props.length).toBeGreaterThan(0);
    for (const p of props) {
      expect(p).not.toHaveProperty("aria-current");
    }
  });

  test("renders signed out when the root loader data is missing (root error boundary)", () => {
    mocks.mockUseLoaderData.mockReturnValue(undefined);
    customRender(<Header />);
    expect(screen.getByRole("navigation", { name: "Primary" })).not.toBeNull();
    expect(screen.getByText("UserLogin")).not.toBeNull();
  });

  test("signed-out visitors open the drawer from the menu button", async () => {
    mocks.mockUseLoaderData.mockReturnValue({ user: undefined });
    customRender(<Header isMobile variant="mobile" />);
    const toggleBtn = screen.getByLabelText("Open navigation menu");
    expect(toggleBtn).not.toBeNull();

    fireEvent.click(toggleBtn);
    expect(await screen.findByTestId("mobile-nav-drawer")).not.toBeNull();

    const closeBtn = screen.getByLabelText("Close navigation menu");
    fireEvent.click(closeBtn);
    expect(screen.queryByTestId("mobile-nav-drawer")).toBeNull();
  });

  describe("at 375 (below the nav breakpoint), signed in", () => {
    test("the top bar keeps its menu button beside the bottom bar (owner ruling)", () => {
      mocks.mockUseLoaderData.mockReturnValue({ user: mockUser });
      renderPhoneChrome();
      expect(screen.getByRole("button", { name: "Open navigation menu" })).not.toBeNull();
      const bar = screen.getByRole("navigation", { name: "Main navigation" });
      const buttons = within(bar).getAllByRole("button");
      expect(buttons).toHaveLength(1);
      expect(buttons[0].getAttribute("aria-label")).toBe("More pages");
    });

    test("the menu button opens every page and focus returns to it on close", async () => {
      mocks.mockUseLoaderData.mockReturnValue({ user: mockUser });
      renderPhoneChrome();
      const menu = screen.getByRole("button", { name: "Open navigation menu" });
      menu.focus();
      fireEvent.click(menu);
      expect(await screen.findByTestId("all-features")).not.toBeNull();
      expect(menu.getAttribute("aria-expanded")).toBe("true");
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(screen.queryByTestId("all-features")).toBeNull();
      await waitFor(() => expect(document.activeElement).toBe(menu));
    });

    test("the top bar carries the one-button theme switch", () => {
      mocks.mockUseLoaderData.mockReturnValue({ user: mockUser });
      renderPhoneChrome();
      expect(screen.getByTestId("theme-toggle-compact").tagName).toBe("BUTTON");
      expect(screen.getByRole("button", { name: /^Colour theme: / })).not.toBeNull();
    });

    test("the bottom bar's last item, More, opens and closes the same grid", async () => {
      mocks.mockUseLoaderData.mockReturnValue({ user: mockUser });
      renderPhoneChrome();
      const bar = screen.getByRole("navigation", { name: "Main navigation" });
      const items = within(bar).getAllByRole("listitem");
      const more = within(items.at(-1)).getByRole("button", { name: "More pages" });
      expect(more.getAttribute("aria-expanded")).toBe("false");

      fireEvent.click(more);
      expect(await screen.findByTestId("all-features")).not.toBeNull();
      expect(more.getAttribute("aria-expanded")).toBe("true");
      expect(more.getAttribute("aria-controls")).toBe("all-features");

      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(screen.queryByTestId("all-features")).toBeNull();
    });
  });

  describe("search", () => {
    test.each([
      ["on", ["helpCentre"], 1],
      ["off", ["budget"], 0],
      ["not known", null, 0],
    ] as const)("with its switch %s", async (_state, features, count) => {
      mocks.mockUseLoaderData.mockReturnValue({ user: mockUser });
      renderWith(features);
      expect(screen.queryAllByRole("button", { name: "search" })).toHaveLength(count);
      fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
      const grid = within(await screen.findByTestId("all-features"));
      expect(grid.queryAllByRole("button", { name: "search" })).toHaveLength(count);
    });

    test("is not there for anyone signed out", () => {
      mocks.mockUseLoaderData.mockReturnValue({ user: undefined });
      renderWith(["helpCentre"]);
      expect(screen.queryByRole("button", { name: "search" })).toBeNull();
    });
  });

  describe("Pause motion (spec 5.4, R5)", () => {
    afterEach(() => vi.unstubAllGlobals());

    test.each(["/", "/app/accounts", "/app/debt", "/app/forecast", "/app/profile"])(
      "on %s, where the page header's orbs move, comes first in the top bar's actions",
      (path) => {
        mocks.pathname = path;
        mocks.mockUseLoaderData.mockReturnValue({ user: mockUser });
        customRender(<Header />);
        const pause = screen.getByRole("button", { name: "Pause motion" });
        expect(pause.getAttribute("aria-pressed")).toBe("false");
        const theme = screen.getByTestId("theme-toggle-compact");
        // Before the theme switch, the first of the actions.
        expect(
          pause.compareDocumentPosition(theme) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        expect(pause.parentElement?.firstElementChild).toBe(pause);
      },
    );

    test.each(["/app/onboarding"])("on %s, where no orb moves, is absent", (path) => {
      mocks.pathname = path;
      mocks.mockUseLoaderData.mockReturnValue({ user: mockUser });
      customRender(<Header />);
      expect(screen.queryByRole("button", { name: "Pause motion" })).toBeNull();
    });

    test("is absent when the device already asks for reduced motion", () => {
      vi.stubGlobal("matchMedia", (query: string) => ({
        matches: query === "(prefers-reduced-motion: reduce)",
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }));
      mocks.pathname = "/app/accounts";
      mocks.mockUseLoaderData.mockReturnValue({ user: mockUser });
      customRender(<Header />);
      expect(screen.queryByRole("button", { name: "Pause motion" })).toBeNull();
    });
  });
});
