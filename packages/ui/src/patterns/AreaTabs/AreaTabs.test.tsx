import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { AreaTabs } from "./AreaTabs";
import type { AreaTab } from "./AreaTabs";

const pages: Array<AreaTab> = [
  { key: "takeHome", label: "Income", href: "/income" },
  { key: "tax", label: "Self Assessment", href: "/tax", badge: "Coming soon" },
  {
    key: "invoicing",
    label: "Work log and invoicing",
    shortLabel: "Work log",
    href: "/invoicing",
  },
];

describe("AreaTabs", () => {
  it("lists the area's pages as links, in order, in a named landmark", () => {
    render(<AreaTabs activeKey="takeHome" items={pages} label="Income pages" />);
    const row = screen.getByRole("navigation", { name: "Income pages" });
    expect(
      within(row)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual(["/income", "/tax", "/invoicing"]);
    // Links to pages, never ARIA tabs: each has an address of its own.
    expect(within(row).queryByRole("tab")).toBeNull();
  });

  it("marks only the current page", () => {
    render(<AreaTabs activeKey="tax" items={pages} label="Income pages" />);
    const current = screen.getAllByRole("link", { current: "page" });
    expect(current.map((link) => link.getAttribute("href"))).toEqual(["/tax"]);
  });

  it("shows a long name whole from the nav breakpoint and its short name below it", () => {
    render(<AreaTabs items={pages} label="Income pages" />);
    expect(screen.getByText("Work log and invoicing").className).toContain("d_none");
    expect(screen.getByText("Work log and invoicing").className).toContain("navInline:d_inline");
    expect(screen.getByText("Work log").className).toContain("navInline:d_none");
    // A page with one name shows it at every width.
    expect(screen.getByText("Income").className).not.toContain("d_none");
  });

  it("tags a page that is not open yet", () => {
    render(<AreaTabs items={pages} label="Income pages" />);
    expect(screen.getByRole("link", { name: /Self Assessment/ }).textContent).toContain(
      "Coming soon",
    );
  });

  it("draws nothing for one page: there is nothing to choose", () => {
    const { container } = render(<AreaTabs items={pages.slice(0, 1)} label="Income pages" />);
    expect(container.innerHTML).toBe("");
  });

  it("uses the app's link and passes it the current mark", () => {
    render(
      <AreaTabs
        activeKey="invoicing"
        items={pages}
        label="Income pages"
        renderLink={(item, className, children, ariaCurrent) => (
          <a aria-current={ariaCurrent} className={className} href={`/app${item.href}`}>
            {children}
          </a>
        )}
      />,
    );
    expect(screen.getByRole("link", { current: "page" }).getAttribute("href")).toBe(
      "/app/invoicing",
    );
  });
});
