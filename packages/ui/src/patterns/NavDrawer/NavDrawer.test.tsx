import { fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";
import { APP_LOOK_CSS, appLookRule } from "../../testing/appLookRules";
import { NavDrawer } from "./NavDrawer";
import { navDrawerBackdrop, navDrawerLink, navDrawerPanel } from "./NavDrawer.styles";

const renderDrawer = (isOpen = true) => {
  const onClose = vi.fn();
  render(
    <>
      <button type="button">Opener</button>
      <NavDrawer
        footer={<button type="button">Footer action</button>}
        isOpen={isOpen}
        onClose={onClose}
      >
        <a className={navDrawerLink()} href="/one">
          One
        </a>
      </NavDrawer>
    </>,
  );
  return onClose;
};

/** The selector with its `:where()` unwrapped, which the DOM can match in jsdom. */
const unwrap = (selector: string) => selector.replace(/:where\((.*?)\)( |\+)/, "$1$2");

describe("NavDrawer", () => {
  it("slides out the way it came, and its scrim fades with it", () => {
    const panel = navDrawerPanel.raw()._motionSafe;
    expect(panel?.animationName).toBe("sheetInRight");
    expect(panel?._closed?.animationName).toBe("sheetOutRight");
    const scrim = navDrawerBackdrop.raw()._motionSafe;
    expect(scrim?._closed?.animationName).toBe("fadeOut");
    expect(scrim?._closed?.animationDuration).toBe(panel?._closed?.animationDuration);
  });

  it("comes from the left and goes back there, where its menu button is on the left", () => {
    const panel = navDrawerPanel.raw({ side: "left" });
    expect(panel.left).toBe(0);
    expect(panel.right).toBeUndefined();
    expect(panel._motionSafe?.animationName).toBe("sheetInLeft");
    expect(panel._motionSafe?._closed?.animationName).toBe("sheetOutLeft");
  });

  it("moves focus to the close button when it opens after the page has loaded", () => {
    const { rerender } = render(
      <NavDrawer isOpen={false} onClose={vi.fn()}>
        <a href="/one">One</a>
      </NavDrawer>,
    );
    rerender(
      <NavDrawer isOpen onClose={vi.fn()}>
        <a href="/one">One</a>
      </NavDrawer>,
    );
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Close navigation menu" }),
    );
  });

  it("renders nothing while closed", () => {
    renderDrawer(false);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("is a modal dialog that focuses the close button on open", () => {
    renderDrawer();
    const dialog = screen.getByRole("dialog", { name: "Mobile Navigation Drawer" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Close navigation menu" }),
    );
  });

  it("closes from the close button, the backdrop and Escape", () => {
    const onClose = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: "Close navigation menu" }));
    fireEvent.click(screen.getByTestId("mobile-drawer-backdrop"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("wraps Tab from the last control to the first and Shift+Tab back", () => {
    renderDrawer();
    const close = screen.getByRole("button", { name: "Close navigation menu" });
    const last = screen.getByRole("button", { name: "Footer action" });
    last.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it("returns focus to the opener when closed", () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <>
        <button type="button">Opener</button>
        <NavDrawer isOpen={false} onClose={onClose}>
          <span />
        </NavDrawer>
      </>,
    );
    const opener = screen.getByRole("button", { name: "Opener" });
    opener.focus();
    rerender(
      <>
        <button type="button">Opener</button>
        <NavDrawer isOpen onClose={onClose}>
          <span />
        </NavDrawer>
      </>,
    );
    rerender(
      <>
        <button type="button">Opener</button>
        <NavDrawer isOpen={false} onClose={onClose}>
          <span />
        </NavDrawer>
      </>,
    );
    expect(document.activeElement).toBe(opener);
  });
  it("keeps focus where it is when the parent re-renders with a new onClose", () => {
    const { rerender } = render(
      <NavDrawer footer={<button type="button">Footer action</button>} isOpen onClose={() => {}}>
        <span />
      </NavDrawer>,
    );
    const action = screen.getByRole("button", { name: "Footer action" });
    action.focus();
    rerender(
      <NavDrawer footer={<button type="button">Footer action</button>} isOpen onClose={() => {}}>
        <span />
      </NavDrawer>,
    );
    expect(document.activeElement).toBe(action);
  });

  it("locks page scroll while open and releases it on close (P11, P70)", () => {
    const { rerender } = render(
      <NavDrawer isOpen onClose={vi.fn()}>
        <span />
      </NavDrawer>,
    );
    // Radix's remove-scroll (the Dialog primitive's lock) marks the body while it holds the page.
    expect(document.body.hasAttribute("data-scroll-locked")).toBe(true);
    rerender(
      <NavDrawer isOpen={false} onClose={vi.fn()}>
        <span />
      </NavDrawer>,
    );
    expect(document.body.hasAttribute("data-scroll-locked")).toBe(false);
  });

  it("returns focus without scrolling the page to the opener (P12)", () => {
    const onClose = vi.fn();
    const tree = (isOpen: boolean) => (
      <>
        <button type="button">Opener</button>
        <NavDrawer isOpen={isOpen} onClose={onClose}>
          <span />
        </NavDrawer>
      </>
    );
    const { rerender } = render(tree(false));
    const opener = screen.getByRole("button", { name: "Opener" });
    opener.focus();
    const focusSpy = vi.spyOn(opener, "focus");
    rerender(tree(true));
    rerender(tree(false));
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
  });
});

describe("NavDrawer keyboard and mounting", () => {
  it("renders into document.body, outside the component's own container", () => {
    const { container } = render(
      <NavDrawer isOpen onClose={vi.fn()}>
        <span />
      </NavDrawer>,
    );
    const layer = screen.getByTestId("mobile-drawer-layer");
    expect(container.contains(layer)).toBe(false);
    expect(layer.parentElement).toBe(document.body);
  });

  it("does not call onClose on Escape while closed", () => {
    const onClose = renderDrawer(false);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("stops listening for Escape once closed, and starts when opened later", () => {
    const onClose = vi.fn();
    const tree = (isOpen: boolean) => (
      <NavDrawer isOpen={isOpen} onClose={onClose}>
        <span />
      </NavDrawer>
    );
    const { rerender } = render(tree(false));
    rerender(tree(true));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    rerender(tree(false));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("leaves other keys alone on the last control", () => {
    renderDrawer();
    const last = screen.getByRole("button", { name: "Footer action" });
    last.focus();
    expect(fireEvent.keyDown(document, { key: "ArrowDown" })).toBe(true);
    expect(document.activeElement).toBe(last);
  });

  it("does not wrap Tab or Shift+Tab from a control in the middle", () => {
    renderDrawer();
    const middle = screen.getByRole("link", { name: "One" });
    middle.focus();
    expect(fireEvent.keyDown(document, { key: "Tab" })).toBe(true);
    expect(document.activeElement).toBe(middle);
    expect(fireEvent.keyDown(document, { key: "Tab", shiftKey: true })).toBe(true);
    expect(document.activeElement).toBe(middle);
  });

  it("brings focus that escaped the drawer back in, to the first or the last control", () => {
    renderDrawer();
    const close = screen.getByRole("button", { name: "Close navigation menu" });
    const last = screen.getByRole("button", { name: "Footer action" });
    const outside = screen.getByRole("button", { name: "Opener" });
    outside.focus();
    expect(fireEvent.keyDown(document, { key: "Tab" })).toBe(false);
    expect(document.activeElement).toBe(close);
    outside.focus();
    expect(fireEvent.keyDown(document, { key: "Tab", shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(last);
  });

  it("shows the logo it is given", () => {
    render(
      <NavDrawer isOpen logo={<span>Flump logo</span>} onClose={vi.fn()}>
        <span />
      </NavDrawer>,
    );
    expect(screen.getByText("Flump logo")).toBeDefined();
  });

  // The panel, the close button and the footer as app-look.css finds them (the drawer carries no
  // data attribute of its own: the marketing site's zero-budget pages have no room for one).
  const PANEL = ':where([data-look="app"] #mobile-drawer-backdrop) + div[role="dialog"]';
  const CLOSE =
    ':where([data-look="app"] #mobile-drawer-backdrop + [role="dialog"] > div:first-child > div:first-child) > button:last-child';
  const FOOTER =
    ':where([data-look="app"] #mobile-drawer-backdrop + [role="dialog"]) > div:nth-child(2)';

  it("finds the panel, the close button and the footer by the drawer's own structure", () => {
    document.body.dataset.look = "app";
    try {
      renderDrawer();
      expect(document.querySelectorAll(unwrap(PANEL))).toEqual(
        document.querySelectorAll('[data-testid="mobile-nav-drawer"]'),
      );
      expect([...document.querySelectorAll(unwrap(CLOSE))]).toEqual([
        screen.getByRole("button", { name: "Close navigation menu" }),
      ]);
      expect([...document.querySelectorAll(unwrap(FOOTER))]).toEqual([
        screen.getByRole("button", { name: "Footer action" }).parentElement,
      ]);
    } finally {
      delete document.body.dataset.look;
    }
  });

  it("draws the panel in the card material with 14px sides in the web app only, plain in forced colours", () => {
    renderDrawer();
    // Rounded inner corners, the card's grain and sheen, scoped to the web app's look (G11).
    expect(appLookRule(`${PANEL} {`)).toEqual({
      "padding-left": "14px",
      "padding-right": "max(14px, env(safe-area-inset-right))",
      "border-top-left-radius": "var(--radii-tray)",
      "border-bottom-left-radius": "var(--radii-tray)",
      "background-image": "var(--grain-standard, none), var(--gradients-sheen)",
    });
    expect(appLookRule(`${PANEL},`, "@media (forced-colors: active)")).toEqual({
      "background-image": "none",
    });
    expect(appLookRule(`${PANEL},`, "@media print")).toEqual({ "background-image": "none" });
    // The marketing site keeps the recipe's 16px sides.
    const panel = screen.getByTestId("mobile-nav-drawer").className.split(" ");
    expect(panel).toContain("p_20px_16px");
    // The rows' pill and hover are the web app's own recipes, not the shared stylesheet's.
    expect(APP_LOOK_CSS).not.toContain('[role="dialog"]) :is(a, button)');
  });

  it("tints the close button and draws the footer rule at full strength in the web app only", () => {
    renderDrawer();
    expect(appLookRule(`${CLOSE} {`)).toEqual({
      "border-color": "var(--colors-primary-border)",
      "background-color": "var(--colors-primary-subtle)",
      color: "var(--colors-primary)",
    });
    // The hover edge on a device that hovers only, so it never sticks after a tap.
    expect(appLookRule(`${CLOSE}:hover {`, "@media (hover: hover)")).toEqual({
      "border-color": "var(--colors-primary)",
    });
    expect(APP_LOOK_CSS.split(`${CLOSE}:hover {`)).toHaveLength(2);
    expect(APP_LOOK_CSS).toContain(`@media (hover: hover) { ${CLOSE}:hover {`);
    expect(appLookRule(`${FOOTER} {`)).toEqual({
      "padding-top": "12px",
      "border-top-color": "var(--colors-border)",
    });
    // The shared recipe keeps the 44px target and the marketing site's quiet look.
    const close = screen
      .getByRole("button", { name: "Close navigation menu" })
      .className.split(" ");
    expect(close).toContain("w_44px");
    expect(close).toContain("h_44px");
    expect(close).toContain("bd-c_border.subtle");
    const footer = screen
      .getByRole("button", { name: "Footer action" })
      .parentElement?.className.split(" ");
    expect(footer).toContain("bd-t-c_border.subtle");
    expect(footer).toContain("pt_4");
  });
});

const emptyDrawer = (isOpen: boolean) => (
  <NavDrawer isOpen={isOpen} onClose={vi.fn()}>
    <span />
  </NavDrawer>
);

describe("NavDrawer, before and after the browser", () => {
  it("renders on the server without a portal, and draws nothing while closed", () => {
    const html = renderToString(emptyDrawer(false));
    expect(html).not.toContain("dialog");
  });

  it("closes without an error when nothing had the focus as it opened", () => {
    const active = vi.spyOn(document, "activeElement", "get").mockReturnValue(null);
    try {
      const { rerender } = render(emptyDrawer(true));
      expect(() => rerender(emptyDrawer(false))).not.toThrow();
      expect(screen.queryByRole("dialog")).toBeNull();
    } finally {
      active.mockRestore();
    }
  });
});
