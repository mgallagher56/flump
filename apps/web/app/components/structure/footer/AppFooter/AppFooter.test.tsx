import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { InExample } from "~/testUtils/inExample";
import {
  APP_FOOTER_LINKS,
  AppFooter,
  appFooterLegalLinks,
  appFooterLine,
  appFooterLinks,
} from "./AppFooter";

vi.mock("react-router", () => ({
  useRouteLoaderData: () => ({ marketingUrl: "https://flump.example" }),
  Link: ({ children, to, ...rest }: { children: ReactNode; to: string }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("~/features/send-feedback/lazySendFeedbackDialog", () => ({
  LazySendFeedbackDialog: ({ open, onClose }: { open: boolean; onClose: () => void }) =>
    open ? (
      <dialog open>
        <button type="button" onClick={onClose}>
          close dialog
        </button>
      </dialog>
    ) : null,
}));

const at = (show: string) =>
  APP_FOOTER_LINKS.filter((link) => (link.show ?? "always") !== show).map((l) => l.label);

describe("AppFooter", () => {
  it("has no settings and no feedback in an example", () => {
    const links = appFooterLinks(["calculators"], true, true);
    expect(links.map(({ label }) => label)).toEqual(expect.arrayContaining(["Calculators"]));
    expect(links.filter(({ href }) => href.startsWith("/app/"))).toEqual([]);
    expect(links.filter(({ label }) => label === "Send feedback")).toEqual([]);
    expect(appFooterLinks(["calculators"], true).length).toBeGreaterThan(links.length);
  });

  it("is one line: the logo, the footer links and the company name", () => {
    render(<AppFooter />);
    expect(screen.getByRole("link", { name: "Flump home" }).getAttribute("href")).toBe("/");
    const nav = screen.getByRole("navigation", { name: "Footer" });
    const hrefs = within(nav)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href")?.split("?subject")[0]);
    expect(hrefs).toEqual([
      "/app/settings",
      "/app/profile#settings-security",
      "/app/settings?tab=data",
      "/tools",
      "/tools",
      "/learn",
      "https://flump.example/privacy",
      "https://flump.example/terms",
    ]);
    expect(screen.getByText(appFooterLine(new Date().getFullYear()))).toBeDefined();
    // No brand heading, blurb or link columns: that was the tall footer.
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("Send feedback is a button that opens the feedback dialog, not a mailto link", () => {
    render(<AppFooter />);
    const nav = screen.getByRole("navigation", { name: "Footer" });
    expect(within(nav).queryByRole("link", { name: "Send feedback" })).toBeNull();
    const button = within(nav).getByRole("button", { name: "Send feedback" });
    expect(button.getAttribute("aria-haspopup")).toBe("dialog");
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(button);
    expect(screen.getByRole("dialog")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "close dialog" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("phones keep Settings, Calculators and Send feedback; the rest show from 768px", () => {
    // Below md everything but the fromMd links; from md everything but the belowMd short form.
    expect(at("fromMd")).toEqual(["Settings", "Calculators", "Send feedback"]);
    expect(at("belowMd")).toEqual([
      "Settings",
      "Security",
      "Data and export",
      "All calculators",
      "Money guides",
      "Send feedback",
    ]);
    // Privacy and Terms join from 1024px only: eight links do not fit the one line at 768px.
    expect(appFooterLegalLinks("https://flump.example").map((l) => [l.label, l.show])).toEqual([
      ["Privacy", "fromLg"],
      ["Terms", "fromLg"],
    ]);
  });

  it("names the company with the year only", () => {
    expect(appFooterLine(2026)).toMatch(/^© 2026 \S/);
    expect(appFooterLine(2026)).not.toContain("company number");
  });

  it("uses SiteFooter without inline style attributes", () => {
    const { container } = render(<AppFooter />);
    expect(container.querySelector("footer")).not.toBeNull();
    expect(container.querySelectorAll("[style]")).toHaveLength(0);
  });

  it("drops the calculator links while that area is not open, and keeps them when flags are unknown", () => {
    expect(appFooterLinks(null, true)).toEqual(APP_FOOTER_LINKS);
    expect(appFooterLinks(["calculators"], true)).toEqual(APP_FOOTER_LINKS);
    const keys = appFooterLinks(["pay"], true).map((link) => link.key);
    expect(keys).not.toContain("tools");
    expect(keys).not.toContain("tools-short");
    expect(keys).toContain("settings");
  });

  it("links to the money guides only where UK rules apply: they are written for the UK", () => {
    expect(appFooterLinks(null, true).map((link) => link.label)).toContain("Money guides");
    expect(appFooterLinks(null, false).map((link) => link.label)).toEqual([
      "Settings",
      "Security",
      "Data and export",
      "Calculators",
      "All calculators",
      "Send feedback",
    ]);
  });

  it("draws none of the signed-in links in an example", () => {
    render(<AppFooter />, { wrapper: InExample });
    const nav = within(screen.getByRole("navigation", { name: "Footer" }));
    expect(nav.queryByRole("button", { name: "Send feedback" })).toBeNull();
    expect(nav.queryByRole("link", { name: "Settings" })).toBeNull();
    expect(nav.getByRole("link", { name: "Money guides" })).toBeDefined();
  });
});
