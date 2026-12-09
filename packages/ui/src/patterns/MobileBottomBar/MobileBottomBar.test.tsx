import { materialGradients, stampShadows } from "@flump/tokens";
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

  it("sets each item's icon in a decorative 32px stamp, the current page's as the seal", () => {
    render(<MobileBottomBar activeKey="accounts" items={sampleNavItems} />);
    const stamps = screen
      .getAllByRole("link")
      .map((link) => domAs(link.querySelector("[data-nav-icon]"), HTMLElement));
    expect(stamps).toHaveLength(5);
    for (const stamp of stamps) {
      expect(stamp.getAttribute("aria-hidden")).toBe("true");
      expect(stamp.className).toContain("w_32px");
      expect(stamp.className).toContain("h_32px");
      expect(stamp.querySelector("svg")).not.toBeNull();
    }
    expect(stamps.map((s) => s.getAttribute("data-seal"))).toEqual([
      null,
      "current",
      null,
      null,
      null,
    ]);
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

  it("raises the current page's pill (spec 2.11) and keeps the 48px item height", () => {
    render(<MobileBottomBar activeKey="home" items={sampleNavItems} />);
    const cls = screen.getByRole("link", { name: "Home" }).className;
    expect(cls).toContain("min-h_12");
    expect(cls).toContain('[&[aria-current="page"]]:bg-c_primary.subtle');
    expect(cls).toContain('[&[aria-current="page"]]:bx-sh_bottomBarPill');
    expect(cls).toContain("token(gradients.bottomBarPill)");
    expect(stampShadows.bottomBarPill.value.base).toContain("{colors.material.stamp.edge}");
    expect(materialGradients.bottomBarPill.value.base).toContain(
      "{colors.material.stamp.edge} 45%",
    );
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
