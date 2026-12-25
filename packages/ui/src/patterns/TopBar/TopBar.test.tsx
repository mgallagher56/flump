import { materialGradients } from "@flump/tokens";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { domAs } from "../../testing";
import { appLookRule } from "../../testing/appLookRules";
import { sampleNavItems } from "../AppShell/AppShell.fixtures";
import { HOVER_CLOSE_DELAY_MS, TopBar } from "./TopBar";
import {
  topBarActions,
  topBarBadge,
  topBarChevron,
  topBarFlyoutDivided,
  topBarInner,
  topBarLink,
  topBarOptionalAction,
  topBarRoot,
} from "./TopBar.styles";

describe("TopBar", () => {
  it("renders items as links and marks the active one with aria-current", () => {
    render(<TopBar activeKey="home" items={sampleNavItems} />);
    const nav = screen.getByRole("navigation", { name: "Primary" });
    expect(nav).toBeDefined();
    expect(screen.getByRole("link", { name: "Home" }).getAttribute("aria-current")).toBe("page");
    expect(
      screen.getByRole("link", { name: /Debt and borrowing/ }).getAttribute("aria-current"),
    ).toBeNull();
  });

  it("uses the renderLink slot", () => {
    const renderLink = vi.fn((item, className, children) => (
      <a className={className} data-testid={`link-${item.key}`} href={item.href}>
        {children}
      </a>
    ));
    render(<TopBar items={sampleNavItems} renderLink={renderLink} />);
    expect(screen.getByTestId("link-home")).toBeDefined();
  });

  it("opens and closes a group flyout with the keyboard and sets aria-expanded", () => {
    render(<TopBar activeKey="pension" items={sampleNavItems} />);
    const trigger = screen.getByRole("button", { name: "Plan" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.getAttribute("aria-current")).toBe("page");
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("link", { name: /Pension/ }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByText("See where your money could be in future")).toBeDefined();
    fireEvent.keyDown(screen.getByRole("link", { name: /Pension/ }), { key: "Escape" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
  });

  it("sets apart only the flyout links marked dividerBefore", () => {
    const items = sampleNavItems.map((item) =>
      item.key === "plan"
        ? {
            ...item,
            children: (item.children ?? []).map((child, i) =>
              i === 1 ? { ...child, dividerBefore: true } : child,
            ),
          }
        : item,
    );
    render(<TopBar items={items} />);
    fireEvent.click(screen.getByRole("button", { name: "Plan" }));
    const divided = topBarFlyoutDivided().split(" ")[0] ?? "";
    const links = (items.find((item) => item.key === "plan")?.children ?? []).map((child) =>
      screen.getByRole("link", { name: new RegExp(`^${child.label}`) }).classList.contains(divided),
    );
    expect(links.slice(0, 2)).toEqual([false, true]);
    expect(links.filter(Boolean)).toHaveLength(1);
  });

  it("caps a flyout to the screen below the sticky bar and lets it scroll (E42 PR 2, short tablets)", () => {
    render(<TopBar items={sampleNavItems} />);
    const trigger = screen.getByRole("button", { name: "Plan" });
    fireEvent.click(trigger);
    const panel = document.getElementById(trigger.getAttribute("aria-controls") ?? "");
    expect(panel?.className).toContain("max-h_calc(100dvh_-_5rem)");
    expect(panel?.className).toContain("ov-y_auto");
  });

  it("closes the flyout on outside pointer down", () => {
    render(<TopBar items={sampleNavItems} />);
    const trigger = screen.getByRole("button", { name: "Plan" });
    fireEvent.click(trigger);
    fireEvent.pointerDown(document.body);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("closes the flyout when a link inside it is clicked", () => {
    render(<TopBar items={sampleNavItems} />);
    const trigger = screen.getByRole("button", { name: "Plan" });
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(screen.getByRole("link", { name: /Pension/ }));
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("shows a menu button only when onMenuClick is supplied", () => {
    const onMenuClick = vi.fn();
    const { rerender } = render(<TopBar items={sampleNavItems} />);
    expect(screen.queryByRole("button", { name: "Open menu" })).toBeNull();
    rerender(<TopBar items={sampleNavItems} onMenuClick={onMenuClick} />);
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    expect(onMenuClick).toHaveBeenCalledOnce();
  });

  it("renders logo and action slots", () => {
    render(
      <TopBar
        actions={<button type="button">Theme</button>}
        items={[]}
        logo={<span>Flump</span>}
      />,
    );
    expect(screen.getByText("Flump")).toBeDefined();
    expect(screen.getByRole("button", { name: "Theme" })).toBeDefined();
  });

  it("closes the flyout on Escape pressed on the trigger", () => {
    render(<TopBar items={sampleNavItems} />);
    const trigger = screen.getByRole("button", { name: "Plan" });
    fireEvent.click(trigger);
    fireEvent.keyDown(trigger, { key: "Escape" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("closes the flyout when focus leaves the group, but not when moving inside it", () => {
    render(<TopBar items={sampleNavItems} />);
    const trigger = screen.getByRole("button", { name: "Plan" });
    fireEvent.click(trigger);
    const inside = screen.getByRole("link", { name: /Forecast/ });
    fireEvent.blur(trigger, { relatedTarget: inside });
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    fireEvent.blur(inside, { relatedTarget: screen.getByRole("link", { name: "Home" }) });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });
  it("renders inline actions in a wrapper hidden below the nav breakpoint", () => {
    render(
      <TopBar
        actions={<button type="button">Account</button>}
        inlineActions={<button type="button">Theme</button>}
        items={sampleNavItems}
      />,
    );
    const theme = screen.getByRole("button", { name: "Theme" });
    expect(theme.parentElement?.className).toContain("navInline");
    expect(screen.getByRole("button", { name: "Account" })).toBeDefined();
  });

  it("puts the menu button last, on the right after the actions, on the side its drawer opens", () => {
    render(
      <TopBar
        actions={<button type="button">Account</button>}
        items={sampleNavItems}
        logo={<a href="/">Logo</a>}
        onMenuClick={() => {}}
      />,
    );
    const header = screen.getByRole("banner");
    const controls = Array.from(header.querySelectorAll("a, button"));
    expect(controls.at(-1)).toBe(screen.getByRole("button", { name: "Open menu" }));
    expect(controls[0]?.textContent).toBe("Logo");
  });

  it("puts the menu button first, before the logo, for a menu on the left", () => {
    render(
      <TopBar
        actions={<button type="button">Account</button>}
        items={sampleNavItems}
        logo={<a href="/">Logo</a>}
        menuSide="start"
        onMenuClick={() => {}}
      />,
    );
    const controls = [...screen.getByRole("banner").querySelectorAll("a, button")];
    expect(controls[0]).toBe(screen.getByRole("button", { name: "Open menu" }));
    expect(controls[1]?.textContent).toBe("Logo");
    expect(controls.at(-1)?.textContent).toBe("Account");
  });

  it("marks itself as the sticky header popovers keep clear of (P32)", () => {
    render(<TopBar items={sampleNavItems} />);
    expect(screen.getByRole("banner").hasAttribute("data-sticky-header")).toBe(true);
  });

  it("hides a wideOnly group below navWide, like a wideOnly link", () => {
    const items = sampleNavItems.map((item) =>
      item.children ? { ...item, wideOnly: true } : item,
    );
    render(<TopBar items={items} />);
    const group = items.find((item) => item.children);
    const button = screen.getByRole("button", { name: new RegExp(String(group?.label)) });
    expect(button.closest("li")?.className).toContain("navWide:d_list-item");
  });

  it("reports the menu state on the menu button", () => {
    render(
      <TopBar items={sampleNavItems} menuControls="drawer" menuExpanded onMenuClick={() => {}} />,
    );
    const button = screen.getByRole("button", { name: "Open menu" });
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(button.getAttribute("aria-controls")).toBe("drawer");
  });

  it("keeps wideOnly links out of the inline bar below navWide", () => {
    render(
      <TopBar
        items={[
          { key: "a", label: "Always", href: "/a" },
          { key: "b", label: "Wide only", href: "/b", wideOnly: true },
        ]}
      />,
    );
    const wideItem = screen.getByRole("link", { name: "Wide only" }).closest("li");
    const alwaysItem = screen.getByRole("link", { name: "Always" }).closest("li");
    expect(wideItem?.className).toContain("navWide:d_list-item");
    expect(wideItem?.className).toContain("d_none");
    expect(alwaysItem?.className).not.toContain("navWide:d_list-item");
  });

  it("shows the menu button up to navWide when menuBelow is wide, a 44px target", () => {
    const { rerender } = render(<TopBar items={sampleNavItems} onMenuClick={() => {}} />);
    const button = () => screen.getByRole("button", { name: "Open menu" });
    expect(button().className).toContain("navInline:d_none");
    expect(button().className).toContain("min-w_touch");
    rerender(<TopBar items={sampleNavItems} menuBelow="wide" onMenuClick={() => {}} />);
    expect(button().className).toContain("navWide:d_none");
    expect(button().className).not.toContain("navInline:d_none");
  });

  it("keeps the inline links hidden until navWide when linksFrom is wide (P72)", () => {
    const { rerender } = render(<TopBar items={sampleNavItems} />);
    const nav = () => screen.getByRole("navigation", { name: "Primary" });
    expect(nav().className).toContain("navInline:d_block");
    expect(nav().className).not.toContain("navWide:d_block");
    rerender(<TopBar items={sampleNavItems} linksFrom="wide" menuBelow="wide" />);
    expect(nav().className).toContain("navWide:d_block");
    expect(nav().className).toContain("navInline:d_none");
  });

  it("pads the notch sides and top, and keeps a 44px floor at large text (P15, P19)", () => {
    const { container } = render(<TopBar items={sampleNavItems} />);
    const root = domAs(container.firstElementChild, HTMLElement);
    expect(root.className).toContain("env(safe-area-inset-top)");
    expect(root.className).toContain("env(safe-area-inset-left)");
    expect(root.className).toContain("env(safe-area-inset-right)");
    const inner = domAs(root.firstElementChild, HTMLElement);
    // A px floor (44px), not 3.5rem, so the phone bar does not double in height at 200% text.
    expect(inner.className).toMatch(/(^|\s)min-h_touch(\s|$)/);
    expect(inner.className).not.toMatch(/(^|\s)min-h_14(\s|$)/);
  });

  it("is a rem container, so an optional action leaves a cramped bar at large text", () => {
    const { container } = render(<TopBar items={sampleNavItems} />);
    const root = domAs(container.firstElementChild, HTMLElement);
    expect(root.className).toContain("cq-t_inline-size");
    expect(root.className).toContain("cq-n_top-bar");
    // The side padding follows the root font size by a hair, so a text-size change resizes the
    // container and Chrome re-checks the query (phone sweep 4).
    expect(root.className).toContain("calc(0.0625rem_-_1px)");
    expect(topBarOptionalAction()).toContain("[@container_top-bar_(max-width:_17rem)]:d_none");
  });
});

const openPlan = () => {
  render(<TopBar activeKey="pension" items={sampleNavItems} />);
  const trigger = screen.getByRole("button", { name: "Plan" });
  fireEvent.click(trigger);
  return trigger;
};

// No empty badge pill either.
const hasBadge = (link: HTMLElement) =>
  Array.from(link.querySelectorAll("span")).some((s) => s.className === topBarBadge());

describe("TopBar flyout edges", () => {
  it("stays open on a pointer down inside the group", () => {
    const trigger = openPlan();
    fireEvent.pointerDown(screen.getByRole("link", { name: /Forecast/ }));
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
  });

  it("stays open on a click on the panel that is not a link", () => {
    const trigger = openPlan();
    const panel = document.getElementById(trigger.getAttribute("aria-controls") ?? "");
    if (!panel) {
      throw new Error("flyout panel missing");
    }
    fireEvent.click(panel);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
  });

  it("stays open when focus leaves to nowhere, such as another window", () => {
    const trigger = openPlan();
    fireEvent.blur(trigger, { relatedTarget: null });
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
  });

  it("keeps other keys inside the open flyout from closing it", () => {
    const trigger = openPlan();
    fireEvent.keyDown(screen.getByRole("link", { name: /Forecast/ }), { key: "ArrowDown" });
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
  });

  it("keeps Escape that closes the flyout from reaching outer handlers, and lets it through when closed", () => {
    const outer = vi.fn();
    render(
      // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- test harness listening for bubbling keys
      <div onKeyDown={outer}>
        <TopBar items={sampleNavItems} />
      </div>,
    );
    const trigger = screen.getByRole("button", { name: "Plan" });
    fireEvent.keyDown(trigger, { key: "Escape" });
    expect(outer).toHaveBeenCalledTimes(1);
    fireEvent.click(trigger);
    fireEvent.keyDown(trigger, { key: "Escape" });
    expect(outer).toHaveBeenCalledTimes(1);
  });

  it("marks only the current child as the current page", () => {
    openPlan();
    expect(screen.getByRole("link", { name: /Forecast/ }).getAttribute("aria-current")).toBeNull();
  });

  it("shows a flyout link's badge beside its label, inside the link", () => {
    const items = [
      {
        key: "plan",
        label: "Plan",
        href: "/savings",
        children: [
          { key: "savings", label: "Savings", href: "/savings", badge: "Coming soon" },
          { key: "pension", label: "Pension", href: "/pension" },
        ],
      },
    ];
    render(<TopBar items={items} />);
    fireEvent.click(screen.getByRole("button", { name: "Plan" }));
    expect(screen.getByRole("link", { name: "Savings Coming soon" })).toBeDefined();
    expect(hasBadge(screen.getByRole("link", { name: "Savings Coming soon" }))).toBe(true);
    expect(hasBadge(screen.getByRole("link", { name: "Pension" }))).toBe(false);
  });

  it("renders an item with an empty children list as a plain link", () => {
    render(<TopBar items={[{ key: "tools", label: "Tools", href: "/tools", children: [] }]} />);
    expect(screen.getByRole("link", { name: "Tools" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Tools" })).toBeNull();
  });

  it("shows a badge beside a link that has one, and nothing extra beside one that does not", () => {
    render(<TopBar items={sampleNavItems} />);
    expect(screen.getByRole("link", { name: /Debt and borrowing/ }).textContent).toBe(
      "Debt and borrowing2",
    );
    expect(screen.getByRole("link", { name: "Saving" }).textContent).toBe("Saving");
    expect(hasBadge(screen.getByRole("link", { name: "Saving" }))).toBe(false);
    expect(hasBadge(screen.getByRole("link", { name: /Debt and borrowing/ }))).toBe(true);
  });
});

describe("TopBar surface (app redesign 2.11)", () => {
  it("draws a card-coloured top light with no grain, keeping the blur", () => {
    const outer = topBarRoot.raw();
    // The marketing header keeps its plain bar; the layers are the web app's look.
    expect(outer.backgroundImage).toBeUndefined();
    expect(outer.boxShadow).toBeUndefined();
    expect(outer.backdropFilter).toBe("blur(14px)");
    const bar = ':where([data-look="app"]) header[data-top-bar]';
    expect(appLookRule(`${bar} {`)).toEqual({
      "background-image": "var(--gradients-top-bar)",
      "box-shadow": "var(--shadows-top-bar)",
    });
    expect(materialGradients.topBar.value.base).toBe(
      "linear-gradient(180deg, color-mix(in oklab, {colors.surface.card} 60%, transparent), transparent)",
    );
    expect(appLookRule(`${bar},`, "@media (forced-colors: active)")).toEqual({
      "background-image": "none",
    });
    expect(appLookRule(`${bar},`, "@media print")).toEqual({ "background-image": "none" });
  });

  it("raises the current page's pill: a lit top (36% light, 4.5% Midnight) and its edge", () => {
    const link = topBarLink.raw();
    expect(link['&[aria-current="page"]']?.color).toBe("primary");
    // The pill is a layer behind the words, so it can slide from link to link.
    const pill = link._before;
    expect(link['&[aria-current="page"]::before']).toEqual({ content: '""' });
    expect(pill?.backgroundColor).toBe("primary.subtle");
    expect(pill?.zIndex).toBe("-1");
    expect(pill?.boxShadow).toBeUndefined();
    const current = '> :is(a, button)[aria-current="page"]::before';
    expect(appLookRule(`${current},`)).toEqual({
      "background-image": "var(--gradients-nav-pill)",
      "box-shadow": "var(--shadows-nav-pill)",
    });
    expect(materialGradients.navPill.value).toEqual({
      base: "linear-gradient(180deg, color-mix(in oklab, {colors.text.onContrast} 36%, transparent), transparent)",
      _dark:
        "linear-gradient(180deg, color-mix(in oklab, {colors.text.onContrast} 4.5%, transparent), transparent)",
    });
    expect(appLookRule(`${current},`, "@media (forced-colors: active)")).toEqual({
      "background-image": "none",
    });
  });
});

const chevron = () => screen.getByRole("button", { name: "Plan" }).lastElementChild?.className;

const lines = (name: RegExp) =>
  screen.getByRole("link", { name }).lastElementChild?.childElementCount;

describe("TopBar, only what it was given", () => {
  it("turns the chevron while its flyout is open", () => {
    render(<TopBar items={sampleNavItems} />);
    expect(chevron()).toBe(topBarChevron({ open: false }));
    fireEvent.click(screen.getByRole("button", { name: "Plan" }));
    expect(chevron()).toBe(topBarChevron({ open: true }));
  });

  it("holds the links alone with no logo, action or menu", () => {
    render(<TopBar items={sampleNavItems} />);
    const nav = screen.getByRole("navigation");
    expect(nav.parentElement?.children).toHaveLength(1);
  });

  it("sets many controls closer than the standard few", () => {
    render(<TopBar actions={<button type="button">Theme</button>} controls="many" items={[]} />);
    const actions = screen.getByRole("button", { name: "Theme" }).parentElement;
    expect(actions?.className).toBe(topBarActions({ controls: "many" }));
    expect(actions?.parentElement?.className).toBe(topBarInner({ controls: "many" }));
  });

  it("gives a flyout link a second line only when it has a description", () => {
    const children = [
      { key: "a", label: "Forecast", href: "/a", description: "Years ahead" },
      { key: "b", label: "Goals", href: "/b" },
    ];
    render(<TopBar items={[{ key: "plan", label: "Plan", href: "/a", children }]} />);
    fireEvent.click(screen.getByRole("button", { name: "Plan" }));
    expect(lines(/Forecast/)).toBe(2);
    expect(lines(/Goals/)).toBe(1);
  });

  it("stops listening to the page once its flyout is closed", () => {
    const listening = new Set<string>();
    const add = vi.spyOn(document, "addEventListener");
    const remove = vi.spyOn(document, "removeEventListener");
    try {
      render(<TopBar items={sampleNavItems} />);
      add.mockClear();
      const trigger = screen.getByRole("button", { name: "Plan" });
      fireEvent.click(trigger);
      const added = add.mock.calls.map(([type, listener]) => ({ type, listener }));
      for (const { type } of added) {
        listening.add(type);
      }
      expect([...listening].sort()).toEqual(["click", "keydown", "pointerdown"]);
      fireEvent.click(trigger);
      const removed = remove.mock.calls.map(([type, listener]) => ({ type, listener }));
      for (const listener of added) {
        expect(removed).toContainEqual(listener);
      }
    } finally {
      add.mockRestore();
      remove.mockRestore();
    }
  });
});

// jsdom has no PointerEvent, so `pointerType` is set on the event by hand.
const point = (type: "Over" | "Out", target: Element, pointerType = "mouse") => {
  const event = new MouseEvent(`pointer${type.toLowerCase()}`, { bubbles: true });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  fireEvent(target, event);
};
const expanded = (button: HTMLElement) => button.getAttribute("aria-expanded");
const wait = () => {
  act(() => {
    vi.advanceTimersByTime(HOVER_CLOSE_DELAY_MS);
  });
};

describe("TopBar flyout hover", () => {
  const twoMenus = [
    ...sampleNavItems,
    { key: "more", label: "More", href: "/more", children: [{ key: "a", label: "A", href: "/a" }] },
  ];
  const setup = () => {
    vi.useFakeTimers();
    render(<TopBar items={twoMenus} />);
    return screen.getByRole("button", { name: "Plan" });
  };
  afterEach(() => vi.useRealTimers());

  it("opens under a mouse and closes shortly after it leaves", () => {
    const trigger = setup();
    point("Over", trigger);
    expect(expanded(trigger)).toBe("true");
    point("Out", trigger);
    expect(expanded(trigger)).toBe("true");
    wait();
    expect(expanded(trigger)).toBe("false");
  });

  it("stays open when the mouse comes back before the delay ends", () => {
    const trigger = setup();
    point("Over", trigger);
    point("Out", trigger);
    point("Over", trigger);
    wait();
    expect(expanded(trigger)).toBe("true");
  });

  it("keeps a hover menu open on the first click and closes it on the next", () => {
    const trigger = setup();
    point("Over", trigger);
    fireEvent.click(trigger, { detail: 1 });
    expect(expanded(trigger)).toBe("true");
    fireEvent.click(trigger, { detail: 1 });
    expect(expanded(trigger)).toBe("false");
  });

  it.each([
    ["opened by hover, then pressed", true],
    ["opened by a press alone", false],
  ])("stays open after the mouse leaves a menu %s", (_name, hoverFirst) => {
    const trigger = setup();
    if (hoverFirst) {
      point("Over", trigger);
    }
    fireEvent.click(trigger, { detail: 1 });
    point("Out", trigger);
    wait();
    expect(expanded(trigger)).toBe("true");
  });

  it("leaves a tap to the click, which toggles", () => {
    const trigger = setup();
    point("Over", trigger, "touch");
    expect(expanded(trigger)).toBe("false");
    fireEvent.click(trigger, { detail: 1 });
    expect(expanded(trigger)).toBe("true");
    point("Out", trigger, "touch");
    wait();
    expect(expanded(trigger)).toBe("true");
  });

  it("closes on Escape pressed anywhere while hover holds it open", () => {
    const trigger = setup();
    point("Over", trigger);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(expanded(trigger)).toBe("false");
  });

  it("does not take a menu from someone using the keyboard inside it", () => {
    const trigger = setup();
    fireEvent.click(trigger);
    const link = screen.getByRole("link", { name: /Forecast/ });
    act(() => link.focus());
    point("Over", screen.getByRole("button", { name: "More" }));
    point("Out", trigger);
    wait();
    expect(expanded(trigger)).toBe("true");
    expect(document.activeElement).toBe(link);
  });

  it("shows one menu at a time", () => {
    const trigger = setup();
    const other = screen.getByRole("button", { name: "More" });
    point("Over", trigger);
    point("Out", trigger);
    point("Over", other);
    expect(expanded(trigger)).toBe("false");
    expect(expanded(other)).toBe("true");
    wait();
    expect(expanded(other)).toBe("true");
  });

  it("draws a banner over the bar, inside the header that stays at the top", () => {
    render(<TopBar banner={<p>Example figures</p>} items={sampleNavItems} />);
    const header = screen.getByRole("banner");
    expect(header.firstElementChild?.textContent).toBe("Example figures");
  });
});
