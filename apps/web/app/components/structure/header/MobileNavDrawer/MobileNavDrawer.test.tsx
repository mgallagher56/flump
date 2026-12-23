import { fireEvent, screen } from "@testing-library/react";
import { vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import MobileNavDrawer from "./MobileNavDrawer";

const mockLocation = { pathname: "/", search: "" };
vi.mock("react-router", async () => {
  const actual: Record<string, unknown> = await vi.importActual("react-router");
  return {
    ...actual,
    useLocation: () => mockLocation,
    Link: ({ children, to, onClick, className, "aria-current": ariaCurrent }: any) => (
      <a aria-current={ariaCurrent} className={className} href={to} onClick={onClick}>
        {children}
      </a>
    ),
    Form: ({ children, action, method, className }: any) => (
      <form action={action} className={className} method={method}>
        {children}
      </form>
    ),
    NavLink: ({ children, to, onClick }: any) => (
      <a href={to} onClick={onClick}>
        {children}
      </a>
    ),
  };
});

vi.mock("~/components/navigation/UserLogin/UserLogin", () => ({
  default: () => <div>UserLogin</div>,
}));

vi.mock("~/components/navigation/renderHomeLogoLink", () => ({
  renderHomeLogoLink: () => <div>HomeLogo</div>,
}));

describe("<MobileNavDrawer />", () => {
  test("does not render when isOpen is false", () => {
    const { container } = customRender(<MobileNavDrawer isOpen={false} onClose={vi.fn()} />);
    expect(container.querySelector("[data-testid='mobile-nav-drawer']")).toBeNull();
  });

  test("renders drawer and calls onClose when backdrop or close button is clicked", () => {
    const onClose = vi.fn();
    customRender(<MobileNavDrawer isOpen={true} onClose={onClose} />);

    expect(screen.getByTestId("mobile-nav-drawer")).not.toBeNull();
    const closeBtn = screen.getByLabelText("Close navigation menu");
    fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalledTimes(1);

    const backdrop = screen.getByTestId("mobile-drawer-backdrop");
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  test.each([
    { pathname: "/", current: "page" },
    { pathname: "/learn", current: null },
  ])("Home is marked on Home only ($pathname)", ({ pathname, current }) => {
    mockLocation.pathname = pathname;
    customRender(<MobileNavDrawer isOpen={true} onClose={vi.fn()} />);
    const home = document.querySelector('a[href="/"]');
    expect(home?.getAttribute("aria-current")).toBe(current);
    mockLocation.pathname = "/";
  });
});

describe("<MobileNavDrawer /> keyboard", () => {
  test("Escape closes the drawer and the close button receives focus", () => {
    const onClose = vi.fn();
    customRender(<MobileNavDrawer isOpen={true} onClose={onClose} />);
    expect(document.activeElement).toBe(screen.getByLabelText("Close navigation menu"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("the footer keeps the sign-in links", () => {
    customRender(<MobileNavDrawer isOpen={true} onClose={vi.fn()} />);
    expect(screen.getByText("UserLogin")).toBeDefined();
    expect(screen.queryByRole("button", { name: "logOut" })).toBeNull();
  });
});

describe("<MobileNavDrawer /> modal behaviour", () => {
  test("is exposed as a modal dialog", () => {
    customRender(<MobileNavDrawer isOpen={true} onClose={vi.fn()} />);
    const dialog = screen.getByRole("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
  });

  test("Tab wraps from the last to the first control and Shift+Tab the other way", () => {
    customRender(<MobileNavDrawer isOpen={true} onClose={vi.fn()} />);
    const dialog = screen.getByRole("dialog");
    const focusable = Array.from(
      dialog.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"),
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    last.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  test("returns focus to the opener when closed", () => {
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();
    const { rerender } = customRender(<MobileNavDrawer isOpen={true} onClose={vi.fn()} />);
    expect(document.activeElement).not.toBe(opener);
    rerender(<MobileNavDrawer isOpen={false} onClose={vi.fn()} />);
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});

describe("<MobileNavDrawer /> rows", () => {
  test("lists Home, Calculators and Money guides, and no app pages", () => {
    customRender(<MobileNavDrawer isOpen={true} onClose={vi.fn()} />);
    expect(screen.getByRole("link", { name: /home/i }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("link", { name: /calculators/i }).getAttribute("href")).toBe("/tools");
    expect(screen.getByRole("link", { name: /guides/i }).getAttribute("href")).toBe("/learn");
    expect(screen.queryByRole("link", { name: /debt/i })).toBeNull();
    expect(screen.queryByTestId("nav-disabled-debt")).toBeNull();
  });
});
