import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { domAs } from "../../testing";
import { sampleNavItems } from "../AppShell/AppShell.fixtures";
import { MobileBottomBar } from "./MobileBottomBar";

describe("MobileBottomBar", () => {
  it("is labelled Primary mobile and lists five links, Home first", () => {
    render(<MobileBottomBar items={sampleNavItems} />);
    expect(screen.getByRole("navigation", { name: "Primary mobile" })).toBeDefined();
    const links = screen.getAllByRole("link");
    expect(links.length).toBe(5);
    expect(links[0]?.textContent).toBe("Home");
  });

  it("keeps Debt and borrowing reachable", () => {
    render(<MobileBottomBar items={sampleNavItems} />);
    expect(screen.getByRole("link", { name: "Debt and borrowing" }).getAttribute("href")).toBe(
      "/debt",
    );
  });

  it("marks the active item, including a group whose child is active", () => {
    render(<MobileBottomBar activeKey="pension" items={sampleNavItems} />);
    expect(screen.getByRole("link", { name: "Plan" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Home" }).getAttribute("aria-current")).toBeNull();
  });

  it("sets each item's icon plain in a decorative 56 by 30px wrapper, with no stamp (4B)", () => {
    render(<MobileBottomBar activeKey="accounts" items={sampleNavItems} />);
    const icons = screen
      .getAllByRole("link")
      .map((link) => domAs(link.querySelector("[data-nav-icon]"), HTMLElement));
    expect(icons).toHaveLength(5);
    for (const icon of icons) {
      expect(icon.getAttribute("aria-hidden")).toBe("true");
      expect(icon.className).toContain("w_14");
      expect(icon.className).toContain("h_30px");
      expect(icon.className).toContain("bg_none");
      expect(icon.className).toContain("bx-sh_none");
      expect(icon.className).not.toContain("stampSeal");
      expect(icon.className).toContain("[&_svg]:w_22px");
      expect(icon.querySelector("svg")).not.toBeNull();
    }
  });

  it("keeps the labels as they were, and gives no stamp to an item without an icon", () => {
    const items = [...sampleNavItems.slice(0, 4), { key: "more", label: "More", href: "/more" }];
    render(<MobileBottomBar items={items} />);
    expect(screen.getAllByRole("link").map((l) => l.textContent)).toEqual([
      "Home",
      "Accounts",
      "Plan",
      "Debt and borrowing",
      "More",
    ]);
    expect(screen.getByRole("link", { name: "More" }).querySelector("[data-nav-icon]")).toBeNull();
  });

  it("puts the current page's pill behind the icon only, and keeps a 56px item (4B)", () => {
    render(<MobileBottomBar activeKey="home" items={sampleNavItems} />);
    const cls = screen.getByRole("link", { name: "Home" }).className;
    expect(cls).toContain("min-h_14");
    expect(cls).toContain("gap_1");
    // The label turns primary, but the fill sits on the icon's wrapper, not on the whole item.
    expect(cls).toContain('[&[aria-current="page"]]:c_primary');
    expect(cls).not.toContain('[&[aria-current="page"]]:bg-c_primary.subtle');
    expect(cls).toContain('[&[aria-current="page"]_>_[data-nav-icon]]:bg-c_primary.subtle');
    expect(cls).not.toContain("bottomBarPill");
  });

  it("ignores items beyond five slots", () => {
    const extra = [...sampleNavItems, { key: "x", label: "Extra", href: "/x" }];
    render(<MobileBottomBar items={extra} />);
    expect(screen.queryByRole("link", { name: "Extra" })).toBeNull();
  });

  it("at large text wraps labels to two lines and keeps the bar compact (P19)", () => {
    render(<MobileBottomBar items={sampleNavItems} />);
    // A container query on the bar in rem, so a root font-size of 200% triggers it too (phone
    // sweep 4: an em media query never saw it, and the bar ran off the side).
    const q = "[@container_bottom-bar_(max-width:_19.49rem)]";
    const nav = screen.getByRole("navigation", { name: "Primary mobile" }).className;
    expect(nav).toContain("cq-t_inline-size");
    expect(nav).toContain("cq-n_bottom-bar");
    const label = screen.getByText("Home");
    expect(label.className).toContain(`${q}:white-space_normal`);
    expect(label.className).toContain(`${q}:lc_2`);
    const link = screen.getByRole("link", { name: "Home" });
    expect(link.className).toContain(`${q}:min-h_touch`);
  });

  it("pads the sides by the safe-area insets (P15)", () => {
    render(<MobileBottomBar items={sampleNavItems} />);
    const nav = screen.getByRole("navigation", { name: "Primary mobile" }).className;
    expect(nav).toContain("env(safe-area-inset-left)");
    expect(nav).toContain("env(safe-area-inset-right)");
  });
});
